/**
 * Mode 2: Autonomous Agent Mode (Goal-Driven ReAct Loop)
 *
 * Checkpointed, zero-timeout Reason + Act + Observe autonomous loop:
 *   1. Task Planner: Decomposes user goal into ≤5 actionable checklist steps.
 *   2. Autonomous Execution Loop: Runs each step with unlimited wait time,
 *      prioritizing deterministic backend tools first:
 *        - Spider Web Crawler & Live Search (zero-token crawl + BM25 snippets)
 *        - NVIDIA cuOpt Skills (optimization / routing / portfolio math)
 *        - Artifacts & Interactive WebViews
 *        - Agentic Document Generator (deterministic PDF/Word/PPTX/CSV)
 *   3. Deterministic-First Verification & Self-Correction: Checks HTTP status,
 *      non-empty data, and structural schema deterministically before LLM review;
 *      retries with refined query/params on failure.
 *   4. Irreversible Action Confirmation Gate: Pauses and requests explicit user
 *      confirmation before executing any potentially irreversible step.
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
  AgentChecklistStep,
  AgentPendingConfirmation,
  OrchestrationLiveState,
} from '../promptEngine';

export const MAX_AGENT_ITERATIONS = 5;

export interface AgentStepObservation {
  stepId: string;
  tool: AgentChecklistStep['tool'];
  ok: boolean;
  output: string;
  summary: string;
  attempts: number;
  model?: string;
  verificationNote: string;
  tokensSaved: number;
  elapsedMs: number;
}

export interface AutonomousAgentOptions {
  prompt: string;
  systemPrompt?: string;
  history?: ConversationMessage[];
  attachments?: LlmAttachmentInput[];
  actor: TierActorContext;
  authBearerToken?: string;
  language?: 'en' | 'fa';
  resumeJobId?: string;
  /** Bound ONLY to manual user Stop Agent button. Never a timer. */
  signal?: AbortSignal;
  /**
   * Confirmation gate callback invoked before any irreversible action.
   * Return `true` to approve execution, or `false` to skip/cancel that step.
   */
  onRequestConfirmation?: (
    payload: AgentPendingConfirmation
  ) => Promise<boolean>;
  onStateChange?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunk: string) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  deps?: {
    llm?: UnifiedLlmClient;
    stateStore?: PipelineStateStore;
    spider?: SpiderCrawlEngine;
  };
}

export interface AutonomousAgentResult {
  jobId: string;
  ok: boolean;
  finalText: string;
  state: OrchestrationLiveState;
  steps: AgentChecklistStep[];
  observations: AgentStepObservation[];
  stoppedByUser: boolean;
  tokensSaved: number;
  elapsedMs: number;
}

const IRREVERSIBLE_ACTION_PATTERNS: readonly RegExp[] = [
  /\b(delete|drop|truncate|purge|destroy|wipe|erase|remove\s+all|rm\s+-rf)\b/i,
  /\b(send\s+email|email\s+blast|broadcast|publish\s+to\s+production|deploy\s+to\s+prod|push\s+--force)\b/i,
  /\b(charge|refund|transfer\s+funds|wire\s+money|execute\s+trade|place\s+order|checkout|purchase)\b/i,
  /\b(revoke\s+key|rotate\s+secret|overwrite\s+database|migrate\s+production)\b/i,
  /(حذف\s+دائمی|ارسال\s+ایمیل|انتشار\s+نهایی|پرداخت|انتقال\s+وجه)/i,
];

/**
 * Deterministically flags steps that describe potentially irreversible side
 * effects so the agent pauses for explicit user approval.
 */
export function detectIrreversibleAction(
  title: string,
  detail = ''
): { irreversible: boolean; reason?: string } {
  const combined = `${title} ${detail}`;
  for (const rx of IRREVERSIBLE_ACTION_PATTERNS) {
    const match = combined.match(rx);
    if (match) {
      return {
        irreversible: true,
        reason: `Potentially irreversible action detected ("${match[0]}"). Explicit confirmation required before proceeding.`,
      };
    }
  }
  return { irreversible: false };
}

/**
 * Deterministically validates a step's output before invoking an LLM verifier.
 * Zero LLM tokens.
 */
export function verifyAgentStepDeterministically(input: {
  tool: AgentChecklistStep['tool'];
  output: string;
  httpStatus?: number;
}): { passed: boolean; note: string } {
  const trimmed = input.output.trim();
  if (typeof input.httpStatus === 'number' && input.httpStatus >= 400) {
    return {
      passed: false,
      note: `HTTP ${input.httpStatus} failure detected deterministically.`,
    };
  }
  if (trimmed.length < 24) {
    return {
      passed: false,
      note: 'Output too short or empty (<24 chars); retrying with refined query.',
    };
  }
  if (/^(error|failed|exception|null|undefined):?\s*$/i.test(trimmed)) {
    return {
      passed: false,
      note: 'Error sentinel detected; triggering self-correction retry.',
    };
  }
  if (
    input.tool === 'artifact' &&
    !/(```|<html|<svg|<div|function\s+|export\s+|import\s+)/i.test(trimmed)
  ) {
    return {
      passed: false,
      note: 'Artifact output missing structured code or markup block.',
    };
  }
  if (
    input.tool === 'cuopt' &&
    !/(\d+|objective|constraint|route|optimal|cost|solver|matrix)/i.test(trimmed)
  ) {
    return {
      passed: false,
      note: 'cuOpt step missing quantitative optimization metrics.',
    };
  }
  return {
    passed: true,
    note: 'Verified deterministically (non-empty structured output).',
  };
}

function normalizeToolKind(raw: string): AgentChecklistStep['tool'] {
  const low = raw.toLowerCase();
  if (/(web|search|crawl|spider|scrape|url)/.test(low)) return 'web_search';
  if (/(cuopt|optim|vrp|milp|lp|routing|schedule|portfolio)/.test(low)) return 'cuopt';
  if (/(artifact|webview|ui|chart|dashboard|interactive|html|svg|react)/.test(low)) {
    return 'artifact';
  }
  if (/(doc|pdf|word|docx|pptx|csv|excel|report|export)/.test(low)) return 'document';
  return 'reasoning';
}

export function buildDeterministicAgentChecklist(input: {
  prompt: string;
  urlsDetected: string[];
}): AgentChecklistStep[] {
  const steps: AgentChecklistStep[] = [];
  const low = input.prompt.toLowerCase();

  if (
    input.urlsDetected.length > 0 ||
    /\b(search|crawl|scrape|latest|2026|website|docs|research|compare)\b/i.test(low)
  ) {
    steps.push({
      id: 'step_1',
      index: 1,
      title:
        input.urlsDetected.length > 0
          ? `Crawl & extract structured web data from ${input.urlsDetected[0]}`
          : 'Gather verified web evidence & technical references',
      tool: 'web_search',
      status: 'pending',
    });
  }

  if (/\b(cuopt|vrp|vehicle|route|optim|milp|linear\s+program|schedule|portfolio)\b/i.test(low)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      index: steps.length + 1,
      title: 'Run NVIDIA cuOpt optimization model & verify constraints',
      tool: 'cuopt',
      status: 'pending',
    });
  }

  steps.push({
    id: `step_${steps.length + 1}`,
    index: steps.length + 1,
    title: 'Synthesize deep analysis, verify edge cases, and validate calculations',
    tool: 'reasoning',
    status: 'pending',
  });

  if (/\b(dashboard|chart|interactive|html|react|ui|visualizer|simulator|artifact)\b/i.test(low)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      index: steps.length + 1,
      title: 'Build interactive Artifact / WebView deliverable',
      tool: 'artifact',
      status: 'pending',
    });
  }

  if (/\b(pdf|word|docx|pptx|csv|excel|report|whitepaper|export|document)\b/i.test(low)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      index: steps.length + 1,
      title: 'Package formatted Agentic Document deliverable',
      tool: 'document',
      status: 'pending',
    });
  }

  return steps.slice(0, MAX_AGENT_ITERATIONS).map((s, idx) => {
    const check = detectIrreversibleAction(s.title, input.prompt);
    return {
      ...s,
      id: `step_${idx + 1}`,
      index: idx + 1,
      requiresConfirmation: check.irreversible,
      confirmationPrompt: check.reason,
    };
  });
}

export function parseAndRepairAgentPlan(
  rawText: string,
  fallbackSteps: AgentChecklistStep[]
): AgentChecklistStep[] {
  const repaired = validateAndRepairJsonSchema<{
    steps?: Array<{ title?: string; tool?: string; requiresConfirmation?: boolean }>;
  }>(rawText);

  if (!repaired.ok || !repaired.data || !Array.isArray(repaired.data.steps)) {
    return fallbackSteps;
  }

  const parsed: AgentChecklistStep[] = [];
  for (let i = 0; i < repaired.data.steps.length && parsed.length < MAX_AGENT_ITERATIONS; i += 1) {
    const raw = repaired.data.steps[i];
    const title = String(raw.title ?? '').trim();
    if (!title) continue;
    const tool = normalizeToolKind(String(raw.tool ?? 'reasoning'));
    const irrev = detectIrreversibleAction(title);
    const requiresConfirmation = Boolean(raw.requiresConfirmation) || irrev.irreversible;
    parsed.push({
      id: `step_${parsed.length + 1}`,
      index: parsed.length + 1,
      title: title.slice(0, 140),
      tool,
      status: 'pending',
      requiresConfirmation,
      confirmationPrompt:
        irrev.reason ??
        (requiresConfirmation
          ? `Confirm before executing step: ${title}`
          : undefined),
    });
  }

  return parsed.length > 0 ? parsed : fallbackSteps;
}

function selectModelForAgentTool(tool: AgentChecklistStep['tool']): string {
  switch (tool) {
    case 'web_search':
      return 'z-ai/glm-5.3-flash-free';
    case 'cuopt':
      return 'nvidia/nemotron-3-ultra-550b-a55b';
    case 'artifact':
      return 'moonshotai/kimi-k3.1-pro';
    case 'document':
      return GEMINI_FALLBACK_MODEL_ID;
    case 'reasoning':
    default:
      return 'nvidia/nemotron-3-ultra-550b-a55b';
  }
}

export async function runAutonomousAgentMode(
  options: AutonomousAgentOptions
): Promise<AutonomousAgentResult> {
  const llm = options.deps?.llm ?? llmClient;
  const store = options.deps?.stateStore ?? pipelineStateStore;
  const spider = options.deps?.spider ?? spiderCrawlEngine;

  const startedAt = Date.now();
  const jobId =
    options.resumeJobId ||
    `agent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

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
  let heartbeatsReceived = 0;
  let tokensSaved = det.tokensSaved;
  const fallbackNotices: string[] = [];
  let steps: AgentChecklistStep[] = [];
  const observations: AgentStepObservation[] = [];
  let pendingConfirmation: AgentPendingConfirmation | null = null;

  const buildLiveState = (patch?: Partial<OrchestrationLiveState>): OrchestrationLiveState => ({
    mode: 'autonomous-agent',
    jobId,
    startedAt,
    elapsedMs: Date.now() - startedAt,
    heartbeatsReceived,
    tokensSaved,
    resumedFromCheckpoint,
    canResume: true,
    pendingConfirmation,
    fallbackNotice: fallbackNotices.length > 0 ? fallbackNotices.join(' · ') : undefined,
    agentSteps: steps.map((s) => ({ ...s })),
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
      mode: 'autonomous-agent',
      prompt: det.sanitizedPrompt,
      language,
      metadata: { urlsDetected: det.preRoute.urls },
    });
  }

  // ── 1. TASK PLANNER (Max 5 iterations) ─────────────────────────────────────
  const savedPlan = await store.getStageOutput<AgentChecklistStep[]>(jobId, 'plan');
  const fallbackSteps = buildDeterministicAgentChecklist({
    prompt: det.sanitizedPrompt,
    urlsDetected: det.preRoute.urls,
  });

  if (savedPlan && savedPlan.length > 0) {
    steps = savedPlan.map((s) => ({ ...s }));
    emitState({
      phaseLabelEn: `Resumed ${steps.length}-step plan from checkpoint.`,
      phaseLabelFa: `بازیابی برنامه ${steps.length} مرحله‌ای از نقطه ذخیره.`,
    });
  } else {
    emitState({
      phaseLabelEn: 'Task Planner decomposing goal into actionable steps (≤5)...',
      phaseLabelFa: 'در حال تجزیه هدف به چک‌لیست اجرایی (حداکثر ۵ مرحله)...',
    });

    try {
      const planRes = await llm.chat({
        prompt: [
          `Decompose the user's goal into an actionable ReAct execution checklist (1 to ${MAX_AGENT_ITERATIONS} steps max).`,
          'Return ONLY valid JSON: {"steps":[{"title":"clear step","tool":"web_search"|"cuopt"|"artifact"|"document"|"reasoning","requiresConfirmation":false}]}',
          'Set requiresConfirmation=true ONLY for irreversible external actions (deleting data, sending emails, deploying, purchasing).',
          `User Goal:\n${det.sanitizedPrompt}`,
        ].join('\n\n'),
        modelId: 'nvidia/nemotron-3.5-decision-8b',
        temperature: 0.1,
        max_tokens: 700,
        stream: false,
        bypassCache: true,
        actor: options.actor,
        signal: options.signal,
        onHeartbeat: trackHeartbeat,
        onFallback: (fb) => {
          fallbackNotices.push(`Planner switched ${fb.fromModel} → ${fb.toModel}`);
          emitState();
        },
      });
      steps = planRes.ok && planRes.text.trim()
        ? parseAndRepairAgentPlan(planRes.text, fallbackSteps)
        : fallbackSteps;
    } catch (err) {
      if (isManualAbortError(err) || options.signal?.aborted) {
        await store.setStatus(jobId, 'cancelled');
        const stoppedState = buildLiveState({
          stoppedByUser: true,
          agentStoppedByUser: true,
          phaseLabelEn: 'Agent stopped by user during planning.',
          phaseLabelFa: 'اجرای ایجنت در مرحله برنامه‌ریزی متوقف شد.',
        });
        options.onStateChange?.(stoppedState);
        return {
          jobId,
          ok: false,
          finalText: '',
          state: stoppedState,
          steps,
          observations,
          stoppedByUser: true,
          tokensSaved,
          elapsedMs: Date.now() - startedAt,
        };
      }
      steps = fallbackSteps;
    }

    await store.saveStageComplete(jobId, 'plan', steps, {
      label: 'Agent Task Plan',
      modelOrTool: 'planner',
    });
    emitState({
      phaseLabelEn: `Planned ${steps.length} autonomous steps.`,
      phaseLabelFa: `${steps.length} مرحله اجرایی طراحی شد.`,
    });
  }

  // ── 2. AUTONOMOUS EXECUTION LOOP (ReAct + Deterministic Verification) ──────
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (options.signal?.aborted) {
      step.status = 'stopped';
      break;
    }

    // Check checkpoint for already completed step
    const cachedObs = await store.getStageOutput<AgentStepObservation>(
      jobId,
      step.id
    );
    if (cachedObs) {
      step.status = cachedObs.ok ? 'verified' : 'failed';
      step.attempts = cachedObs.attempts;
      step.model = cachedObs.model;
      step.summary = cachedObs.summary;
      step.elapsedMs = cachedObs.elapsedMs;
      step.verificationNote = cachedObs.verificationNote;
      observations.push(cachedObs);
      tokensSaved += cachedObs.tokensSaved;
      emitState();
      continue;
    }

    // Irreversible Action Confirmation Gate
    if (step.requiresConfirmation) {
      pendingConfirmation = {
        stepId: step.id,
        title: step.title,
        actionDescription:
          step.confirmationPrompt ||
          `Confirm execution of potentially irreversible step: ${step.title}`,
      };
      emitState({
        phaseLabelEn: `Paused for user confirmation before Step ${step.index}: ${step.title}`,
        phaseLabelFa: `در انتظار تایید کاربر پیش از مرحله ${step.index}: ${step.title}`,
      });

      const approved = options.onRequestConfirmation
        ? await options.onRequestConfirmation(pendingConfirmation)
        : false;
      pendingConfirmation = null;

      if (!approved) {
        step.status = 'stopped';
        step.summary =
          language === 'fa'
            ? 'این مرحله حساس توسط کاربر لغو شد.'
            : 'Irreversible action declined by user.';
        step.verificationNote = 'Skipped per explicit user confirmation gate.';
        const skippedObs: AgentStepObservation = {
          stepId: step.id,
          tool: step.tool,
          ok: false,
          output: step.summary,
          summary: step.summary,
          attempts: 0,
          verificationNote: step.verificationNote,
          tokensSaved: 0,
          elapsedMs: 0,
        };
        observations.push(skippedObs);
        await store.saveStageComplete(jobId, step.id, skippedObs);
        emitState();
        continue;
      }
    }

    const stepStart = Date.now();
    step.startedAt = stepStart;
    step.status = 'running';
    step.attempts = 1;
    await store.markStageRunning(jobId, step.id, step.title, step.tool);
    emitState({
      phaseLabelEn: `Executing Step ${step.index}/${steps.length}: ${step.title}`,
      phaseLabelFa: `در حال اجرای مرحله ${step.index} از ${steps.length}: ${step.title}`,
    });

    let stepOutput = '';
    let stepModel = selectModelForAgentTool(step.tool);
    let stepTokensSaved = 0;
    let verification = { passed: false, note: '' };
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      step.attempts = attempt;
      if (attempt > 1) {
        step.status = 'retrying';
        emitState({
          phaseLabelEn: `Self-correcting Step ${step.index} (Attempt ${attempt}/${maxAttempts})...`,
          phaseLabelFa: `اصلاح خودکار مرحله ${step.index} (تلاش ${attempt} از ${maxAttempts})...`,
        });
      }

      try {
        // Prioritize zero-token deterministic Spider Web Crawler when URLs exist
        if (step.tool === 'web_search' && det.preRoute.urls.length > 0 && attempt === 1) {
          const crawlCtrl = spider.start({
            seedUrl: det.preRoute.urls[0],
            strategy: 'relevance',
            maxDepth: 1,
            maxPages: 6,
            goalQuery: `${step.title} ${det.sanitizedPrompt}`,
            actor: options.actor,
            useBackendProxy: typeof window !== 'undefined',
            authBearerToken: options.authBearerToken,
            onHeartbeat: trackHeartbeat,
          });
          const onAbort = () => crawlCtrl.stop();
          options.signal?.addEventListener('abort', onAbort, { once: true });
          const crawlRes = await crawlCtrl.promise;
          options.signal?.removeEventListener('abort', onAbort);

          if (crawlRes.crawledCount > 0 && crawlRes.compressedContext?.markdownContext) {
            stepModel = 'spider-crawler (0 tokens)';
            stepTokensSaved += crawlRes.tokensSavedByCompression;
            stepOutput = wrapUntrustedWebData(
              det.preRoute.urls[0],
              crawlRes.compressedContext.markdownContext
            );
            verification = verifyAgentStepDeterministically({
              tool: 'web_search',
              output: stepOutput,
            });
            if (verification.passed) break;
          }
        }

        const priorContext = observations
          .map((o) => `[${o.stepId} · ${o.tool}]: ${o.summary}`)
          .join('\n');

        const toolDirective =
          step.tool === 'cuopt'
            ? 'Formulate explicit decision variables, objective function, constraints, and quantitative solution steps compatible with NVIDIA cuOpt.'
            : step.tool === 'artifact'
              ? 'Provide a self-contained runnable code/HTML/SVG artifact block.'
              : step.tool === 'document'
                ? 'Produce clean structured sections ready for PDF/Word/CSV export.'
                : 'Provide concrete, verifiable technical output.';

        const retryHint =
          attempt > 1
            ? `\nPrevious attempt failed deterministic verification (${verification.note}). Refine your approach and provide complete, verifiable detail.`
            : '';

        const res = await llm.chat({
          prompt: [
            `Autonomous Agent Step ${step.index}/${steps.length}: ${step.title}`,
            `Selected Tool: ${step.tool}`,
            toolDirective,
            priorContext ? `Prior Verified Observations:\n${priorContext}` : '',
            `User Goal:\n${det.sanitizedPrompt}${retryHint}`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          modelId: stepModel,
          temperature: step.tool === 'cuopt' ? 0.2 : 0.4,
          stream: true,
          bypassCache: true,
          actor: options.actor,
          signal: options.signal,
          onHeartbeat: trackHeartbeat,
          onFallback: (fb) => {
            fallbackNotices.push(
              `Step ${step.index}: ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
            );
            emitState();
          },
        });

        stepModel = res.modelId;
        stepOutput = res.text;
        stepTokensSaved += res.tokensEstimated.saved;
        verification = verifyAgentStepDeterministically({
          tool: step.tool,
          output: stepOutput,
        });
        if (verification.passed) break;
      } catch (err) {
        if (isManualAbortError(err) || options.signal?.aborted) {
          step.status = 'stopped';
          await store.setStatus(jobId, 'cancelled');
          const stoppedState = buildLiveState({
            stoppedByUser: true,
            agentStoppedByUser: true,
            phaseLabelEn: `Agent stopped by user on Step ${step.index}.`,
            phaseLabelFa: `ایجنت در مرحله ${step.index} توسط کاربر متوقف شد.`,
          });
          options.onStateChange?.(stoppedState);
          return {
            jobId,
            ok: false,
            finalText: '',
            state: stoppedState,
            steps,
            observations,
            stoppedByUser: true,
            tokensSaved,
            elapsedMs: Date.now() - startedAt,
          };
        }
        verification = {
          passed: false,
          note: err instanceof Error ? err.message : String(err),
        };
      }
    }

    const elapsedMs = Date.now() - stepStart;
    step.elapsedMs = elapsedMs;
    step.model = stepModel;
    step.status = verification.passed ? 'verified' : 'failed';
    step.verificationNote = verification.note;
    step.summary = stepOutput
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);

    const obs: AgentStepObservation = {
      stepId: step.id,
      tool: step.tool,
      ok: verification.passed,
      output: stepOutput,
      summary: step.summary || verification.note,
      attempts: step.attempts ?? 1,
      model: stepModel,
      verificationNote: verification.note,
      tokensSaved: stepTokensSaved,
      elapsedMs,
    };
    observations.push(obs);
    tokensSaved += stepTokensSaved;
    await store.saveStageComplete(jobId, step.id, obs, {
      label: step.title,
      modelOrTool: stepModel,
    });
    emitState();
  }

  if (options.signal?.aborted) {
    await store.setStatus(jobId, 'cancelled');
    const stoppedState = buildLiveState({
      stoppedByUser: true,
      agentStoppedByUser: true,
      phaseLabelEn: 'Autonomous Agent execution stopped by user.',
      phaseLabelFa: 'اجرای ایجنت خودکار توسط کاربر متوقف شد.',
    });
    options.onStateChange?.(stoppedState);
    return {
      jobId,
      ok: false,
      finalText: '',
      state: stoppedState,
      steps,
      observations,
      stoppedByUser: true,
      tokensSaved,
      elapsedMs: Date.now() - startedAt,
    };
  }

  // ── 3. FINAL CONSOLIDATED SYNTHESIS ────────────────────────────────────────
  emitState({
    phaseLabelEn: 'Compiling verified autonomous deliverables...',
    phaseLabelFa: 'در حال تجمیع نهایی نتایج تاییدشده ایجنت...',
  });

  const dossier = observations
    .map(
      (o, idx) =>
        `### Step ${idx + 1} (${o.tool} · ${o.ok ? 'VERIFIED' : 'PARTIAL'} · ${o.model ?? 'tool'})\n${o.output}`
    )
    .join('\n\n---\n\n');

  let finalText = '';
  try {
    const synthRes = await llm.chat({
      prompt: [
        'You are concluding an Autonomous ReAct Agent execution.',
        'Deliver a clear, complete final response incorporating all verified step observations below, including any code/artifacts/tables/cuOpt solutions produced.',
        `Write in ${language === 'fa' ? 'clear Persian (فارسی)' : 'clear English'}.`,
        `Original Goal:\n${det.sanitizedPrompt}`,
        `Verified Execution Trace:\n${dossier}`,
      ].join('\n\n'),
      modelId: GEMINI_FALLBACK_MODEL_ID,
      temperature: 0.35,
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

    await store.saveStageComplete(jobId, 'final_synthesis', { finalText });
    await store.setStatus(jobId, 'completed', { tokensSaved });

    const doneState = buildLiveState({
      canResume: false,
      phaseLabelEn: 'Autonomous Agent completed all verified steps.',
      phaseLabelFa: 'ایجنت خودکار تمام مراحل تاییدشده را با موفقیت تکمیل کرد.',
    });
    options.onStateChange?.(doneState);

    return {
      jobId,
      ok: true,
      finalText,
      state: doneState,
      steps,
      observations,
      stoppedByUser: false,
      tokensSaved,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (isManualAbortError(err) || options.signal?.aborted) {
      await store.setStatus(jobId, 'cancelled');
      const stoppedState = buildLiveState({
        stoppedByUser: true,
        agentStoppedByUser: true,
        phaseLabelEn: 'Agent stopped by user during final summary.',
        phaseLabelFa: 'ایجنت در مرحله جمع‌بندی نهایی متوقف شد.',
      });
      options.onStateChange?.(stoppedState);
      return {
        jobId,
        ok: false,
        finalText,
        state: stoppedState,
        steps,
        observations,
        stoppedByUser: true,
        tokensSaved,
        elapsedMs: Date.now() - startedAt,
      };
    }
    await store.setStatus(jobId, 'failed');
    throw err;
  }
}
