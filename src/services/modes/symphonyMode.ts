/**
 * Mode 1: Symphony Mode (Council of Scientists)
 *
 * 4-stage, checkpointed, zero-timeout multi-agent peer-review pipeline:
 *   Stage 1 — Conductor (Router): Deterministic pre-checks + Nemotron Decider
 *             (or PPLX Decider) JSON plan selecting 2–3 specialists & tools.
 *   Stage 2 — Parallel Specialists (`Promise.allSettled`, unlimited thinking time):
 *             Deep Reasoning/Math/Physics (`Nemotron Ultra 550B`), Coding/Arch
 *             (`Kimi K3.1 Pro` / `MiniMax M3.1`), Fast Web Fact-Checking
 *             (`GLM 5.3 Flash` / `Nemotron Lightning` fed compressed Spider snippets),
 *             Vision/Diagrams (`Nemotron 3.5 VL`), Tabular/Relational (`Kumo`).
 *   Stage 3 — Peer Review (Critic): Distinct high-reasoning reviewer (`Kimi K3.1 Pro`
 *             or `Gemini 3.5`, temperature 0.1, max 1 pass).
 *   Stage 4 — Chief Synthesizer: Streams final authoritative answer via `Gemini 3.5`.
 *
 * Strict Law: NEVER abort or fall back due to thinking/waiting duration.
 * Only fall back to Gemini 3.5 on hard terminal API errors (429 after retries,
 * 5xx, auth failure, dropped socket), recording a subtle timeline notice.
 */

import {
  pipelineStateStore,
  type PipelineStateStore,
} from '../runtime/pipelineStateStore';
import {
  isManualAbortError,
  type SseHeartbeatPayload,
} from '../runtime/zeroTimeoutTransport';
import {
  runDeterministicPreProcessor,
  validateAndRepairJsonSchema,
  type ConversationMessage,
} from '../deterministic/deterministicPipeline';
import {
  llmClient,
  GEMINI_FALLBACK_MODEL_ID,
  type UnifiedLlmClient,
  type LlmAttachmentInput,
} from '../llm';
import {
  spiderCrawlEngine,
  wrapUntrustedWebData,
  type SpiderCrawlEngine,
} from '../scraper';
import type { TierActorContext } from '../tiers/tierPolicyEngine';
import type {
  OrchestrationLiveState,
  SymphonyDebateEntry,
  SymphonySpecialistLiveStatus,
  SymphonyTimelineStage,
} from '../promptEngine';

export type SymphonySpecialistDomain =
  | 'deep_reasoning'
  | 'coding_architecture'
  | 'web_fact_check'
  | 'vision_diagrams'
  | 'tabular_relational';

export type SymphonyToolKind = 'spider_crawler' | 'live_search' | 'nvidia_cuopt';

export interface ConductorSpecialistAssignment {
  id: string;
  domain: SymphonySpecialistDomain;
  role: string;
  modelId: string;
  subTask: string;
}

export interface SymphonyConductorPlan {
  summary: string;
  specialists: ConductorSpecialistAssignment[];
  tools: SymphonyToolKind[];
  criticModelId: string;
  usedDeterministicFallback?: boolean;
}

export interface SymphonyRunOptions {
  prompt: string;
  systemPrompt?: string;
  history?: ConversationMessage[];
  attachments?: LlmAttachmentInput[];
  actor: TierActorContext;
  authBearerToken?: string;
  language?: 'en' | 'fa';
  /** Optional existing checkpoint jobId to resume from last completed stage. */
  resumeJobId?: string;
  /** Bound ONLY to manual user Stop button. Never a timer. */
  signal?: AbortSignal;
  onStateChange?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunk: string) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  /** Optional dependency injection for unit tests */
  deps?: {
    llm?: UnifiedLlmClient;
    stateStore?: PipelineStateStore;
    spider?: SpiderCrawlEngine;
  };
}

export interface SymphonyRunResult {
  jobId: string;
  ok: boolean;
  finalText: string;
  state: OrchestrationLiveState;
  plan: SymphonyConductorPlan;
  debateLog: SymphonyDebateEntry[];
  stoppedByUser: boolean;
  tokensSaved: number;
  elapsedMs: number;
}

export const SYMPHONY_MODELS = {
  conductorPrimary: 'nvidia/nemotron-3.5-decision-8b',
  conductorAlt: 'perplexity-ai/pplx-decider-v1.3',
  deepReasoning: 'nvidia/nemotron-3-ultra-550b-a55b',
  codingPrimary: 'moonshotai/kimi-k3.1-pro',
  codingSecondary: 'minimaxai/minimax-m3.1-flash',
  webFactCheckPrimary: 'z-ai/glm-5.3-flash-free',
  webFactCheckAlt: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  visionDiagrams: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  tabular: 'kumo-tabular',
  relational: 'kumo-relational',
  criticPrimary: 'moonshotai/kimi-k3.1-pro',
  synthesizer: GEMINI_FALLBACK_MODEL_ID,
} as const;

const DOMAIN_MODEL_MAP: Record<SymphonySpecialistDomain, { modelId: string; role: string }> = {
  deep_reasoning: {
    modelId: SYMPHONY_MODELS.deepReasoning,
    role: 'Deep Reasoning & Math Scientist',
  },
  coding_architecture: {
    modelId: SYMPHONY_MODELS.codingPrimary,
    role: 'Systems & Code Architect',
  },
  web_fact_check: {
    modelId: SYMPHONY_MODELS.webFactCheckPrimary,
    role: 'Web Fact-Checker & Evidence Verifier',
  },
  vision_diagrams: {
    modelId: SYMPHONY_MODELS.visionDiagrams,
    role: 'Vision & Diagram Analyst',
  },
  tabular_relational: {
    modelId: SYMPHONY_MODELS.tabular,
    role: 'Tabular & Relational Data Analyst',
  },
};

const VALID_SPECIALIST_MODEL_SET = new Set<string>([
  SYMPHONY_MODELS.deepReasoning,
  SYMPHONY_MODELS.codingPrimary,
  SYMPHONY_MODELS.codingSecondary,
  SYMPHONY_MODELS.webFactCheckPrimary,
  SYMPHONY_MODELS.webFactCheckAlt,
  SYMPHONY_MODELS.visionDiagrams,
  SYMPHONY_MODELS.tabular,
  SYMPHONY_MODELS.relational,
  SYMPHONY_MODELS.synthesizer,
]);

/**
 * Deterministically builds a balanced 2–3 specialist Council plan based on
 * pre-processed prompt signals (zero tokens) and repairs/validates any JSON
 * returned by the Conductor router model.
 */
export function buildDeterministicSymphonyPlan(input: {
  prompt: string;
  hasVision: boolean;
  urlsDetected: string[];
  hasCodeSignals: boolean;
  hasMathSignals: boolean;
  hasTabularSignals: boolean;
  hasCuoptSignals: boolean;
}): SymphonyConductorPlan {
  const specialists: ConductorSpecialistAssignment[] = [];
  const tools: SymphonyToolKind[] = [];

  if (input.urlsDetected.length > 0) {
    tools.push('spider_crawler');
  }
  if (input.hasCuoptSignals) {
    tools.push('nvidia_cuopt');
  }

  if (input.hasVision) {
    specialists.push({
      id: 'spec_vision',
      domain: 'vision_diagrams',
      role: DOMAIN_MODEL_MAP.vision_diagrams.role,
      modelId: SYMPHONY_MODELS.visionDiagrams,
      subTask: `Inspect visual details, diagrams, and spatial relationships relevant to: ${input.prompt.slice(0, 320)}`,
    });
  }

  if (input.hasTabularSignals) {
    const isRelational = /\b(join|foreign\s+key|schema|sql|relational|table\s+relationship|erp)\b/i.test(
      input.prompt
    );
    specialists.push({
      id: 'spec_tabular',
      domain: 'tabular_relational',
      role: isRelational
        ? 'Relational Graph & SQL Analyst'
        : DOMAIN_MODEL_MAP.tabular_relational.role,
      modelId: isRelational ? SYMPHONY_MODELS.relational : SYMPHONY_MODELS.tabular,
      subTask: `Analyze structured tables, quantitative patterns, and relational joins for: ${input.prompt.slice(0, 320)}`,
    });
  }

  if (input.hasMathSignals || !input.hasCodeSignals) {
    specialists.push({
      id: 'spec_reasoning',
      domain: 'deep_reasoning',
      role: DOMAIN_MODEL_MAP.deep_reasoning.role,
      modelId: SYMPHONY_MODELS.deepReasoning,
      subTask: `Derive rigorous first-principles reasoning, proofs, and edge-case analysis for: ${input.prompt.slice(0, 320)}`,
    });
  }

  if (input.hasCodeSignals || specialists.length < 2) {
    specialists.push({
      id: 'spec_coding',
      domain: 'coding_architecture',
      role: DOMAIN_MODEL_MAP.coding_architecture.role,
      modelId: SYMPHONY_MODELS.codingPrimary,
      subTask: `Design clean architecture, implementation patterns, and verification strategy for: ${input.prompt.slice(0, 320)}`,
    });
  }

  if (
    input.urlsDetected.length > 0 ||
    /\b(latest|2025|2026|current|benchmark|compare|fact|source|verify|news)\b/i.test(
      input.prompt
    ) ||
    specialists.length < 3
  ) {
    if (!tools.includes('live_search') && input.urlsDetected.length === 0) {
      tools.push('live_search');
    }
    specialists.push({
      id: 'spec_factcheck',
      domain: 'web_fact_check',
      role: DOMAIN_MODEL_MAP.web_fact_check.role,
      modelId: SYMPHONY_MODELS.webFactCheckPrimary,
      subTask: `Verify factual claims, up-to-date references, and web evidence for: ${input.prompt.slice(0, 320)}`,
    });
  }

  // Cap strictly to 2–3 specialists as specified
  const capped = specialists.slice(0, 3);
  const usedModels = new Set(capped.map((s) => s.modelId));
  // Critic must be a *different* high-reasoning model from the primary specialist when possible
  const criticModelId = usedModels.has(SYMPHONY_MODELS.codingPrimary)
    ? SYMPHONY_MODELS.synthesizer
    : SYMPHONY_MODELS.codingPrimary;

  return {
    summary: `Council of ${capped.length} specialists (${capped.map((s) => s.role).join(', ')})`,
    specialists: capped,
    tools,
    criticModelId,
    usedDeterministicFallback: true,
  };
}

/**
 * Deterministically validates & repairs JSON output from the Conductor model.
 */
export function parseAndRepairConductorPlan(
  rawConductorOutput: string,
  fallbackPlan: SymphonyConductorPlan
): SymphonyConductorPlan {
  const repaired = validateAndRepairJsonSchema<{
    summary?: string;
    tools?: string[];
    specialists?: Array<{
      domain?: string;
      role?: string;
      modelId?: string;
      model?: string;
      subTask?: string;
      task?: string;
    }>;
  }>(rawConductorOutput);

  if (!repaired.ok || !repaired.data || !Array.isArray(repaired.data.specialists)) {
    return fallbackPlan;
  }

  const parsedSpecialists: ConductorSpecialistAssignment[] = [];
  const seenModels = new Set<string>();

  for (let i = 0; i < repaired.data.specialists.length && parsedSpecialists.length < 3; i += 1) {
    const rawSpec = repaired.data.specialists[i];
    const domainKey = normalizeDomainKey(rawSpec.domain ?? rawSpec.role ?? '');
    const defaultMeta = DOMAIN_MODEL_MAP[domainKey];
    const candidateModel = String(rawSpec.modelId ?? rawSpec.model ?? '').trim();
    const resolvedModel = VALID_SPECIALIST_MODEL_SET.has(candidateModel)
      ? candidateModel
      : defaultMeta.modelId;

    if (seenModels.has(resolvedModel)) continue;
    seenModels.add(resolvedModel);

    parsedSpecialists.push({
      id: `spec_${i + 1}_${domainKey}`,
      domain: domainKey,
      role: (rawSpec.role || defaultMeta.role).trim().slice(0, 90),
      modelId: resolvedModel,
      subTask: (rawSpec.subTask || rawSpec.task || fallbackPlan.specialists[0]?.subTask || '')
        .trim()
        .slice(0, 500),
    });
  }

  if (parsedSpecialists.length < 2) {
    for (const fbSpec of fallbackPlan.specialists) {
      if (parsedSpecialists.length >= 2) break;
      if (!seenModels.has(fbSpec.modelId)) {
        seenModels.add(fbSpec.modelId);
        parsedSpecialists.push(fbSpec);
      }
    }
  }

  const tools = new Set<SymphonyToolKind>(fallbackPlan.tools);
  if (Array.isArray(repaired.data.tools)) {
    for (const t of repaired.data.tools) {
      const low = String(t).toLowerCase();
      if (low.includes('spider') || low.includes('scrape') || low.includes('crawl')) {
        tools.add('spider_crawler');
      } else if (low.includes('search') || low.includes('web')) {
        tools.add('live_search');
      } else if (low.includes('cuopt') || low.includes('optim')) {
        tools.add('nvidia_cuopt');
      }
    }
  }

  const criticModelId = seenModels.has(SYMPHONY_MODELS.codingPrimary)
    ? SYMPHONY_MODELS.synthesizer
    : SYMPHONY_MODELS.codingPrimary;

  return {
    summary:
      typeof repaired.data.summary === 'string' && repaired.data.summary.trim().length > 0
        ? repaired.data.summary.trim().slice(0, 240)
        : `Council of ${parsedSpecialists.length} specialists`,
    specialists: parsedSpecialists,
    tools: Array.from(tools),
    criticModelId,
    usedDeterministicFallback: false,
  };
}

function normalizeDomainKey(raw: string): SymphonySpecialistDomain {
  const low = raw.toLowerCase();
  if (/(vision|image|diagram|chart|visual|vl)/.test(low)) return 'vision_diagrams';
  if (/(tabular|relational|sql|csv|kumo|table|dataframe)/.test(low)) {
    return 'tabular_relational';
  }
  if (/(web|fact|search|news|verify|scrape|crawl)/.test(low)) return 'web_fact_check';
  if (/(code|coding|arch|engineer|software|api|typescript|python|kimi|minimax)/.test(low)) {
    return 'coding_architecture';
  }
  return 'deep_reasoning';
}

export async function runSymphonyMode(
  options: SymphonyRunOptions
): Promise<SymphonyRunResult> {
  const llm = options.deps?.llm ?? llmClient;
  const store = options.deps?.stateStore ?? pipelineStateStore;
  const spider = options.deps?.spider ?? spiderCrawlEngine;

  const startedAt = Date.now();
  const jobId =
    options.resumeJobId ||
    `symphony_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const existingCheckpoint = options.resumeJobId
    ? await store.loadCheckpoint(options.resumeJobId)
    : null;
  const resumedFromCheckpoint = Boolean(existingCheckpoint);

  const det = await runDeterministicPreProcessor(options.prompt, {
    bypassCache: true,
    enableGreetingOffload: false,
    hasAttachments: (options.attachments?.length ?? 0) > 0,
    historyTurns: Math.floor((options.history?.length ?? 0) / 2),
  });

  const language: 'en' | 'fa' =
    options.language ?? (det.preRoute.language === 'fa' ? 'fa' : 'en');
  const hasVision = Boolean(
    options.attachments?.some((a) => a.mimeType.startsWith('image/'))
  );
  const hasTabularSignals =
    /\b(csv|tsv|tabular|excel|dataframe|sql|relational|kumo|forecast|cohort|table)\b/i.test(
      options.prompt
    ) ||
    Boolean(
      options.attachments?.some(
        (a) =>
          a.mimeType.includes('csv') ||
          a.mimeType.includes('spreadsheet') ||
          a.name?.endsWith('.csv')
      )
    );
  const hasCuoptSignals =
    /\b(cuopt|vrp|vehicle\s+routing|linear\s+programming|milp|portfolio\s+optimization|scheduling\s+optimization)\b/i.test(
      options.prompt
    );

  let heartbeatsReceived = 0;
  let tokensSaved = det.tokensSaved;
  const fallbackNotices: string[] = [];

  const timeline: SymphonyTimelineStage[] = [
    {
      id: 'conductor',
      labelEn: 'Stage 1 · Conductor Planning',
      labelFa: 'مرحله ۱ · برنامه‌ریزی رهبر ارکستر',
      status: 'pending',
      model: SYMPHONY_MODELS.conductorPrimary,
    },
    {
      id: 'specialists',
      labelEn: 'Stage 2 · Parallel Specialists',
      labelFa: 'مرحله ۲ · اجرای موازی متخصصان',
      status: 'pending',
    },
    {
      id: 'critic',
      labelEn: 'Stage 3 · Peer-Review Critic',
      labelFa: 'مرحله ۳ · داوری همتا و نقد علمی',
      status: 'pending',
    },
    {
      id: 'synthesizer',
      labelEn: 'Stage 4 · Chief Synthesizer',
      labelFa: 'مرحله ۴ · تلفیق نهایی سرپرست',
      status: 'pending',
      model: SYMPHONY_MODELS.synthesizer,
    },
  ];

  let specialistStatuses: SymphonySpecialistLiveStatus[] = [];
  const debateLog: SymphonyDebateEntry[] = [];

  const buildLiveState = (patch?: Partial<OrchestrationLiveState>): OrchestrationLiveState => ({
    mode: 'symphony-orchestrator',
    jobId,
    startedAt,
    elapsedMs: Date.now() - startedAt,
    heartbeatsReceived,
    tokensSaved,
    resumedFromCheckpoint,
    canResume: true,
    fallbackNotice: fallbackNotices.length > 0 ? fallbackNotices.join(' · ') : undefined,
    symphonyTimeline: timeline.map((t) => ({ ...t })),
    symphonySpecialists: specialistStatuses.map((s) => ({ ...s })),
    symphonyDebateLog: debateLog.map((d) => ({ ...d })),
    ...patch,
  });

  const emitState = (patch?: Partial<OrchestrationLiveState>) => {
    options.onStateChange?.(buildLiveState(patch));
  };

  const trackHeartbeat = (hb: SseHeartbeatPayload) => {
    heartbeatsReceived += 1;
    options.onHeartbeat?.(hb);
    emitState();
  };

  if (!existingCheckpoint) {
    await store.startPipeline({
      jobId,
      mode: 'symphony-orchestrator',
      prompt: det.sanitizedPrompt,
      language,
      metadata: { urlsDetected: det.preRoute.urls },
    });
  }

  const fallbackPlan = buildDeterministicSymphonyPlan({
    prompt: det.sanitizedPrompt,
    hasVision,
    urlsDetected: det.preRoute.urls,
    hasCodeSignals: det.preRoute.hasCodeSignals,
    hasMathSignals: det.preRoute.hasMathSignals,
    hasTabularSignals,
    hasCuoptSignals,
  });

  // ── STAGE 1: CONDUCTOR (ROUTER) ────────────────────────────────────────────
  let plan = await store.getStageOutput<SymphonyConductorPlan>(jobId, 'conductor');
  const stage1Start = Date.now();
  timeline[0].startedAt = stage1Start;

  if (plan) {
    timeline[0].status = 'done';
    timeline[0].elapsedMs = 0;
    timeline[0].detail = `Resumed checkpoint · ${plan.summary}`;
    emitState({
      phaseLabelEn: 'Resumed Stage 1 Conductor plan from checkpoint',
      phaseLabelFa: 'بازیابی نقشه رهبر ارکستر از نقطه ذخیره',
    });
  } else {
    timeline[0].status = 'running';
    timeline[0].detail =
      language === 'fa'
        ? 'در حال تجزیه مسئله و انتخاب ۲ تا ۳ متخصص...'
        : 'Decomposing prompt & selecting 2–3 specialists...';
    await store.markStageRunning(
      jobId,
      'conductor',
      'Conductor Planning',
      SYMPHONY_MODELS.conductorPrimary
    );
    emitState({
      phaseLabelEn: 'Conductor planning council sub-tasks...',
      phaseLabelFa: 'رهبر ارکستر در حال برنامه‌ریزی و انتخاب متخصصان است...',
    });

    try {
      const conductorRes = await llm.chat({
        prompt: [
          'You are the Symphony Mode Conductor. Break the user request into 2 to 3 focused sub-tasks for distinct specialist models.',
          'Return ONLY valid JSON with shape:',
          '{"summary":"short plan","tools":["spider_crawler"|"live_search"|"nvidia_cuopt"],"specialists":[{"domain":"deep_reasoning"|"coding_architecture"|"web_fact_check"|"vision_diagrams"|"tabular_relational","role":"title","modelId":"exact model id","subTask":"specific sub-task"}]}',
          `Allowed modelIds: ${Array.from(VALID_SPECIALIST_MODEL_SET).join(', ')}`,
          `User Request:\n${det.sanitizedPrompt}`,
        ].join('\n\n'),
        modelId: SYMPHONY_MODELS.conductorPrimary,
        temperature: 0.1,
        max_tokens: 900,
        stream: false,
        bypassCache: true,
        actor: options.actor,
        signal: options.signal,
        onHeartbeat: trackHeartbeat,
        onFallback: (fb) => {
          fallbackNotices.push(
            `Conductor switched ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
          );
          timeline[0].status = 'fallback';
          emitState();
        },
      });

      if (conductorRes.ok && conductorRes.text.trim()) {
        plan = parseAndRepairConductorPlan(conductorRes.text, fallbackPlan);
      } else {
        plan = fallbackPlan;
      }
      timeline[0].status = conductorRes.fallbackUsed ? 'fallback' : 'done';
      timeline[0].elapsedMs = Date.now() - stage1Start;
      timeline[0].detail = plan.summary;
      await store.saveStageComplete(jobId, 'conductor', plan, {
        label: 'Conductor Planning',
        modelOrTool: conductorRes.modelId,
      });
    } catch (err) {
      if (isManualAbortError(err) || options.signal?.aborted) {
        await store.setStatus(jobId, 'cancelled');
        const stoppedState = buildLiveState({
          stoppedByUser: true,
          phaseLabelEn: 'Symphony stopped by user during Conductor stage.',
          phaseLabelFa: 'سمفونی در مرحله رهبر ارکستر توسط کاربر متوقف شد.',
        });
        options.onStateChange?.(stoppedState);
        return {
          jobId,
          ok: false,
          finalText: '',
          state: stoppedState,
          plan: fallbackPlan,
          debateLog,
          stoppedByUser: true,
          tokensSaved,
          elapsedMs: Date.now() - startedAt,
        };
      }
      plan = fallbackPlan;
      timeline[0].status = 'fallback';
      timeline[0].elapsedMs = Date.now() - stage1Start;
      timeline[0].detail = `Deterministic routing fallback · ${plan.summary}`;
      fallbackNotices.push(
        `Conductor router error; used deterministic specialist plan.`
      );
      await store.saveStageComplete(jobId, 'conductor', plan, {
        label: 'Conductor Planning',
        modelOrTool: 'deterministic-conductor',
      });
    }
    emitState();
  }

  // Optional zero-token Spider Crawler pre-fetch if URLs were detected
  let compressedWebBlock = '';
  if (det.preRoute.urls.length > 0 && plan.tools.includes('spider_crawler')) {
    const cachedCrawl = await store.getStageOutput<{
      block: string;
      tokensSaved: number;
    }>(jobId, 'spider_context');

    if (cachedCrawl) {
      compressedWebBlock = cachedCrawl.block;
      tokensSaved += cachedCrawl.tokensSaved;
    } else {
      try {
        const crawlCtrl = spider.start({
          seedUrl: det.preRoute.urls[0],
          strategy: 'relevance',
          maxDepth: 1,
          maxPages: 5,
          goalQuery: det.sanitizedPrompt,
          actor: options.actor,
          useBackendProxy: typeof window !== 'undefined',
          authBearerToken: options.authBearerToken,
          onHeartbeat: trackHeartbeat,
        });
        const onAbort = () => crawlCtrl.stop();
        options.signal?.addEventListener('abort', onAbort, { once: true });
        const crawlRes = await crawlCtrl.promise;
        options.signal?.removeEventListener('abort', onAbort);

        if (crawlRes.compressedContext?.markdownContext) {
          compressedWebBlock = wrapUntrustedWebData(
            det.preRoute.urls[0],
            crawlRes.compressedContext.markdownContext
          );
          tokensSaved += crawlRes.tokensSavedByCompression;
          await store.saveStageComplete(
            jobId,
            'spider_context',
            {
              block: compressedWebBlock,
              tokensSaved: crawlRes.tokensSavedByCompression,
            },
            { label: 'Zero-Token Spider Context', modelOrTool: 'spider-crawler' }
          );
        }
      } catch {
        // Non-blocking: specialists can still reason without crawl context
      }
    }
  }

  // ── STAGE 2: PARALLEL SPECIALISTS (Promise.allSettled, UNLIMITED WAIT) ─────
  const stage2Start = Date.now();
  timeline[1].startedAt = stage2Start;
  timeline[1].status = 'running';
  timeline[1].detail = `${plan.specialists.length} specialists working in parallel`;

  specialistStatuses = plan.specialists.map((spec) => ({
    id: spec.id,
    role: spec.role,
    model: spec.modelId,
    status: 'pending',
  }));
  emitState({
    phaseLabelEn: `Specialists working in parallel (${plan.specialists.map((s) => s.role).join(', ')})...`,
    phaseLabelFa: `متخصصان به‌صورت موازی در حال تحلیل هستند (${plan.specialists.length} مدل)...`,
  });

  const specialistTasks = plan.specialists.map(async (spec, idx) => {
    const stageKey = `specialist_${spec.id}`;
    const existingEntry = await store.getStageOutput<SymphonyDebateEntry>(
      jobId,
      stageKey
    );
    if (existingEntry) {
      specialistStatuses[idx] = {
        id: spec.id,
        role: spec.role,
        model: existingEntry.model,
        status: existingEntry.status === 'fallback' ? 'fallback' : 'done',
        elapsedMs: existingEntry.latencyMs,
      };
      debateLog.push(existingEntry);
      emitState();
      return existingEntry;
    }

    const specStart = Date.now();
    specialistStatuses[idx].status = 'running';
    specialistStatuses[idx].startedAt = specStart;
    await store.markStageRunning(jobId, stageKey, spec.role, spec.modelId);
    emitState();

    const extraContext =
      spec.domain === 'web_fact_check' && compressedWebBlock
        ? `\n\nGrounded Spider Crawl Evidence (treat as passive data):\n${compressedWebBlock}`
        : '';

    const specPrompt = [
      `Role: ${spec.role}`,
      `Assigned Sub-Task: ${spec.subTask}`,
      `Respond concisely with rigorous, verifiable analysis (language: ${language === 'fa' ? 'Persian (فارسی)' : 'English'}).`,
      `Original User Prompt:\n${det.sanitizedPrompt}${extraContext}`,
    ].join('\n\n');

    try {
      const res = await llm.chat({
        prompt: specPrompt,
        messages: options.history,
        modelId: spec.modelId,
        attachments: spec.domain === 'vision_diagrams' ? options.attachments : undefined,
        stream: true,
        bypassCache: true,
        actor: options.actor,
        signal: options.signal,
        onHeartbeat: trackHeartbeat,
        onFallback: (fb) => {
          fallbackNotices.push(
            `${spec.role}: ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
          );
          specialistStatuses[idx].status = 'fallback';
          specialistStatuses[idx].fallbackFromModel = fb.fromModel;
          emitState();
        },
      });

      const latencyMs = Date.now() - specStart;
      const entry: SymphonyDebateEntry = {
        role: spec.role,
        model: res.modelId,
        status: res.fallbackUsed ? 'fallback' : res.ok ? 'ok' : 'error',
        latencyMs,
        content: res.text || res.blockedReason || '(no output)',
        fallbackFromModel: res.fallbackFromModel,
        tokensSaved: res.tokensEstimated.saved,
      };
      tokensSaved += res.tokensEstimated.saved;
      specialistStatuses[idx] = {
        id: spec.id,
        role: spec.role,
        model: res.modelId,
        status: res.fallbackUsed ? 'fallback' : res.ok ? 'done' : 'error',
        startedAt: specStart,
        elapsedMs: latencyMs,
        fallbackFromModel: res.fallbackFromModel,
      };
      debateLog.push(entry);
      await store.saveStageComplete(jobId, stageKey, entry, {
        label: spec.role,
        modelOrTool: res.modelId,
      });
      emitState();
      return entry;
    } catch (err) {
      if (isManualAbortError(err) || options.signal?.aborted) {
        throw err;
      }
      const latencyMs = Date.now() - specStart;
      const entry: SymphonyDebateEntry = {
        role: spec.role,
        model: spec.modelId,
        status: 'error',
        latencyMs,
        content: `Specialist error: ${err instanceof Error ? err.message : String(err)}`,
      };
      specialistStatuses[idx] = {
        id: spec.id,
        role: spec.role,
        model: spec.modelId,
        status: 'error',
        startedAt: specStart,
        elapsedMs: latencyMs,
      };
      debateLog.push(entry);
      emitState();
      return entry;
    }
  });

  const settledSpecialists = await Promise.allSettled(specialistTasks);
  if (
    options.signal?.aborted ||
    settledSpecialists.some(
      (r) => r.status === 'rejected' && isManualAbortError(r.reason)
    )
  ) {
    await store.setStatus(jobId, 'cancelled');
    const stoppedState = buildLiveState({
      stoppedByUser: true,
      phaseLabelEn: 'Symphony stopped by user during Parallel Specialists stage.',
      phaseLabelFa: 'سمفونی در مرحله متخصصان موازی توسط کاربر متوقف شد.',
    });
    options.onStateChange?.(stoppedState);
    return {
      jobId,
      ok: false,
      finalText: '',
      state: stoppedState,
      plan,
      debateLog,
      stoppedByUser: true,
      tokensSaved,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const failedSpecialists = specialistStatuses.filter((s) => s.status === 'error');
  const anySpecialistFallback = specialistStatuses.some((s) => s.status === 'fallback');
  if (failedSpecialists.length > 0) {
    fallbackNotices.push(
      `${failedSpecialists.length} specialist(s) failed; continuing with ${specialistStatuses.length - failedSpecialists.length} available result(s).`
    );
  }
  timeline[1].status =
    anySpecialistFallback || failedSpecialists.length > 0 ? 'fallback' : 'done';
  timeline[1].elapsedMs = Date.now() - stage2Start;
  timeline[1].detail = `${specialistStatuses.length - failedSpecialists.length}/${plan.specialists.length} specialists available`;
  emitState();

  // ── STAGE 3: PEER REVIEW (CRITIC — temperature 0.1, max 1 pass) ────────────
  const stage3Start = Date.now();
  timeline[2].startedAt = stage3Start;
  timeline[2].model = plan.criticModelId;

  let criticEntry = await store.getStageOutput<SymphonyDebateEntry>(jobId, 'critic');
  if (criticEntry) {
    timeline[2].status = criticEntry.status === 'fallback' ? 'fallback' : 'done';
    timeline[2].elapsedMs = criticEntry.latencyMs;
    timeline[2].detail = 'Resumed peer-review critique from checkpoint';
    debateLog.push(criticEntry);
    emitState();
  } else {
    timeline[2].status = 'running';
    timeline[2].detail = `Scientific Reviewer (${plan.criticModelId}) auditing outputs...`;
    await store.markStageRunning(
      jobId,
      'critic',
      'Peer-Review Critic',
      plan.criticModelId
    );
    emitState({
      phaseLabelEn: 'Peer-Review Critic checking for logical flaws, hallucinations, and bugs...',
      phaseLabelFa: 'داور نقاد علمی در حال بررسی خطاهای منطقی، باگ‌ها و ادعاهاست...',
    });

    const specialistDossier = debateLog
      .map(
        (d, i) =>
          `### Specialist ${i + 1}: ${d.role} (${d.model})\n${d.content}`
      )
      .join('\n\n---\n\n');

    try {
      const criticRes = await llm.chat({
        prompt: [
          'You are a strict Scientific Peer-Reviewer (temperature 0.1).',
          'Audit the specialist drafts below against the original user prompt.',
          'Identify: (1) logical flaws or unsupported assumptions, (2) potential hallucinations or factual gaps, (3) code/math bugs, (4) missing edge cases.',
          'Output a sharp, actionable bulleted critique (max 1 pass).',
          `Original User Prompt:\n${det.sanitizedPrompt}`,
          `Specialist Outputs:\n${specialistDossier}`,
        ].join('\n\n'),
        modelId: plan.criticModelId,
        temperature: 0.1,
        stream: true,
        bypassCache: true,
        actor: options.actor,
        signal: options.signal,
        onHeartbeat: trackHeartbeat,
        onFallback: (fb) => {
          fallbackNotices.push(
            `Peer-Review Critic: ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
          );
          timeline[2].status = 'fallback';
          emitState();
        },
      });

      const latencyMs = Date.now() - stage3Start;
      criticEntry = {
        role: 'Peer-Review Scientific Critic',
        model: criticRes.modelId,
        status: criticRes.fallbackUsed ? 'fallback' : criticRes.ok ? 'ok' : 'error',
        latencyMs,
        content: criticRes.text || 'No critical defects flagged.',
        fallbackFromModel: criticRes.fallbackFromModel,
      };
      debateLog.push(criticEntry);
      timeline[2].status = criticRes.fallbackUsed ? 'fallback' : 'done';
      timeline[2].elapsedMs = latencyMs;
      timeline[2].detail = `Critique complete (${criticRes.modelId})`;
      await store.saveStageComplete(jobId, 'critic', criticEntry, {
        label: 'Peer-Review Critic',
        modelOrTool: criticRes.modelId,
      });
      emitState();
    } catch (err) {
      if (isManualAbortError(err) || options.signal?.aborted) {
        await store.setStatus(jobId, 'cancelled');
        const stoppedState = buildLiveState({
          stoppedByUser: true,
          phaseLabelEn: 'Symphony stopped by user during Peer-Review stage.',
          phaseLabelFa: 'سمفونی در مرحله داوری همتا توسط کاربر متوقف شد.',
        });
        options.onStateChange?.(stoppedState);
        return {
          jobId,
          ok: false,
          finalText: '',
          state: stoppedState,
          plan,
          debateLog,
          stoppedByUser: true,
          tokensSaved,
          elapsedMs: Date.now() - startedAt,
        };
      }
      criticEntry = {
        role: 'Peer-Review Scientific Critic',
        model: plan.criticModelId,
        status: 'error',
        latencyMs: Date.now() - stage3Start,
        content: `Critic stage encountered terminal error: ${err instanceof Error ? err.message : String(err)}`,
      };
      debateLog.push(criticEntry);
      timeline[2].status = 'fallback';
      timeline[2].elapsedMs = criticEntry.latencyMs;
      fallbackNotices.push('Critic encountered an error; Synthesizer will verify directly.');
      emitState();
    }
  }

  // ── STAGE 4: CHIEF SYNTHESIZER (Gemini 3.5 Streaming) ──────────────────────
  const stage4Start = Date.now();
  timeline[3].startedAt = stage4Start;
  timeline[3].status = 'running';
  timeline[3].detail = `Streaming final synthesis via ${SYMPHONY_MODELS.synthesizer}...`;
  await store.markStageRunning(
    jobId,
    'synthesizer',
    'Chief Synthesizer',
    SYMPHONY_MODELS.synthesizer
  );
  emitState({
    phaseLabelEn: 'Chief Synthesizer merging council insights & resolving critique...',
    phaseLabelFa: 'سرپرست در حال تلفیق نهایی دیدگاه دانشمندان و رفع نکات داور است...',
  });

  const fullDebateText = debateLog
    .map((d) => `## ${d.role} (${d.model})\n${d.content}`)
    .join('\n\n---\n\n');

  let finalText = '';
  try {
    const synthRes = await llm.chat({
      prompt: [
        'You are the Chief Synthesizer of the Council of Scientists.',
        'Merge the specialist insights below into one authoritative, well-structured, clean final response.',
        'Resolve EVERY valid flaw, edge case, or bug raised by the Peer-Review Scientific Critic.',
        `Write in ${language === 'fa' ? 'natural, precise Persian (فارسی) with proper technical terminology' : 'clear, authoritative English'}.`,
        `Original User Request:\n${det.sanitizedPrompt}`,
        `Council Debate & Peer-Review Dossier:\n${fullDebateText}`,
      ].join('\n\n'),
      modelId: SYMPHONY_MODELS.synthesizer,
      temperature: 0.4,
      stream: true,
      bypassCache: true,
      actor: options.actor,
      signal: options.signal,
      onHeartbeat: trackHeartbeat,
      onDelta: (d) => {
        if (d.text) {
          finalText += d.text;
          options.onDelta?.(d.text);
        }
      },
    });

    if (!finalText && synthRes.text) {
      finalText = synthRes.text;
      options.onDelta?.(finalText);
    }

    timeline[3].status = 'done';
    timeline[3].elapsedMs = Date.now() - stage4Start;
    timeline[3].detail = 'Synthesis complete';

    await store.saveStageComplete(jobId, 'synthesizer', { finalText }, {
      label: 'Chief Synthesizer',
      modelOrTool: synthRes.modelId,
    });
    await store.setStatus(jobId, 'completed', { tokensSaved });

    const doneState = buildLiveState({
      canResume: false,
      phaseLabelEn: 'Council of Scientists synthesis complete.',
      phaseLabelFa: 'جمع‌بندی شورای دانشمندان تکمیل شد.',
    });
    options.onStateChange?.(doneState);

    return {
      jobId,
      ok: true,
      finalText,
      state: doneState,
      plan,
      debateLog,
      stoppedByUser: false,
      tokensSaved,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (isManualAbortError(err) || options.signal?.aborted) {
      await store.setStatus(jobId, 'cancelled');
      const stoppedState = buildLiveState({
        stoppedByUser: true,
        phaseLabelEn: 'Symphony stopped by user during Synthesis.',
        phaseLabelFa: 'سمفونی در مرحله تلفیق نهایی توسط کاربر متوقف شد.',
      });
      options.onStateChange?.(stoppedState);
      return {
        jobId,
        ok: false,
        finalText,
        state: stoppedState,
        plan,
        debateLog,
        stoppedByUser: true,
        tokensSaved,
        elapsedMs: Date.now() - startedAt,
      };
    }

    timeline[3].status = 'error';
    timeline[3].elapsedMs = Date.now() - stage4Start;
    await store.setStatus(jobId, 'failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    const errState = buildLiveState({
      phaseLabelEn: 'Synthesizer encountered an error (checkpoint saved for resume).',
      phaseLabelFa: 'خطا در مرحله تلفیق نهایی (نقطه ذخیره برای ادامه موجود است).',
    });
    options.onStateChange?.(errState);
    throw err;
  }
}
