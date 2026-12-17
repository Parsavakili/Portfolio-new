import type { NvidiaModelId } from '../modelConfig';
import type { NvidiaCuoptSkillId } from '../nvidiaCuoptSkills';
import {
  executeNvidiaNimRequest,
  type NvidiaApiKeySlot,
} from '../nvidiaNemotron';
import {
  extractSafeJsonObject,
  type OrchestrationStepTrace,
  type SymphonyDebateEntry,
  type SymphonyTimelineStage,
} from '../promptEngine';
import type { ScrapedWebSource } from '../webScraper';
import { fetchLiveWebSearchFallback } from '../webScraperEngine';
import {
  throwIfOrchestratorAborted,
  type SymphonyConductorPlan,
  type SymphonySpecialistAssignment,
} from './types';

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

export async function runSymphonyConductorStage(params: {
  effectiveNvidiaKey: string;
  keyPool: NvidiaApiKeySlot[];
  rawPrompt: string;
  compiledPrompt?: string;
  hasImages: boolean;
  needsWebSearch?: boolean;
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills?: NvidiaCuoptSkillId[];
  abortSignal?: AbortSignal;
  attemptedModels: string[];
  traces: OrchestrationStepTrace[];
  setStageStatus: (
    id: SymphonyTimelineStage['id'],
    status: SymphonyTimelineStage['status'],
    detail?: string
  ) => void;
}): Promise<{
  plan: SymphonyConductorPlan;
  fallbackNotice?: string;
  webSearchContext: string;
  gatheredSources: ScrapedWebSource[];
}> {
  const basePlan = buildDeterministicSymphonyPlan({
    rawPrompt: params.rawPrompt,
    compiledPrompt: params.compiledPrompt,
    hasImages: params.hasImages,
    needsWebSearch: params.needsWebSearch,
    activeCuoptSkills: params.activeCuoptSkills,
  });
  let plan = basePlan;
  let fallbackNotice: string | undefined;

  const conductorStart = Date.now();
  if (params.effectiveNvidiaKey) {
    try {
      throwIfOrchestratorAborted(params.abortSignal);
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
        apiKey: params.effectiveNvidiaKey,
        fallbackKeyPool: params.keyPool,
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
      if (!params.attemptedModels.includes('z-ai/glm-5.3-flash')) {
        params.attemptedModels.push('z-ai/glm-5.3-flash');
      }
      params.traces.push({
        stage: 'prompt_engineering',
        role: 'Symphony Conductor',
        model: 'z-ai/glm-5.3-flash',
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - conductorStart),
        summary: `${plan.specialists.length} specialists assigned`,
      });
      params.setStageStatus('conductor', 'done', `${plan.specialists.length} specialists`);
    } catch (condErr) {
      if (/ABORTED_BY_USER/i.test(String(condErr))) throw condErr;
      params.setStageStatus('conductor', 'fallback', 'Deterministic router');
      params.traces.push({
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
    params.setStageStatus('conductor', 'fallback', 'Gemini fallback planner');
  }

  // Optional quick live web search tool enrichment if Conductor requested web_search
  let webSearchContext = '';
  const gatheredSources: ScrapedWebSource[] = [];
  if (plan.requiredTools.includes('web_search')) {
    throwIfOrchestratorAborted(params.abortSignal);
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

  return {
    plan,
    fallbackNotice,
    webSearchContext,
    gatheredSources,
  };
}
