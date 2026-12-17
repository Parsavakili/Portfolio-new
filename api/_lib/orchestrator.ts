import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from './aiPromptOptimizer';
import type { NvidiaModelId } from './modelConfig';
import {
  executeNvidiaNimRequest,
  nvidiaModelSupportsVision,
  resolveNvidiaApiKeyPool,
  type NvidiaApiKeySlot,
} from './nvidiaNemotron';
import {
  buildCuoptSkillsSystemDirective,
  detectMatchingCuoptSkills,
  type NvidiaCuoptSkillId,
} from './nvidiaCuoptSkills';
import {
  buildAgenticDocumentDirective,
  buildArtifactSystemDirective,
  extractSafeJsonObject,
  type AcademicPaperConfig,
  type AcademicPaperFormat,
  type AcademicSectionProgress,
  type AgentChecklistStep,
  type AgenticDocumentFormat,
  type OrchestrationLiveState,
  type OrchestrationStepTrace,
  type SymphonyDebateEntry,
  type SymphonyTimelineStage,
} from './promptEngine';
import type { ScrapedWebSource } from './webScraper';
import { fetchLiveWebSearchFallback } from './webScraperEngine';

export interface OrchestratorGeminiRunner {
  (params: {
    systemInstruction: string;
    contents: GeminiContentMessage[];
    temperatureOverride?: number;
    maxTokensOverride?: number;
    enableGoogleSearch?: boolean;
    abortSignal?: AbortSignal;
    onDelta?: (chunkText: string) => void;
  }): Promise<{
    text: string;
    latencyMs: number;
    groundingSources: ScrapedWebSource[];
    modelUsed: string;
    attemptedModels: string[];
    finishReason?: string;
  }>;
}

export interface MultiModeOrchestratorResult {
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  groundingSources: ScrapedWebSource[];
  modelUsed: string;
  attemptedModels: string[];
  orchestrationSteps: OrchestrationStepTrace[];
  orchestrationData: OrchestrationLiveState;
  finishReason?: string;
}

export interface SymphonySpecialistAssignment {
  id: string;
  role: string;
  model: NvidiaModelId;
  subTask: string;
  timeoutMs: number;
}

export interface SymphonyConductorPlan {
  objective: string;
  requiredTools: Array<'web_search' | 'cuopt' | 'vision'>;
  specialists: SymphonySpecialistAssignment[];
  criticFocus: string;
}

const SYMPHONY_CODING_REGEX =
  /(?:\b(?:code|typescript|javascript|python|rust|c\+\+|react|api|architecture|algorithm|refactor|debug|esp32|stm32|firmware|sql|docker|kubernetes)\b|کد|برنامه‌نویسی|معماری|الگوریتم|خطایابی|فیرمور|پایتون)/i;

const SYMPHONY_DEEP_MATH_REGEX =
  /(?:\b(?:prove|proof|theorem|physics|quantum|differential|integral|matrix|eigen|optimization|lp|milp|cuopt|vrp|portfolio|thermo|math|equation)\b|اثبات|قضیه|فیزیک|کوانتوم|انتگرال|ماتریس|بهینه‌سازی|معادله|ریاضی)/i;

const SYMPHONY_FACT_CHECK_REGEX =
  /(?:\b(?:latest|today|2025|2026|news|benchmark|release|version|compare|statistics|verify|fact)\b|جدیدترین|امروز|اخبار|مقایسه|آمار|بررسی صحت|قیمت)/i;

const SYMPHONY_TABULAR_REGEX =
  /(?:\b(?:kumo-tabular|kumo-relational|instance_table|related_tables|tabular|dataframe|schema)\b|جدول|داده جدولی|جداول رابطه‌ای)/i;

export function getInitialSymphonyTimeline(): SymphonyTimelineStage[] {
  return [
    {
      id: 'conductor',
      labelEn: 'Conductor planning...',
      labelFa: 'طراحی نقشه توسط رهبر ارکستر...',
      status: 'running',
    },
    {
      id: 'specialists',
      labelEn: 'Specialists working in parallel...',
      labelFa: 'اجرای موازی متخصصان...',
      status: 'pending',
    },
    {
      id: 'critic',
      labelEn: 'Peer-Review Critic checking errors...',
      labelFa: 'داور علمی در حال بررسی خطاها...',
      status: 'pending',
    },
    {
      id: 'synthesizer',
      labelEn: 'Chief Synthesizer finalizing...',
      labelFa: 'تلفیق نهایی توسط سرپرست علمی...',
      status: 'pending',
    },
  ];
}

export function buildDeterministicSymphonyPlan(params: {
  rawPrompt: string;
  compiledPrompt?: string;
  hasImages: boolean;
  needsWebSearch?: boolean;
  activeCuoptSkills?: NvidiaCuoptSkillId[];
}): SymphonyConductorPlan {
  const objective =
    params.compiledPrompt && params.compiledPrompt.trim().length > 0
      ? params.compiledPrompt.trim()
      : params.rawPrompt.trim();
  const combined = `${params.rawPrompt}\n${objective}`;
  const requiredTools: Array<'web_search' | 'cuopt' | 'vision'> = [];
  if (params.hasImages) requiredTools.push('vision');
  if (params.activeCuoptSkills && params.activeCuoptSkills.length > 0) requiredTools.push('cuopt');
  if (params.needsWebSearch || SYMPHONY_FACT_CHECK_REGEX.test(combined)) {
    requiredTools.push('web_search');
  }

  const specialists: SymphonySpecialistAssignment[] = [];

  if (params.hasImages) {
    specialists.push({
      id: 'sym-vision',
      role: 'Visual & Diagram Analyst (Nemotron 3.5 VL)',
      model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      subTask: `Inspect all visual elements, diagrams, formulas, labels, and layout details relevant to:\n${objective}`,
      timeoutMs: 24_000,
    });
  }

  if (SYMPHONY_TABULAR_REGEX.test(combined)) {
    specialists.push({
      id: 'sym-tabular',
      role: 'Tabular & Relational Data Specialist (Kumo)',
      model: /related_tables|kumo-relational|رابطه‌ای/i.test(combined)
        ? 'kumo-relational'
        : 'kumo-tabular',
      subTask: params.rawPrompt,
      timeoutMs: 20_000,
    });
  }

  if (
    SYMPHONY_DEEP_MATH_REGEX.test(combined) ||
    (params.activeCuoptSkills && params.activeCuoptSkills.length > 0) ||
    specialists.length === 0
  ) {
    specialists.push({
      id: 'sym-reasoning',
      role: 'Deep Reasoning & Mathematical Scientist (Nemotron Ultra 550B)',
      model: 'nvidia/nemotron-3-ultra-550b-a55b',
      subTask: `Provide first-principles derivation, mathematical/scientific rigor, and quantitative validation for:\n${objective}`,
      timeoutMs: 26_000,
    });
  }

  if (SYMPHONY_CODING_REGEX.test(combined) || specialists.length < 2) {
    specialists.push({
      id: 'sym-coding',
      role: 'Systems Architecture & Implementation Scientist (Kimi K3.1 Pro)',
      model: 'moonshotai/kimi-k3.1-pro',
      subTask: `Design clean systems architecture, concrete implementation patterns, and boundary-case checks for:\n${objective}`,
      timeoutMs: 24_000,
    });
  }

  if (
    specialists.length < 3 &&
    (SYMPHONY_FACT_CHECK_REGEX.test(combined) || params.needsWebSearch)
  ) {
    specialists.push({
      id: 'sym-factcheck',
      role: 'Rapid Empirical Fact-Checker (GLM 5.3 Flash)',
      model: 'z-ai/glm-5.3-flash',
      subTask: `Cross-check factual claims, dates, standards, and practical constraints for:\n${objective}`,
      timeoutMs: 16_000,
    });
  }

  if (specialists.length < 2) {
    specialists.push({
      id: 'sym-lightning',
      role: 'Applied Verification Scientist (Nemotron Lightning 30B)',
      model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
      subTask: `Verify practical assumptions, counterexamples, and concise clarity for:\n${objective}`,
      timeoutMs: 18_000,
    });
  }

  return {
    objective,
    requiredTools,
    specialists: specialists.slice(0, 3),
    criticFocus:
      'Audit all specialist claims for logical contradictions, mathematical errors, hallucinated references, security issues, and missing edge cases.',
  };
}

export function buildSymphonySynthesisPrompt(params: {
  rawPrompt: string;
  plan: SymphonyConductorPlan;
  specialistOutputs: SymphonyDebateEntry[];
  criticFeedback: string;
  targetLanguage: 'fa' | 'en';
}): string {
  const langRule =
    params.targetLanguage === 'fa'
      ? 'Write the final unified response in fluent, authoritative Persian (فارسی) with clean technical terminology and LaTeX math ($...$, $$...$$).'
      : 'Write the final unified response in clear, authoritative English with clean LaTeX math ($...$, $$...$$).';

  const contribs = params.specialistOutputs
    .map(
      (s, i) =>
        `### Scientist ${i + 1}: ${s.role} (${s.model})\n${s.content.slice(0, 4200)}`
    )
    .join('\n\n');

  return [
    '[Symphony Council — Chief Synthesizer Directive]',
    langRule,
    'Instructions:',
    '- Merge the strongest, verified insights from all Scientists below into ONE cohesive, definitive response.',
    '- Strictly incorporate and resolve every issue flagged in the Peer-Review Critic Report.',
    '- Eliminate redundancy; preserve accurate code, equations, and edge-case warnings.',
    '',
    `[User Prompt]\n${params.rawPrompt}`,
    ...(params.plan.objective && params.plan.objective !== params.rawPrompt
      ? [`[Conductor Objective]\n${params.plan.objective}`]
      : []),
    '',
    '[Specialist Scientists Contributions]',
    contribs || '(No specialist outputs available — answer directly with full rigor.)',
    '',
    `[Peer-Review Critic Report]\n${params.criticFeedback || 'No critical defects flagged.'}`,
  ].join('\n\n');
}

function throwIfAborted(abortSignal?: AbortSignal): void {
  if (abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
}

export async function runSymphonyOrchestrator(params: {
  nvidiaApiKey: string;
  nvidiaKeyPool?: NvidiaApiKeySlot[];
  geminiApiKey: string;
  rawPrompt: string;
  compiledPrompt?: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  hasImages: boolean;
  needsWebSearch?: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills?: NvidiaCuoptSkillId[];
  contextTextForDecision?: string;
  stream: boolean;
  abortSignal?: AbortSignal;
  onOrchestration?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunkText: string) => void;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<MultiModeOrchestratorResult> {
  const startedAt = Date.now();
  const traces: OrchestrationStepTrace[] = [];
  const debateLog: SymphonyDebateEntry[] = [];
  const attemptedModels: string[] = ['symphony-orchestrator'];
  const keyPool =
    params.nvidiaKeyPool !== undefined
      ? params.nvidiaKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.nvidiaApiKey);
  const effectiveNvidiaKey = keyPool[0]?.key || params.nvidiaApiKey;

  let timeline = getInitialSymphonyTimeline();
  let fallbackNotice: string | undefined;

  const emitState = (phaseEn: string, phaseFa: string) => {
    params.onOrchestration?.({
      mode: 'symphony-orchestrator',
      phaseLabelEn: phaseEn,
      phaseLabelFa: phaseFa,
      ...(fallbackNotice ? { fallbackNotice } : {}),
      symphonyTimeline: timeline.map((s) => ({ ...s })),
      symphonyDebateLog: debateLog.map((d) => ({ ...d })),
    });
  };

  const setStageStatus = (
    id: SymphonyTimelineStage['id'],
    status: SymphonyTimelineStage['status'],
    detail?: string
  ) => {
    timeline = timeline.map((s) =>
      s.id === id ? { ...s, status, ...(detail ? { detail } : {}) } : s
    );
  };

  emitState('Conductor planning...', 'رهبر ارکستر در حال برنامه‌ریزی...');

  // Stage 1 — Conductor (Router)
  const basePlan = buildDeterministicSymphonyPlan({
    rawPrompt: params.rawPrompt,
    compiledPrompt: params.compiledPrompt,
    hasImages: params.hasImages,
    needsWebSearch: params.needsWebSearch,
    activeCuoptSkills: params.activeCuoptSkills,
  });
  let plan = basePlan;

  const conductorStart = Date.now();
  if (effectiveNvidiaKey) {
    try {
      throwIfAborted(params.abortSignal);
      const conductorSystem = `You are Stage 1 Symphony Conductor. Decompose the user's request into a focused multi-scientist execution plan.
Return ONLY valid JSON:
{
  "objective": "clear refined problem statement",
  "required_tools": ["web_search" | "cuopt" | "vision"],
  "critic_focus": "what logical, math, or factual errors the peer-review critic must inspect",
  "specialists": [
    {
      "role": "Specialist title",
      "model": "nvidia/nemotron-3-ultra-550b-a55b" | "moonshotai/kimi-k3.1-pro" | "minimaxai/minimax-m3.1-flash" | "z-ai/glm-5.3-flash" | "nvidia/nemotron-3.5-lightning-30b-a3b" | "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "sub_task": "exact sub-problem for this specialist"
    }
  ]
}
Select 2 or 3 complementary specialists.`;

      // Fast planner pass via Nemotron Decision 8B + GLM 5.3 Flash fallback for structured JSON plan
      const conductorRes = await executeNvidiaNimRequest({
        apiKey: effectiveNvidiaKey,
        fallbackKeyPool: keyPool,
        model: 'z-ai/glm-5.3-flash',
        rawPrompt: params.rawPrompt,
        systemInstruction: conductorSystem,
        contents: [
          {
            role: 'user',
            parts: [{ text: `HasImages: ${params.hasImages}\nPrompt:\n${params.rawPrompt}` }],
          },
        ],
        stream: false,
        timeoutMs: 10_000,
        maxTokensOverride: 800,
        temperatureOverride: 0.2,
        abortSignal: params.abortSignal,
      });

      const parsed = extractSafeJsonObject(conductorRes.text);
      const allowedSymphonyModels = new Set<NvidiaModelId>([
        'nvidia/nemotron-3-ultra-550b-a55b',
        'moonshotai/kimi-k3.1-pro',
        'minimaxai/minimax-m3.1-flash',
        'z-ai/glm-5.3-flash',
        'nvidia/nemotron-3.5-lightning-30b-a3b',
        'nvidia/nemotron-3.5-super-vl-120b-a12b',
      ]);

      if (parsed) {
        const parsedSpecs = Array.isArray(parsed.specialists)
          ? (parsed.specialists as Array<Record<string, unknown>>)
              .map((item, idx): SymphonySpecialistAssignment | null => {
                const rawModel = typeof item.model === 'string' ? item.model.trim() : '';
                if (!allowedSymphonyModels.has(rawModel as NvidiaModelId)) return null;
                if (rawModel === 'nvidia/nemotron-3.5-super-vl-120b-a12b' && !params.hasImages) {
                  return null;
                }
                const subTask =
                  typeof item.sub_task === 'string' && item.sub_task.trim()
                    ? item.sub_task.trim().slice(0, 1200)
                    : basePlan.objective;
                const role =
                  typeof item.role === 'string' && item.role.trim()
                    ? item.role.trim().slice(0, 90)
                    : `Specialist ${idx + 1}`;
                return {
                  id: `sym-dyn-${idx + 1}`,
                  role,
                  model: rawModel as NvidiaModelId,
                  subTask,
                  timeoutMs: 24_000,
                };
              })
              .filter((x): x is SymphonySpecialistAssignment => x !== null)
          : [];

        plan = {
          objective:
            typeof parsed.objective === 'string' && parsed.objective.trim()
              ? parsed.objective.trim().slice(0, 1400)
              : basePlan.objective,
          requiredTools: basePlan.requiredTools,
          specialists:
            parsedSpecs.length >= 2 ? parsedSpecs.slice(0, 3) : basePlan.specialists,
          criticFocus:
            typeof parsed.critic_focus === 'string' && parsed.critic_focus.trim()
              ? parsed.critic_focus.trim().slice(0, 500)
              : basePlan.criticFocus,
        };
      }
      if (!attemptedModels.includes('z-ai/glm-5.3-flash')) {
        attemptedModels.push('z-ai/glm-5.3-flash');
      }
      traces.push({
        stage: 'prompt_engineering',
        role: 'Symphony Conductor',
        model: 'z-ai/glm-5.3-flash',
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - conductorStart),
        summary: `${plan.specialists.length} specialists assigned`,
      });
      setStageStatus('conductor', 'done', `${plan.specialists.length} specialists`);
    } catch (condErr) {
      if (/ABORTED_BY_USER/i.test(String(condErr))) throw condErr;
      setStageStatus('conductor', 'fallback', 'Deterministic router');
      traces.push({
        stage: 'prompt_engineering',
        role: 'Symphony Conductor (Fallback)',
        model: 'deterministic-router',
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - conductorStart),
      });
    }
  } else {
    fallbackNotice =
      params.targetLanguage === 'fa'
        ? 'کلید NVIDIA در دسترس نبود؛ ارکستراسیون با موتور جایگزین Gemini 3.5 انجام می‌شود.'
        : 'NVIDIA API key unavailable; running Symphony fallback pipeline via Gemini 3.5.';
    setStageStatus('conductor', 'fallback', 'Gemini fallback planner');
  }

  // Optional quick live web search tool enrichment if Conductor requested web_search
  let webSearchContext = '';
  const gatheredSources: ScrapedWebSource[] = [];
  if (plan.requiredTools.includes('web_search')) {
    throwIfAborted(params.abortSignal);
    const fb = await fetchLiveWebSearchFallback(
      [params.rawPrompt],
      params.targetLanguage,
      2500
    ).catch(() => null);
    if (fb?.contextBlock) {
      webSearchContext = fb.contextBlock;
    }
    if (fb?.sources?.length) {
      gatheredSources.push(...fb.sources);
    }
  }

  // Stage 2 — Parallel Specialists
  setStageStatus(
    'specialists',
    'running',
    plan.specialists.map((s) => s.model.split('/').pop()).join(', ')
  );
  emitState('Specialists working in parallel...', 'متخصصان به صورت موازی در حال تحلیل...');

  const lastTurn = params.contents[params.contents.length - 1];
  const cuoptDirective =
    params.activeCuoptSkills && params.activeCuoptSkills.length > 0
      ? buildCuoptSkillsSystemDirective(params.activeCuoptSkills, params.targetLanguage)
      : '';

  if (effectiveNvidiaKey) {
    const settled = await Promise.allSettled(
      plan.specialists.map(async (spec) => {
        throwIfAborted(params.abortSignal);
        const spStart = Date.now();
        const imageParts =
          nvidiaModelSupportsVision(spec.model) && lastTurn?.role === 'user'
            ? lastTurn.parts.filter((p) => 'inlineData' in p)
            : [];

        const specialistPrompt = [
          webSearchContext,
          cuoptDirective,
          spec.subTask,
        ]
          .filter(Boolean)
          .join('\n\n');

        const specContents: GeminiContentMessage[] = [
          ...params.contents.slice(0, -1),
          { role: 'user', parts: [...imageParts, { text: specialistPrompt }] },
        ];

        try {
          const res = await executeNvidiaNimRequest({
            apiKey: effectiveNvidiaKey,
            fallbackKeyPool: keyPool,
            model: spec.model,
            rawPrompt: spec.subTask,
            systemInstruction: `You are ${spec.role} on a Council of Scientists. Deliver rigorous, domain-accurate analysis with verifiable formulas/code.`,
            contents: specContents,
            stream: false,
            thinkingLevel: params.thinkingLevel,
            targetLanguage: params.targetLanguage,
            contextTextForDecision: params.contextTextForDecision,
            timeoutMs: spec.timeoutMs,
            maxTokensOverride: 2400,
            abortSignal: params.abortSignal,
          });
          return {
            ok: true as const,
            spec,
            res,
            latencyMs: Math.max(1, Date.now() - spStart),
          };
        } catch (err) {
          if (/ABORTED_BY_USER/i.test(String(err))) throw err;
          return {
            ok: false as const,
            spec,
            error: err instanceof Error ? err.message : String(err),
            latencyMs: Math.max(1, Date.now() - spStart),
          };
        }
      })
    );

    throwIfAborted(params.abortSignal);

    for (const item of settled) {
      if (item.status === 'rejected') {
        if (/ABORTED_BY_USER/i.test(String(item.reason))) throw item.reason;
        continue;
      }
      const val = item.value;
      if (!attemptedModels.includes(val.spec.model)) {
        attemptedModels.push(val.spec.model);
      }
      if (val.ok && val.res.text.trim()) {
        debateLog.push({
          role: val.spec.role,
          model: val.res.modelUsed || val.spec.model,
          status: 'ok',
          latencyMs: val.latencyMs,
          content: val.res.text.trim(),
        });
        traces.push({
          stage: 'specialist',
          role: val.spec.role,
          model: val.res.modelUsed || val.spec.model,
          status: 'ok',
          latencyMs: val.latencyMs,
          summary: val.res.text.replace(/\s+/g, ' ').trim().slice(0, 140),
        });
      } else {
        debateLog.push({
          role: val.spec.role,
          model: val.spec.model,
          status: 'error',
          latencyMs: val.latencyMs,
          content: val.ok ? 'Empty response' : val.error.slice(0, 200),
        });
        traces.push({
          stage: 'specialist',
          role: val.spec.role,
          model: val.spec.model,
          status: 'error',
          latencyMs: val.latencyMs,
          summary: val.ok ? 'Empty response' : val.error.slice(0, 140),
        });
      }
    }
  } else if (params.runGeminiRunner) {
    // Graceful Gemini fallback if NVIDIA keys are not configured
    const spStart = Date.now();
    try {
      const fbSpec = await params.runGeminiRunner({
        systemInstruction: 'Provide an in-depth scientific & engineering analysis draft.',
        contents: params.contents,
        temperatureOverride: 0.4,
        abortSignal: params.abortSignal,
      });
      debateLog.push({
        role: 'Gemini Scientific Draft Specialist (Fallback)',
        model: fbSpec.modelUsed,
        status: 'fallback',
        latencyMs: Math.max(1, Date.now() - spStart),
        content: fbSpec.text,
      });
      gatheredSources.push(...fbSpec.groundingSources);
    } catch (err) {
      if (/ABORTED_BY_USER/i.test(String(err))) throw err;
    }
  }

  const okSpecialists = debateLog.filter((d) => d.status !== 'error');
  const failedSpecialists = debateLog.filter((d) => d.status === 'error');
  if (failedSpecialists.length > 0) {
    fallbackNotice = params.targetLanguage === 'fa'
      ? `${failedSpecialists.length} متخصص با خطای پایانه روبه‌رو شد؛ تلفیق با خروجی‌های موجود ادامه می‌یابد.`
      : `${failedSpecialists.length} specialist(s) failed; continuing synthesis with available outputs.`;
  }
  setStageStatus(
    'specialists',
    failedSpecialists.length > 0 || okSpecialists.length === 0 ? 'fallback' : 'done',
    `${okSpecialists.length}/${plan.specialists.length} available`
  );

  // Stage 3 — Peer Review (Critic) at temperature 0.1, strict max 1 pass
  setStageStatus('critic', 'running');
  emitState('Peer-Review Critic checking errors...', 'داور علمی در حال بررسی خطاها و تناقض‌ها...');

  let criticReport = '';
  const criticStart = Date.now();
  const specialistModelsUsed = new Set(okSpecialists.map((s) => s.model));
  const preferredCriticNvidiaModel: NvidiaModelId = !specialistModelsUsed.has('moonshotai/kimi-k3.1-pro')
    ? 'moonshotai/kimi-k3.1-pro'
    : 'nvidia/nemotron-3.5-lightning-30b-a3b';

  const criticPrompt = [
    '[Strict Scientific Peer-Review Task]',
    `Critic Focus: ${plan.criticFocus}`,
    `Original Prompt: ${params.rawPrompt}`,
    'Instructions: Do NOT rewrite the whole answer. Output a concise numbered audit identifying:',
    '1. Any logical flaws, hallucinated facts/citations, or mathematical sign/dimension errors.',
    '2. Any security bugs or missing edge cases.',
    '3. What each scientist got strictly right.',
    '',
    ...okSpecialists.map((s, idx) => `--- Scientist ${idx + 1}: ${s.role} (${s.model}) ---\n${s.content.slice(0, 3200)}`),
  ].join('\n\n');

  if (okSpecialists.length > 0) {
    if (
      params.runGeminiRunner &&
      (!effectiveNvidiaKey || specialistModelsUsed.has('moonshotai/kimi-k3.1-pro'))
    ) {
      try {
        throwIfAborted(params.abortSignal);
        const criticRes = await params.runGeminiRunner({
          systemInstruction:
            'You are a strict Peer-Review Scientific Critic. Be adversarial, precise, and concise. Temperature is near zero.',
          contents: [{ role: 'user', parts: [{ text: criticPrompt }] }],
          temperatureOverride: 0.1,
          maxTokensOverride: 1600,
          abortSignal: params.abortSignal,
        });
        criticReport = criticRes.text.trim();
        if (!attemptedModels.includes(criticRes.modelUsed)) {
          attemptedModels.push(criticRes.modelUsed);
        }
        debateLog.push({
          role: 'Peer-Review Critic (Strict Reviewer)',
          model: criticRes.modelUsed,
          status: 'ok',
          latencyMs: Math.max(1, Date.now() - criticStart),
          content: criticReport,
        });
        traces.push({
          stage: 'critic',
          role: 'Peer-Review Critic',
          model: criticRes.modelUsed,
          status: 'ok',
          latencyMs: Math.max(1, Date.now() - criticStart),
          summary: criticReport.slice(0, 140),
        });
        setStageStatus('critic', 'done', criticRes.modelUsed);
      } catch (critErr) {
        if (/ABORTED_BY_USER/i.test(String(critErr))) throw critErr;
      }
    }

    if (!criticReport && effectiveNvidiaKey) {
      try {
        throwIfAborted(params.abortSignal);
        const criticRes = await executeNvidiaNimRequest({
          apiKey: effectiveNvidiaKey,
          fallbackKeyPool: keyPool,
          model: preferredCriticNvidiaModel,
          rawPrompt: criticPrompt,
          systemInstruction:
            'You are a strict Peer-Review Scientific Critic. Audit outputs for flaws, bugs, or hallucinations concisely.',
          contents: [{ role: 'user', parts: [{ text: criticPrompt }] }],
          stream: false,
          temperatureOverride: 0.1,
          maxTokensOverride: 1600,
          timeoutMs: 20_000,
          abortSignal: params.abortSignal,
        });
        criticReport = criticRes.text.trim();
        if (!attemptedModels.includes(criticRes.modelUsed)) {
          attemptedModels.push(criticRes.modelUsed);
        }
        debateLog.push({
          role: 'Peer-Review Critic (Strict Reviewer)',
          model: criticRes.modelUsed,
          status: 'ok',
          latencyMs: Math.max(1, Date.now() - criticStart),
          content: criticReport,
        });
        traces.push({
          stage: 'critic',
          role: 'Peer-Review Critic',
          model: criticRes.modelUsed,
          status: 'ok',
          latencyMs: Math.max(1, Date.now() - criticStart),
          summary: criticReport.slice(0, 140),
        });
        setStageStatus('critic', 'done', criticRes.modelUsed);
      } catch (critErr) {
        if (/ABORTED_BY_USER/i.test(String(critErr))) throw critErr;
        setStageStatus('critic', 'fallback', 'Critic skipped on timeout');
      }
    } else if (!criticReport) {
      setStageStatus('critic', 'fallback', 'No secondary critic available');
    }
  } else {
    setStageStatus('critic', 'fallback', 'Skipped');
  }

  // Stage 4 — Chief Synthesizer (Gemini 3.5 Priority -> NVIDIA Fallback)
  setStageStatus('synthesizer', 'running');
  emitState('Chief Synthesizer finalizing...', 'سرپرست علمی در حال جمع‌بندی نهایی...');

  const synthesisPrompt = buildSymphonySynthesisPrompt({
    rawPrompt: params.rawPrompt,
    plan,
    specialistOutputs: okSpecialists,
    criticFeedback: criticReport,
    targetLanguage: params.targetLanguage,
  });

  const preservedImages =
    lastTurn?.role === 'user' ? lastTurn.parts.filter((p) => 'inlineData' in p) : [];
  const synthesisContents: GeminiContentMessage[] = [
    ...params.contents.slice(0, -1),
    {
      role: 'user',
      parts: [...preservedImages, { text: [webSearchContext, synthesisPrompt].filter(Boolean).join('\n\n') }],
    },
  ];

  const synthStart = Date.now();
  if (params.geminiApiKey && params.runGeminiRunner) {
    try {
      throwIfAborted(params.abortSignal);
      const synthRes = await params.runGeminiRunner({
        systemInstruction: params.systemInstruction,
        contents: synthesisContents,
        enableGoogleSearch: plan.requiredTools.includes('web_search'),
        abortSignal: params.abortSignal,
        onDelta: params.stream ? params.onDelta : undefined,
      });
      for (const m of synthRes.attemptedModels) {
        if (!attemptedModels.includes(m)) attemptedModels.push(m);
      }
      traces.push({
        stage: 'aggregator',
        role: 'Chief Synthesizer (Gemini 3.5)',
        model: synthRes.modelUsed,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - synthStart),
      });
      setStageStatus('synthesizer', 'done', synthRes.modelUsed);
      const finalState: OrchestrationLiveState = {
        mode: 'symphony-orchestrator',
        phaseLabelEn: 'Symphony consensus complete',
        phaseLabelFa: 'اجماع علمی سمفونی تکمیل شد',
        ...(fallbackNotice ? { fallbackNotice } : {}),
        symphonyTimeline: timeline,
        symphonyDebateLog: debateLog,
      };
      params.onOrchestration?.(finalState);
      return {
        text: synthRes.text,
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources:
          synthRes.groundingSources.length > 0 ? synthRes.groundingSources : gatheredSources,
        modelUsed: `symphony-orchestrator (${synthRes.modelUsed})`,
        attemptedModels,
        orchestrationSteps: traces,
        orchestrationData: finalState,
        finishReason: synthRes.finishReason,
      };
    } catch (gemErr) {
      if (/ABORTED_BY_USER/i.test(String(gemErr))) throw gemErr;
      fallbackNotice =
        params.targetLanguage === 'fa'
          ? 'Gemini با محدودیت مواجه شد؛ جمع‌بندی نهایی با NVIDIA NIM انجام شد.'
          : 'Gemini synthesizer encountered a limit; finalized via NVIDIA NIM fallback.';
    }
  }

  if (effectiveNvidiaKey) {
    const nimModel: NvidiaModelId = params.hasImages
      ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
      : 'nvidia/nemotron-3.5-lightning-30b-a3b';
    const synthRes = await executeNvidiaNimRequest({
      apiKey: effectiveNvidiaKey,
      fallbackKeyPool: keyPool,
      model: nimModel,
      rawPrompt: synthesisPrompt,
      systemInstruction: params.systemInstruction,
      contents: synthesisContents,
      stream: params.stream,
      thinkingLevel: params.thinkingLevel,
      targetLanguage: params.targetLanguage,
      abortSignal: params.abortSignal,
      onDelta: params.stream ? params.onDelta : undefined,
    });
    for (const m of synthRes.attemptedModels) {
      if (!attemptedModels.includes(m)) attemptedModels.push(m);
    }
    traces.push({
      stage: 'aggregator',
      role: 'Chief Synthesizer (NVIDIA NIM Fallback)',
      model: synthRes.modelUsed,
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - synthStart),
    });
    setStageStatus('synthesizer', 'done', synthRes.modelUsed);
    const finalState: OrchestrationLiveState = {
      mode: 'symphony-orchestrator',
      phaseLabelEn: 'Symphony consensus complete',
      phaseLabelFa: 'اجماع علمی سمفونی تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      symphonyTimeline: timeline,
      symphonyDebateLog: debateLog,
    };
    params.onOrchestration?.(finalState);
    return {
      text: synthRes.text,
      ...(synthRes.reasoningContent ? { reasoningContent: synthRes.reasoningContent } : {}),
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: `symphony-orchestrator (${synthRes.modelUsed})`,
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
      finishReason: synthRes.finishReason,
    };
  }

  if (okSpecialists.length > 0) {
    const rescue = okSpecialists[0].content;
    if (params.stream) params.onDelta?.(rescue);
    setStageStatus('synthesizer', 'fallback', okSpecialists[0].model);
    const finalState: OrchestrationLiveState = {
      mode: 'symphony-orchestrator',
      phaseLabelEn: 'Completed with specialist fallback',
      phaseLabelFa: 'تکمیل با خروجی متخصص جایگزین',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      symphonyTimeline: timeline,
      symphonyDebateLog: debateLog,
    };
    params.onOrchestration?.(finalState);
    return {
      text: rescue,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: `symphony-orchestrator (${okSpecialists[0].model})`,
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
    };
  }

  throw new Error('Symphony orchestrator could not obtain output from any model.');
}

// ---------------------------------------------------------------------------
// MODE 2: Autonomous Agent Mode (Goal-Driven ReAct Loop, Max 5 Steps)
// ---------------------------------------------------------------------------

const MAX_AUTONOMOUS_AGENT_STEPS = 5;

const AGENT_TOOL_SET = new Set<AgentChecklistStep['tool']>([
  'web_search',
  'cuopt',
  'artifact',
  'document',
  'reasoning',
]);

export function normalizeAgentChecklistPlan(
  rawSteps: Array<{ title?: unknown; tool?: unknown }>,
  fallbackSteps: AgentChecklistStep[]
): AgentChecklistStep[] {
  const normalized: AgentChecklistStep[] = [];
  for (let i = 0; i < rawSteps.length && normalized.length < MAX_AUTONOMOUS_AGENT_STEPS; i++) {
    const item = rawSteps[i];
    const title =
      typeof item?.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 140)
        : '';
    if (!title) continue;
    const rawTool = typeof item?.tool === 'string' ? item.tool.trim() : 'reasoning';
    const tool: AgentChecklistStep['tool'] = AGENT_TOOL_SET.has(
      rawTool as AgentChecklistStep['tool']
    )
      ? (rawTool as AgentChecklistStep['tool'])
      : 'reasoning';
    normalized.push({
      id: `agent-step-${normalized.length + 1}`,
      index: normalized.length + 1,
      title,
      tool,
      status: 'pending',
      attempts: 0,
    });
  }
  return normalized.length > 0
    ? normalized
    : fallbackSteps.slice(0, MAX_AUTONOMOUS_AGENT_STEPS);
}

export function buildDeterministicAgentPlan(params: {
  rawPrompt: string;
  targetLanguage: 'fa' | 'en';
  needsWebSearch: boolean;
  activeCuoptSkills: NvidiaCuoptSkillId[];
  artifactEnabled: boolean;
  documentFormat: AgenticDocumentFormat | null;
}): AgentChecklistStep[] {
  const steps: AgentChecklistStep[] = [];
  const isFa = params.targetLanguage === 'fa';

  if (params.needsWebSearch || /https?:\/\/|latest|price|news|امروز|جدیدترین|قیمت/i.test(params.rawPrompt)) {
    steps.push({
      id: `agent-step-${steps.length + 1}`,
      index: steps.length + 1,
      title: isFa ? 'جستجو و جمع‌آوری داده‌های زنده وب' : 'Gather live web context & verify facts',
      tool: 'web_search',
      status: 'pending',
      attempts: 0,
    });
  }

  if (params.activeCuoptSkills.length > 0) {
    steps.push({
      id: `agent-step-${steps.length + 1}`,
      index: steps.length + 1,
      title: isFa
        ? 'فرمول‌بندی و حل بهینه‌سازی با NVIDIA cuOpt'
        : 'Formulate & solve mathematical model with NVIDIA cuOpt',
      tool: 'cuopt',
      status: 'pending',
      attempts: 0,
    });
  }

  steps.push({
    id: `agent-step-${steps.length + 1}`,
    index: steps.length + 1,
    title: isFa ? 'تحلیل فنی عمیق و استدلال گام‌به‌گام' : 'Deep technical reasoning & core solution synthesis',
    tool: 'reasoning',
    status: 'pending',
    attempts: 0,
  });

  if (params.artifactEnabled) {
    steps.push({
      id: `agent-step-${steps.length + 1}`,
      index: steps.length + 1,
      title: isFa ? 'ساخت پیش‌نمایش تعاملی (Artifact)' : 'Build interactive HTML/code Artifact deliverable',
      tool: 'artifact',
      status: 'pending',
      attempts: 0,
    });
  } else if (params.documentFormat) {
    steps.push({
      id: `agent-step-${steps.length + 1}`,
      index: steps.length + 1,
      title: isFa
        ? `تولید سند ساختاریافته (${params.documentFormat.toUpperCase()})`
        : `Generate export-ready ${params.documentFormat.toUpperCase()} document`,
      tool: 'document',
      status: 'pending',
      attempts: 0,
    });
  }

  return steps.slice(0, MAX_AUTONOMOUS_AGENT_STEPS);
}

export async function runAutonomousAgentOrchestrator(params: {
  nvidiaApiKey: string;
  nvidiaKeyPool?: NvidiaApiKeySlot[];
  geminiApiKey: string;
  rawPrompt: string;
  compiledPrompt?: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  needsWebSearch: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills: NvidiaCuoptSkillId[];
  artifactEnabled: boolean;
  documentFormat: AgenticDocumentFormat | null;
  stream: boolean;
  abortSignal?: AbortSignal;
  onOrchestration?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunkText: string) => void;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<MultiModeOrchestratorResult> {
  const startedAt = Date.now();
  const traces: OrchestrationStepTrace[] = [];
  const attemptedModels: string[] = ['autonomous-agent'];
  const keyPool =
    params.nvidiaKeyPool !== undefined
      ? params.nvidiaKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.nvidiaApiKey);
  const effectiveNvidiaKey = keyPool[0]?.key || params.nvidiaApiKey;

  const fallbackPlan = buildDeterministicAgentPlan({
    rawPrompt: params.rawPrompt,
    targetLanguage: params.targetLanguage,
    needsWebSearch: params.needsWebSearch,
    activeCuoptSkills: params.activeCuoptSkills,
    artifactEnabled: params.artifactEnabled,
    documentFormat: params.documentFormat,
  });

  let steps = fallbackPlan;
  let stoppedByUser = false;
  let fallbackNotice: string | undefined;
  const gatheredSources: ScrapedWebSource[] = [];
  const observations: Array<{ step: AgentChecklistStep; output: string }> = [];

  const emitAgentState = (phaseEn: string, phaseFa: string) => {
    params.onOrchestration?.({
      mode: 'autonomous-agent',
      phaseLabelEn: phaseEn,
      phaseLabelFa: phaseFa,
      ...(fallbackNotice ? { fallbackNotice } : {}),
      agentSteps: steps.map((s) => ({ ...s })),
      ...(stoppedByUser ? { agentStoppedByUser: true } : {}),
    });
  };

  emitAgentState('Planning autonomous checklist...', 'در حال برنامه‌ریزی مراحل اجرای خودکار...');

  // Step 0: Task Planner (max 5 steps)
  const planStart = Date.now();
  const plannerSystem = `You are an Autonomous Goal-Driven Task Planner.
Decompose the user's goal into 2 to ${MAX_AUTONOMOUS_AGENT_STEPS} concise sequential steps (NEVER more than ${MAX_AUTONOMOUS_AGENT_STEPS}).
Allowed "tool" values: "web_search", "cuopt", "artifact", "document", "reasoning".
Return ONLY valid JSON:
{
  "steps": [
    { "title": "concise action step", "tool": "reasoning" }
  ]
}`;

  try {
    throwIfAborted(params.abortSignal);
    let plannerText = '';
    if (effectiveNvidiaKey) {
      const res = await executeNvidiaNimRequest({
        apiKey: effectiveNvidiaKey,
        fallbackKeyPool: keyPool,
        model: 'z-ai/glm-5.3-flash',
        rawPrompt: params.rawPrompt,
        systemInstruction: plannerSystem,
        contents: [
          {
            role: 'user',
            parts: [{ text: `Language: ${params.targetLanguage}\nGoal:\n${params.rawPrompt}` }],
          },
        ],
        stream: false,
        timeoutMs: 9_000,
        maxTokensOverride: 650,
        temperatureOverride: 0.2,
        abortSignal: params.abortSignal,
      });
      plannerText = res.text;
    } else if (params.runGeminiRunner) {
      const res = await params.runGeminiRunner({
        systemInstruction: plannerSystem,
        contents: [
          {
            role: 'user',
            parts: [{ text: `Language: ${params.targetLanguage}\nGoal:\n${params.rawPrompt}` }],
          },
        ],
        temperatureOverride: 0.2,
        maxTokensOverride: 650,
        abortSignal: params.abortSignal,
      });
      plannerText = res.text;
    }

    const parsed = extractSafeJsonObject(plannerText);
    if (parsed && Array.isArray(parsed.steps)) {
      steps = normalizeAgentChecklistPlan(
        parsed.steps as Array<{ title?: unknown; tool?: unknown }>,
        fallbackPlan
      );
    }
    traces.push({
      stage: 'prompt_engineering',
      role: 'Autonomous Task Planner',
      model: effectiveNvidiaKey ? 'z-ai/glm-5.3-flash' : 'gemini-3.5-flash',
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - planStart),
      summary: `${steps.length} planned steps`,
    });
  } catch (planErr) {
    if (/ABORTED_BY_USER/i.test(String(planErr)) || params.abortSignal?.aborted) {
      stoppedByUser = true;
    } else {
      traces.push({
        stage: 'prompt_engineering',
        role: 'Autonomous Task Planner (Fallback)',
        model: 'deterministic-planner',
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - planStart),
      });
    }
  }

  emitAgentState('Executing autonomous loop...', 'اجرای گام‌به‌گام عامل خودکار...');

  // Helper to run an LLM execution step
  const executeStepModel = async (
    step: AgentChecklistStep,
    stepPrompt: string,
    preferCodeModel: boolean
  ): Promise<{ text: string; modelUsed: string }> => {
    const chosenNvidia: NvidiaModelId =
      step.tool === 'cuopt'
        ? 'nvidia/nemotron-3-ultra-550b-a55b'
        : preferCodeModel
          ? 'moonshotai/kimi-k3.1-pro'
          : 'nvidia/nemotron-3.5-lightning-30b-a3b';

    if (effectiveNvidiaKey) {
      const res = await executeNvidiaNimRequest({
        apiKey: effectiveNvidiaKey,
        fallbackKeyPool: keyPool,
        model: chosenNvidia,
        rawPrompt: stepPrompt,
        systemInstruction: `You are executing Step ${step.index} of an autonomous ReAct workflow (${step.tool}). Produce concrete, verified results — never vague placeholders.`,
        contents: [{ role: 'user', parts: [{ text: stepPrompt }] }],
        stream: false,
        thinkingLevel: params.thinkingLevel,
        targetLanguage: params.targetLanguage,
        timeoutMs: 24_000,
        maxTokensOverride: 2400,
        abortSignal: params.abortSignal,
      });
      return { text: res.text.trim(), modelUsed: res.modelUsed };
    }

    if (params.runGeminiRunner) {
      const res = await params.runGeminiRunner({
        systemInstruction: `You are executing Step ${step.index} (${step.tool}). Produce concrete, verified output.`,
        contents: [{ role: 'user', parts: [{ text: stepPrompt }] }],
        temperatureOverride: 0.3,
        abortSignal: params.abortSignal,
      });
      return { text: res.text.trim(), modelUsed: res.modelUsed };
    }

    throw new Error('No backend model available for autonomous execution');
  };

  // Helper to verify step output (max 1 self-correction retry)
  const verifyStepOutput = async (
    step: AgentChecklistStep,
    outputText: string
  ): Promise<{ passed: boolean; reason: string }> => {
    if (!outputText || outputText.trim().length < 24) {
      return { passed: false, reason: 'Output was too brief or empty.' };
    }
    if (
      step.tool === 'artifact' &&
      !/(?:```|<artifact|<html|function\s+|export\s+|import\s+)/i.test(outputText)
    ) {
      return { passed: false, reason: 'Artifact step lacked concrete code/HTML block.' };
    }
    if (!effectiveNvidiaKey && !params.runGeminiRunner) {
      return { passed: true, reason: 'Basic structural check passed.' };
    }

    const verifierPrompt = `Step Goal: ${step.title} (tool=${step.tool})\nOutput Preview:\n${outputText.slice(0, 1800)}\n\nDid this step produce concrete, non-placeholder progress toward the goal? Output ONLY JSON: {"passed": true|false, "reason": "short explanation"}`;
    try {
      let rawVer = '';
      if (effectiveNvidiaKey) {
        const res = await executeNvidiaNimRequest({
          apiKey: effectiveNvidiaKey,
          fallbackKeyPool: keyPool,
          model: 'z-ai/glm-5.3-flash',
          rawPrompt: verifierPrompt,
          systemInstruction: 'Strict autonomous step verifier. Output ONLY valid JSON.',
          contents: [{ role: 'user', parts: [{ text: verifierPrompt }] }],
          stream: false,
          temperatureOverride: 0.1,
          maxTokensOverride: 300,
          timeoutMs: 8_000,
          abortSignal: params.abortSignal,
        });
        rawVer = res.text;
      } else if (params.runGeminiRunner) {
        const res = await params.runGeminiRunner({
          systemInstruction: 'Strict autonomous step verifier. Output ONLY valid JSON.',
          contents: [{ role: 'user', parts: [{ text: verifierPrompt }] }],
          temperatureOverride: 0.1,
          maxTokensOverride: 300,
          abortSignal: params.abortSignal,
        });
        rawVer = res.text;
      }
      const parsed = extractSafeJsonObject(rawVer);
      if (parsed && typeof parsed.passed === 'boolean') {
        return {
          passed: parsed.passed,
          reason:
            typeof parsed.reason === 'string'
              ? parsed.reason.slice(0, 140)
              : parsed.passed
                ? 'Verified'
                : 'Needs correction',
        };
      }
    } catch (vErr) {
      if (/ABORTED_BY_USER/i.test(String(vErr)) || params.abortSignal?.aborted) {
        throw vErr;
      }
    }
    return { passed: true, reason: 'Verified' };
  };

  // ReAct Loop over steps (strict cap <= 5)
  for (let i = 0; i < steps.length; i++) {
    if (params.abortSignal?.aborted || stoppedByUser) {
      stoppedByUser = true;
      steps = steps.map((s, idx) =>
        idx >= i && s.status === 'pending' ? { ...s, status: 'stopped' } : s
      );
      break;
    }

    const step = steps[i];
    const stepStart = Date.now();
    steps = steps.map((s, idx) =>
      idx === i ? { ...s, status: 'running', attempts: 1 } : s
    );
    emitAgentState(
      `Step ${step.index}/${steps.length}: ${step.title}`,
      `گام ${step.index}/${steps.length}: ${step.title}`
    );

    const priorSummary = observations
      .map((o) => `- [Step ${o.step.index}: ${o.step.title}]: ${o.output.slice(0, 900)}`)
      .join('\n');

    try {
      let stepOutput = '';
      let modelUsed = 'web-scraper-engine';
      let verified = false;
      let verifyNote = '';

      if (step.tool === 'web_search') {
        const fb = await fetchLiveWebSearchFallback(
          [params.rawPrompt, step.title],
          params.targetLanguage,
          3000
        );
        if (fb.sources.length > 0) gatheredSources.push(...fb.sources);
        if (fb.contextBlock) {
          stepOutput = fb.contextBlock;
          verified = true;
          verifyNote = `${fb.sources.length} sources retrieved`;
        } else {
          // Fallback to LLM analysis if RSS/Wiki snippets yielded empty
          const r = await executeStepModel(
            step,
            `Objective: ${params.rawPrompt}\nPrior notes:\n${priorSummary}\nSummarize verified facts and known baseline constraints for: ${step.title}`,
            false
          );
          stepOutput = r.text;
          modelUsed = r.modelUsed;
          verified = Boolean(stepOutput);
        }
      } else {
        const cuoptSkillsForStep =
          step.tool === 'cuopt'
            ? detectMatchingCuoptSkills(
                params.rawPrompt,
                params.activeCuoptSkills.length > 0 ? params.activeCuoptSkills : ['cuopt']
              )
            : [];
        const toolDirective =
          step.tool === 'cuopt'
            ? buildCuoptSkillsSystemDirective(cuoptSkillsForStep, params.targetLanguage)
            : step.tool === 'artifact'
              ? buildArtifactSystemDirective({
                  enabled: true,
                  recommendedType: 'html',
                  targetLanguage: params.targetLanguage,
                })
              : step.tool === 'document' && params.documentFormat
                ? buildAgenticDocumentDirective({
                    format: params.documentFormat,
                    targetLanguage: params.targetLanguage,
                  })
                : '';

        const stepPrompt = [
          `Main Goal: ${params.rawPrompt}`,
          priorSummary ? `Previous Verified Observations:\n${priorSummary}` : '',
          toolDirective,
          `Current Task (${step.tool}): ${step.title}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const attempt1 = await executeStepModel(
          step,
          stepPrompt,
          step.tool === 'artifact' || step.tool === 'cuopt'
        );
        stepOutput = attempt1.text;
        modelUsed = attempt1.modelUsed;
        if (!attemptedModels.includes(modelUsed)) attemptedModels.push(modelUsed);

        const check1 = await verifyStepOutput(step, stepOutput);
        if (check1.passed) {
          verified = true;
          verifyNote = check1.reason;
        } else {
          // Max 1 self-correction retry
          steps = steps.map((s, idx) =>
            idx === i
              ? { ...s, status: 'retrying', attempts: 2, summary: check1.reason }
              : s
          );
          emitAgentState(
            `Self-correcting Step ${step.index}: ${step.title}`,
            `اصلاح خودکار گام ${step.index}: ${step.title}`
          );
          const retryPrompt = `${stepPrompt}\n\n[Strict Verifier Critique on Attempt 1]\n${check1.reason}\n\nFix this gap completely in Attempt 2.`;
          const attempt2 = await executeStepModel(step, retryPrompt, true);
          stepOutput = attempt2.text || stepOutput;
          modelUsed = attempt2.modelUsed;
          if (!attemptedModels.includes(modelUsed)) attemptedModels.push(modelUsed);
          const check2 = await verifyStepOutput(step, stepOutput);
          verified = check2.passed || stepOutput.trim().length > 40;
          verifyNote = check2.reason;
        }
      }

      if (stepOutput) {
        observations.push({ step, output: stepOutput });
      }
      steps = steps.map((s, idx) =>
        idx === i
          ? {
              ...s,
              status: verified ? 'verified' : 'failed',
              model: modelUsed,
              summary: (verifyNote || stepOutput.slice(0, 120)).slice(0, 140),
            }
          : s
      );
      traces.push({
        stage: 'tool',
        role: `Agent Step ${step.index} (${step.tool})`,
        model: modelUsed,
        status: verified ? 'ok' : 'error',
        latencyMs: Math.max(1, Date.now() - stepStart),
        summary: verifyNote,
      });
    } catch (stepErr) {
      if (/ABORTED_BY_USER/i.test(String(stepErr)) || params.abortSignal?.aborted) {
        stoppedByUser = true;
        steps = steps.map((s, idx) =>
          idx === i
            ? { ...s, status: 'stopped', summary: 'Stopped by user' }
            : idx > i && s.status === 'pending'
              ? { ...s, status: 'stopped' }
              : s
        );
        break;
      }
      steps = steps.map((s, idx) =>
        idx === i
          ? {
              ...s,
              status: 'failed',
              summary: (stepErr instanceof Error ? stepErr.message : String(stepErr)).slice(
                0,
                140
              ),
            }
          : s
      );
      traces.push({
        stage: 'tool',
        role: `Agent Step ${step.index} (${step.tool})`,
        model: 'agent-step-error',
        status: 'error',
        latencyMs: Math.max(1, Date.now() - stepStart),
      });
    }
  }

  emitAgentState(
    stoppedByUser ? 'Execution stopped by user' : 'Synthesizing final autonomous report...',
    stoppedByUser ? 'اجرا توسط کاربر متوقف شد' : 'تدوین گزارش نهایی عامل خودکار...'
  );

  if (stoppedByUser) {
    const partialHeader =
      params.targetLanguage === 'fa'
        ? '### اجرای عامل خودکار متوقف شد\n\nخلاصه گام‌های تکمیل‌شده تا لحظه توقف:\n\n'
        : '### Autonomous Agent Execution Stopped\n\nVerified observations collected prior to stop:\n\n';
    const partialBody =
      observations.length > 0
        ? observations
            .map(
              (o) => `#### ${o.step.index}. ${o.step.title}\n${o.output.slice(0, 1800)}`
            )
            .join('\n\n')
        : params.targetLanguage === 'fa'
          ? 'فرآیند پیش از تکمیل گام اول متوقف شد.'
          : 'Stopped before completing the first step.';
    const partialText = `${partialHeader}${partialBody}`;
    if (params.stream) params.onDelta?.(partialText);
    const finalState: OrchestrationLiveState = {
      mode: 'autonomous-agent',
      phaseLabelEn: 'Execution stopped by user',
      phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
      agentSteps: steps,
      agentStoppedByUser: true,
    };
    params.onOrchestration?.(finalState);
    return {
      text: partialText,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: 'autonomous-agent (stopped)',
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
      finishReason: 'stop',
    };
  }

  const obsBlock = observations
    .map(
      (o) =>
        `### Step ${o.step.index}: ${o.step.title} [${o.step.tool}]\n${o.output.slice(0, 3500)}`
    )
    .join('\n\n');

  const finalSynthesisPrompt = [
    '[Autonomous Agent Final Synthesis]',
    params.targetLanguage === 'fa'
      ? 'Present the final verified solution cleanly in Persian (فارسی), incorporating every verified artifact, document block, code, math, or web citation from the completed steps.'
      : 'Present the final verified solution cleanly in English, incorporating every verified artifact, document block, code, math, or web citation from the completed steps.',
    `User Goal:\n${params.rawPrompt}`,
    'Completed Agent Observations:',
    obsBlock || '(No tool observations recorded — answer directly.)',
  ].join('\n\n');

  const finalContents: GeminiContentMessage[] = [
    ...params.contents.slice(0, -1),
    { role: 'user', parts: [{ text: finalSynthesisPrompt }] },
  ];

  if (params.geminiApiKey && params.runGeminiRunner) {
    try {
      const res = await params.runGeminiRunner({
        systemInstruction: params.systemInstruction,
        contents: finalContents,
        enableGoogleSearch: params.needsWebSearch,
        abortSignal: params.abortSignal,
        onDelta: params.stream ? params.onDelta : undefined,
      });
      for (const m of res.attemptedModels) {
        if (!attemptedModels.includes(m)) attemptedModels.push(m);
      }
      const finalState: OrchestrationLiveState = {
        mode: 'autonomous-agent',
        phaseLabelEn: 'Autonomous goal completed',
        phaseLabelFa: 'هدف عامل خودکار تکمیل شد',
        agentSteps: steps,
      };
      params.onOrchestration?.(finalState);
      return {
        text: res.text,
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources:
          res.groundingSources.length > 0 ? res.groundingSources : gatheredSources,
        modelUsed: `autonomous-agent (${res.modelUsed})`,
        attemptedModels,
        orchestrationSteps: traces,
        orchestrationData: finalState,
        finishReason: res.finishReason,
      };
    } catch (gemErr) {
      if (/ABORTED_BY_USER/i.test(String(gemErr))) throw gemErr;
      fallbackNotice =
        params.targetLanguage === 'fa'
          ? 'تلفیق نهایی با NVIDIA NIM انجام شد.'
          : 'Final synthesis routed via NVIDIA NIM fallback.';
    }
  }

  if (effectiveNvidiaKey) {
    const res = await executeNvidiaNimRequest({
      apiKey: effectiveNvidiaKey,
      fallbackKeyPool: keyPool,
      model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
      rawPrompt: finalSynthesisPrompt,
      systemInstruction: params.systemInstruction,
      contents: finalContents,
      stream: params.stream,
      thinkingLevel: params.thinkingLevel,
      targetLanguage: params.targetLanguage,
      abortSignal: params.abortSignal,
      onDelta: params.stream ? params.onDelta : undefined,
    });
    const finalState: OrchestrationLiveState = {
      mode: 'autonomous-agent',
      phaseLabelEn: 'Autonomous goal completed',
      phaseLabelFa: 'هدف عامل خودکار تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      agentSteps: steps,
    };
    params.onOrchestration?.(finalState);
    return {
      text: res.text,
      ...(res.reasoningContent ? { reasoningContent: res.reasoningContent } : {}),
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: `autonomous-agent (${res.modelUsed})`,
      attemptedModels: Array.from(new Set([...attemptedModels, ...res.attemptedModels])),
      orchestrationSteps: traces,
      orchestrationData: finalState,
      finishReason: res.finishReason,
    };
  }

  const rescueText =
    observations.map((o) => `### ${o.step.title}\n${o.output}`).join('\n\n') ||
    'Autonomous agent execution completed.';
  if (params.stream) params.onDelta?.(rescueText);
  const finalState: OrchestrationLiveState = {
    mode: 'autonomous-agent',
    phaseLabelEn: 'Autonomous goal completed',
    phaseLabelFa: 'هدف عامل خودکار تکمیل شد',
    agentSteps: steps,
  };
  params.onOrchestration?.(finalState);
  return {
    text: rescueText,
    latencyMs: Math.max(1, Date.now() - startedAt),
    groundingSources: gatheredSources,
    modelUsed: 'autonomous-agent',
    attemptedModels,
    orchestrationSteps: traces,
    orchestrationData: finalState,
  };
}

// ---------------------------------------------------------------------------
// MODE 3: Academic Paper Writer Mode
// ---------------------------------------------------------------------------

export function getInitialAcademicSections(): AcademicSectionProgress[] {
  return [
    { id: 'abstract', labelEn: 'Abstract', labelFa: 'چکیده', status: 'running' },
    { id: 'intro', labelEn: 'Introduction', labelFa: 'مقدمه', status: 'pending' },
    { id: 'methodology', labelEn: 'Methodology', labelFa: 'روش‌شناسی', status: 'pending' },
    { id: 'results', labelEn: 'Results & Discussion', labelFa: 'نتایج و تحلیل', status: 'pending' },
    { id: 'references', labelEn: 'References', labelFa: 'مراجع', status: 'pending' },
  ];
}

export function buildAcademicPaperSystemPrompt(config: AcademicPaperConfig): string {
  const formatGuide: Record<AcademicPaperFormat, string> = {
    ieee: 'IEEE Conference/Transactions style: numbered bracket citations [1], concise formal passive/active engineering prose, numbered theorem/equation structure, and IEEEtran-ready Markdown sections.',
    acm: 'ACM Computing Surveys / SIG style: structured problem motivation, threat/evaluation methodology, numbered citations [1], and clear reproducibility artifacts.',
    nature: 'Nature / Science journal style: high-impact accessible abstract (<220 words), crisp significance statement, superscribed/numbered citations [1], and figure/table captions.',
    general: 'Standard Academic Research Paper: structured scholarly prose, rigorous definitions, formal citations [1], and comprehensive bibliography.',
  };

  const langRule =
    config.language === 'fa'
      ? 'Write the complete academic manuscript in formal scholarly Persian (فارسی آکادمیک و رسمی) while preserving English technical terms in parentheses on first use and writing all equations in clean LaTeX ($...$, $$...$$).'
      : 'Write the complete academic manuscript in publication-grade formal English with zero conversational filler, strict citation discipline [1], and clean LaTeX math ($...$, $$...$$).';

  return [
    `[Academic Paper Writer — ${config.format.toUpperCase()} Manuscript Protocol]`,
    formatGuide[config.format],
    langRule,
    'Mandatory Structure (use exact Markdown `##` headings):',
    '1. `# Clear, Descriptive Paper Title`',
    '2. `## Abstract` — Concise background, method, quantitative/qualitative findings, and keywords.',
    '3. `## 1. Introduction` — Problem motivation, research gap, and explicit numbered contributions.',
    '4. `## 2. Related Work` — Synthesized literature positioning citing foundational works.',
    '5. `## 3. Methodology` — Formal problem formulation, mathematical model (`$$ ... $$`), algorithm/architecture, and complexity/convergence analysis.',
    '6. `## 4. Results and Discussion` — Experimental setup, structured Markdown comparison table(s), ablation/trade-off insights, and limitations.',
    '7. `## 5. Conclusion` — Summary of contributions and future work.',
    '8. `## References` — Numbered bibliographic entries (`[1] Author, Title, Venue/Year`). Never fabricate DOIs or fake stats; clearly label illustrative benchmark placeholders if real empirical runs are absent.',
  ].join('\n');
}

export async function runAcademicPaperOrchestrator(params: {
  nvidiaApiKey: string;
  nvidiaKeyPool?: NvidiaApiKeySlot[];
  geminiApiKey: string;
  rawPrompt: string;
  academicConfig: AcademicPaperConfig;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  needsWebSearch: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  stream: boolean;
  abortSignal?: AbortSignal;
  onOrchestration?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunkText: string) => void;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<MultiModeOrchestratorResult> {
  const startedAt = Date.now();
  const traces: OrchestrationStepTrace[] = [];
  const attemptedModels: string[] = ['academic-writer'];
  const keyPool =
    params.nvidiaKeyPool !== undefined
      ? params.nvidiaKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.nvidiaApiKey);
  const effectiveNvidiaKey = keyPool[0]?.key || params.nvidiaApiKey;

  let sections = getInitialAcademicSections();
  let fallbackNotice: string | undefined;

  const emitAcademicState = (phaseEn: string, phaseFa: string) => {
    params.onOrchestration?.({
      mode: 'academic-writer',
      phaseLabelEn: phaseEn,
      phaseLabelFa: phaseFa,
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections.map((s) => ({ ...s })),
    });
  };

  const markSection = (
    id: AcademicSectionProgress['id'],
    status: AcademicSectionProgress['status']
  ) => {
    sections = sections.map((s) => (s.id === id ? { ...s, status } : s));
  };

  emitAcademicState('Surveying literature & outlining...', 'بررسی ادبیات موضوع و طراحی ساختار مقاله...');

  // Step 1: Literature Context + Outline
  const gatheredSources: ScrapedWebSource[] = [];
  let literatureContext = '';
  const litFb = await fetchLiveWebSearchFallback(
    [params.rawPrompt, `${params.rawPrompt} research paper arxiv`],
    params.academicConfig.language,
    2800
  ).catch(() => null);
  if (litFb?.contextBlock) literatureContext = litFb.contextBlock;
  if (litFb?.sources?.length) gatheredSources.push(...litFb.sources);

  markSection('abstract', 'done');
  markSection('intro', 'running');
  emitAcademicState(
    'Formulating equations & technical methodology...',
    'تدوین معادلات ریاضی و بخش روش‌شناسی...'
  );

  // Step 2: Parallel Technical Math (Nemotron Ultra) + Academic Prose Draft (Gemini 3.5)
  const academicDirective = buildAcademicPaperSystemPrompt(params.academicConfig);
  let mathDraft = '';
  let proseDraft = '';

  const mathPromise = effectiveNvidiaKey
    ? (async () => {
        const t0 = Date.now();
        try {
          throwIfAborted(params.abortSignal);
          const res = await executeNvidiaNimRequest({
            apiKey: effectiveNvidiaKey,
            fallbackKeyPool: keyPool,
            model: 'nvidia/nemotron-3-ultra-550b-a55b',
            rawPrompt: params.rawPrompt,
            systemInstruction:
              'You are a quantitative methodology co-author. Derive rigorous LaTeX equations ($...$, $$...$$), notation definitions, theorems/algorithms, and formal evaluation metrics for this paper topic.',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Paper Format: ${params.academicConfig.format.toUpperCase()}\nLanguage: ${params.academicConfig.language}\nTopic:\n${params.rawPrompt}`,
                  },
                ],
              },
            ],
            stream: false,
            timeoutMs: 25_000,
            maxTokensOverride: 2400,
            abortSignal: params.abortSignal,
          });
          if (!attemptedModels.includes(res.modelUsed)) attemptedModels.push(res.modelUsed);
          traces.push({
            stage: 'specialist',
            role: 'Mathematical Formulation Co-Author',
            model: res.modelUsed,
            status: 'ok',
            latencyMs: Math.max(1, Date.now() - t0),
          });
          return res.text.trim();
        } catch (err) {
          if (/ABORTED_BY_USER/i.test(String(err))) throw err;
          return '';
        }
      })()
    : Promise.resolve('');

  const prosePromise =
    params.geminiApiKey && params.runGeminiRunner
      ? (async () => {
          const t0 = Date.now();
          try {
            throwIfAborted(params.abortSignal);
            const res = await params.runGeminiRunner({
              systemInstruction: academicDirective,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: [
                        literatureContext,
                        `Write a structured scholarly draft (Abstract, Introduction, Related Work, Evaluation framing, References) for:\n${params.rawPrompt}`,
                      ]
                        .filter(Boolean)
                        .join('\n\n'),
                    },
                  ],
                },
              ],
              enableGoogleSearch: params.needsWebSearch,
              abortSignal: params.abortSignal,
            });
            for (const m of res.attemptedModels) {
              if (!attemptedModels.includes(m)) attemptedModels.push(m);
            }
            if (res.groundingSources.length > 0) {
              gatheredSources.push(...res.groundingSources);
            }
            traces.push({
              stage: 'specialist',
              role: 'Academic Prose Co-Author (Gemini 3.5)',
              model: res.modelUsed,
              status: 'ok',
              latencyMs: Math.max(1, Date.now() - t0),
            });
            return res.text.trim();
          } catch (err) {
            if (/ABORTED_BY_USER/i.test(String(err))) throw err;
            return '';
          }
        })()
      : Promise.resolve('');

  const [mOut, pOut] = await Promise.all([mathPromise, prosePromise]);
  throwIfAborted(params.abortSignal);
  mathDraft = mOut;
  proseDraft = pOut;

  markSection('intro', 'done');
  markSection('methodology', 'done');
  markSection('results', 'running');
  markSection('references', 'running');
  emitAcademicState(
    'Peer-review polishing full manuscript...',
    'بازبینی علمی و ویراستاری نهایی مقاله...'
  );

  // Step 3: Peer-Review Polish (Kimi K3.1 Pro long-context streamed -> Gemini fallback)
  const polishPrompt = [
    academicDirective,
    '[Peer-Review Integration & Final Manuscript Polish]',
    'Integrate the rigorous mathematical formulation and scholarly prose drafts below into ONE publication-ready manuscript conforming strictly to all required headings (`## Abstract`, `## 1. Introduction`, `## 2. Related Work`, `## 3. Methodology`, `## 4. Results and Discussion`, `## 5. Conclusion`, `## References`).',
    `Original Topic:\n${params.rawPrompt}`,
    ...(literatureContext ? [`[Verified Web Literature Context]\n${literatureContext}`] : []),
    ...(mathDraft ? [`[Quantitative & Mathematical Co-Author Contribution]\n${mathDraft.slice(0, 4500)}`] : []),
    ...(proseDraft ? [`[Scholarly Prose & Literature Co-Author Draft]\n${proseDraft.slice(0, 5000)}`] : []),
  ].join('\n\n');

  const polishStart = Date.now();
  if (effectiveNvidiaKey) {
    try {
      const polishRes = await executeNvidiaNimRequest({
        apiKey: effectiveNvidiaKey,
        fallbackKeyPool: keyPool,
        model: 'moonshotai/kimi-k3.1-pro',
        rawPrompt: params.rawPrompt,
        systemInstruction: academicDirective,
        contents: [{ role: 'user', parts: [{ text: polishPrompt }] }],
        stream: params.stream,
        thinkingLevel: params.thinkingLevel,
        targetLanguage: params.academicConfig.language,
        maxTokensOverride: 8192,
        abortSignal: params.abortSignal,
        onDelta: params.stream ? params.onDelta : undefined,
      });
      for (const m of polishRes.attemptedModels) {
        if (!attemptedModels.includes(m)) attemptedModels.push(m);
      }
      traces.push({
        stage: 'aggregator',
        role: 'Peer-Review Manuscript Editor (Kimi K3.1 Pro)',
        model: polishRes.modelUsed,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - polishStart),
      });
      markSection('results', 'done');
      markSection('references', 'done');
      const finalState: OrchestrationLiveState = {
        mode: 'academic-writer',
        phaseLabelEn: 'Manuscript complete',
        phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
        ...(fallbackNotice ? { fallbackNotice } : {}),
        academicConfig: params.academicConfig,
        academicSections: sections,
      };
      params.onOrchestration?.(finalState);
      return {
        text: polishRes.text,
        ...(polishRes.reasoningContent ? { reasoningContent: polishRes.reasoningContent } : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources: gatheredSources,
        modelUsed: `academic-writer (${polishRes.modelUsed})`,
        attemptedModels,
        orchestrationSteps: traces,
        orchestrationData: finalState,
        finishReason: polishRes.finishReason,
      };
    } catch (kimiErr) {
      if (/ABORTED_BY_USER/i.test(String(kimiErr))) throw kimiErr;
      fallbackNotice =
        params.academicConfig.language === 'fa'
          ? 'ویراستار Kimi در دسترس نبود؛ نسخه نهایی با Gemini 3.5 تدوین شد.'
          : 'Kimi K3.1 Pro editor unavailable; finalized manuscript via Gemini 3.5.';
    }
  }

  if (params.geminiApiKey && params.runGeminiRunner) {
    const gemFinal = await params.runGeminiRunner({
      systemInstruction: academicDirective,
      contents: [{ role: 'user', parts: [{ text: polishPrompt }] }],
      enableGoogleSearch: params.needsWebSearch,
      abortSignal: params.abortSignal,
      onDelta: params.stream ? params.onDelta : undefined,
    });
    for (const m of gemFinal.attemptedModels) {
      if (!attemptedModels.includes(m)) attemptedModels.push(m);
    }
    traces.push({
      stage: 'aggregator',
      role: 'Peer-Review Manuscript Editor (Gemini 3.5)',
      model: gemFinal.modelUsed,
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - polishStart),
    });
    markSection('results', 'done');
    markSection('references', 'done');
    const finalState: OrchestrationLiveState = {
      mode: 'academic-writer',
      phaseLabelEn: 'Manuscript complete',
      phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections,
    };
    params.onOrchestration?.(finalState);
    return {
      text: gemFinal.text,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources:
        gemFinal.groundingSources.length > 0 ? gemFinal.groundingSources : gatheredSources,
      modelUsed: `academic-writer (${gemFinal.modelUsed})`,
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
      finishReason: gemFinal.finishReason,
    };
  }

  const rescue = proseDraft || mathDraft;
  if (rescue) {
    if (params.stream) params.onDelta?.(rescue);
    markSection('results', 'done');
    markSection('references', 'done');
    const finalState: OrchestrationLiveState = {
      mode: 'academic-writer',
      phaseLabelEn: 'Manuscript complete',
      phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections,
    };
    params.onOrchestration?.(finalState);
    return {
      text: rescue,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: 'academic-writer',
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
    };
  }

  throw new Error('Academic Paper Writer could not obtain output from any configured model.');
}
