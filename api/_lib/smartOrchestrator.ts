import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from './aiPromptOptimizer';
import type { NvidiaModelId } from './modelConfig';
import {
  buildNvidiaStructuredDataPayload,
  executeNvidiaNimRequest,
  nvidiaModelSupportsVision,
  resolveNvidiaApiKeyPool,
  type NvidiaApiKeySlot,
} from './nvidiaNemotron';
import type { NvidiaCuoptSkillId } from './nvidiaCuoptSkills';
import {
  extractSafeJsonObject,
  type AgenticDocumentFormat,
  type OrchestrationStepTrace,
} from './promptEngine';
import type { ScrapedWebSource } from './webScraper';
import {
  buildFinalLanguageReminder,
  buildLanguageDirective,
} from './ai/responseLanguage';

export type SmartTaskCategory =
  | 'vision'
  | 'decision'
  | 'tabular'
  | 'relational'
  | 'optimization'
  | 'document'
  | 'coding_engineering'
  | 'deep_reasoning'
  | 'general';

export interface SmartSpecialistTask {
  id: string;
  role: string;
  model: NvidiaModelId;
  subPrompt: string;
  timeoutMs: number;
}

export interface SmartOrchestrationPlan {
  category: SmartTaskCategory;
  engineeredPrompt: string;
  specialists: SmartSpecialistTask[];
  aggregatorHint: string;
}

const DECISION_INTENT_REGEX =
  /(?:safe_to_run|should i run|is it safe|risk assessment|approval|destructive|overwrite|delete_rows|policy check|تأیید انسانی|امن است|ریسک اجرا|حذف بدون بکاپ|مجاز به اجرا|تصمیم‌گیری ریسک)/i;

const TABULAR_INTENT_REGEX =
  /(?:kumo-tabular|kumo-relational|instance_table|related_tables|anchor_time_column|tabular prediction|binary_classification|پیش‌بینی جدولی|داده جدولی|جداول رابطه‌ای)/i;

const CODING_ENGINEERING_REGEX =
  /(?:\b(?:esp32|stm32|pcb|altium|can bus|bms|mosfet|pid|kalman|firmware|arduino|c\+\+|python|typescript|javascript|react|sql|docker|linux|algorithm|code|debug|refactor|architecture|circuit|verilog|fpga|bluetooth|wifi|uart|spi|i2c)\b|برنامه‌نویسی|کد بنویس|الگوریتم|میکروکنترلر|مدار|برد|الکترونیک|مهندسی|فیرمور|پایتون|جاوااسکریپت|سی‌پلاس‌پلاس)/i;

const DEEP_REASONING_REGEX =
  /(?:\b(?:prove|proof|theorem|derive|derivation|integral|differential|quantum|physics|relativity|thermodynamics|compare|tradeoff|strategy|analyze deeply|step by step)\b|اثبات|قضیه|استخراج فرمول|تحلیل عمیق|مقایسه جامع|فیزیک|ریاضی|معادله دیفرانسیل|کوانتوم)/i;

/**
 * Deterministic + signal-based Smart Task Classifier & Specialist Router.
 * Selects 2-3 specialized NVIDIA NIM APIs tailored to the exact domain of the user's input.
 */
export function planSmartOrchestration(params: {
  rawPrompt: string;
  compiledPrompt?: string;
  hasImages: boolean;
  intent?: string;
  complexity?: 'low' | 'medium' | 'high';
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills?: NvidiaCuoptSkillId[];
  documentFormat?: AgenticDocumentFormat | null;
}): SmartOrchestrationPlan {
  const raw = (params.rawPrompt || '').trim();
  const engineered =
    params.compiledPrompt && params.compiledPrompt.trim().length > 0
      ? params.compiledPrompt.trim()
      : raw;
  const combined = `${raw}\n${engineered}`;

  // 1. Structured Data (Kumo Relational / Kumo Tabular)
  const kumoRelPayload = buildNvidiaStructuredDataPayload({
    model: 'kumo-relational',
    rawPrompt: raw,
  });
  const kumoTabPayload = buildNvidiaStructuredDataPayload({
    model: 'kumo-tabular',
    rawPrompt: raw,
  });
  if (
    kumoRelPayload ||
    /kumo-relational|related_tables|anchor_time_column|جداول رابطه‌ای/i.test(combined)
  ) {
    return {
      category: 'relational',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'kumo-relational-predictor',
          role: 'Relational ML Prediction Engine',
          model: 'kumo-relational',
          subPrompt: raw,
          timeoutMs: 20_000,
        },
        {
          id: 'relational-analyst',
          role: 'Data & Feature Interpretation Specialist',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Analyze this relational prediction task, explain the schema/entity relationships, and outline how to interpret the predicted probabilities:\n\n${engineered}`,
          timeoutMs: 20_000,
        },
      ],
      aggregatorHint:
        'Combine the exact Kumo Relational numeric prediction/probabilities with a clear, practical explanation.',
    };
  }

  if (kumoTabPayload || TABULAR_INTENT_REGEX.test(combined)) {
    return {
      category: 'tabular',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'kumo-tabular-predictor',
          role: 'Tabular ML Prediction Engine',
          model: 'kumo-tabular',
          subPrompt: raw,
          timeoutMs: 20_000,
        },
        {
          id: 'tabular-analyst',
          role: 'Tabular ML Analyst',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Inspect the tabular features and context rows below and explain key feature patterns and prediction confidence:\n\n${engineered}`,
          timeoutMs: 20_000,
        },
      ],
      aggregatorHint:
        'Present the Kumo Tabular prediction results and probabilities clearly along with concise feature reasoning.',
    };
  }

  // 2. Multimodal / Vision
  if (params.hasImages) {
    return {
      category: 'vision',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'vision-deep',
          role: 'Primary Deep Vision & Thinking Specialist (120B VL)',
          model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
          subPrompt: `Carefully inspect every visual detail, text, component, color, and layout in the attached image(s), then answer:\n\n${engineered}`,
          timeoutMs: 24_000,
        },
        {
          id: 'vision-kimi',
          role: 'Multimodal Cross-Verification Specialist (Kimi K3.1 Pro)',
          model: 'moonshotai/kimi-k3.1-pro',
          subPrompt: `Cross-verify the visual evidence in the image(s) and highlight any subtle details, labels, or caveats:\n\n${engineered}`,
          timeoutMs: 24_000,
        },
        {
          id: 'vision-minimax',
          role: 'Fast Multimodal Summary Specialist (MiniMax M3.1)',
          model: 'minimaxai/minimax-m3.1-flash',
          subPrompt: `Provide a fast, structured visual breakdown answering:\n\n${engineered}`,
          timeoutMs: 18_000,
        },
      ],
      aggregatorHint:
        'Reconcile all visual observations from the multimodal specialists, keep consensus facts, and resolve any discrepancy carefully.',
    };
  }

  // 3. Action Safety / Policy Decision
  if (DECISION_INTENT_REGEX.test(combined)) {
    return {
      category: 'decision',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'pplx-decider',
          role: 'Policy & Safety Decision Engine (Perplexity Decider)',
          model: 'perplexity-ai/pplx-decider-v1.3',
          subPrompt: raw,
          timeoutMs: 18_000,
        },
        {
          id: 'nemotron-systemone',
          role: 'SystemOne Risk Classifier (Nemotron Decision 8B)',
          model: 'nvidia/nemotron-3.5-decision-8b',
          subPrompt: raw,
          timeoutMs: 18_000,
        },
        {
          id: 'decision-advisor',
          role: 'Safeguard & Mitigation Strategist',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Evaluate operational risks, reversible alternatives, and concrete safeguards for this scenario:\n\n${engineered}`,
          timeoutMs: 20_000,
        },
      ],
      aggregatorHint:
        'Synthesize the two decision API verdicts with concrete risk mitigation steps and a clear Go / No-Go recommendation.',
    };
  }

  // 3.5 NVIDIA cuOpt GPU Mathematical Optimization / Portfolio / Multi-Objective Routing
  if (params.activeCuoptSkills && params.activeCuoptSkills.length > 0) {
    const skillsList = params.activeCuoptSkills.join(', ');
    return {
      category: 'optimization',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'cuopt-mathematician',
          role: `NVIDIA cuOpt Formulation & Algorithm Specialist (${skillsList})`,
          model: 'nvidia/nemotron-3-ultra-550b-a55b',
          subPrompt: `Using NVIDIA cuOpt skills (${skillsList}), design the exact mathematical optimization formulation (decision variables, objective(s), constraints, cuts/heuristics or Pareto/CVaR model) for:\n\n${engineered}`,
          timeoutMs: 26_000,
        },
        {
          id: 'cuopt-coder',
          role: 'GPU Python / cuOpt Implementation Specialist (Kimi K3.1 Pro)',
          model: 'moonshotai/kimi-k3.1-pro',
          subPrompt: `Write clean, runnable Python code using NVIDIA cuOpt (cuopt_linear_programming / cuopt.routing / pandas / numpy) with solver settings, gap/time limits, and result extraction for:\n\n${engineered}`,
          timeoutMs: 24_000,
        },
        {
          id: 'cuopt-verifier',
          role: 'Feasibility, Scaling & Numerical Stability Auditor (Nemotron Lightning 30B)',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Audit edge cases, infeasibility diagnostics, big-M / matrix scaling, GPU memory/runtime tuning, and trade-offs for:\n\n${engineered}`,
          timeoutMs: 18_000,
        },
      ],
      aggregatorHint:
        'Unify the exact mathematical formulation, verified NVIDIA cuOpt Python implementation, and numerical tuning guidance into one cohesive, production-ready optimization solution.',
    };
  }

  // 3.6 Agentic Document Generation (PDF / Word / PowerPoint)
  if (params.documentFormat) {
    const fmtUpper = params.documentFormat.toUpperCase();
    return {
      category: 'document',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'doc-architect',
          role: `Executive ${fmtUpper} Content Architect (Nemotron Ultra 550B)`,
          model: 'nvidia/nemotron-3-ultra-550b-a55b',
          subPrompt: `Draft rich, accurate, domain-deep sections, data points, and insights for a publication-grade ${fmtUpper} deliverable on:\n\n${engineered}`,
          timeoutMs: 26_000,
        },
        {
          id: 'doc-structurer',
          role: `${fmtUpper} Structure, Tables & Executive Summary Specialist (Nemotron Lightning 30B)`,
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Design a crisp outline, structured comparison tables, KPIs, and actionable takeaways tailored for a ${fmtUpper} deliverable on:\n\n${engineered}`,
          timeoutMs: 20_000,
        },
        {
          id: 'doc-editor',
          role: 'Clarity & Conciseness Editor (GLM 5.3 Flash)',
          model: 'z-ai/glm-5.3-flash',
          subPrompt: `Verify clarity, tighten key bullet points, and suggest crisp section/slide headlines for:\n\n${engineered}`,
          timeoutMs: 15_000,
        },
      ],
      aggregatorHint: `Synthesize all specialist content into a single polished ${fmtUpper} deliverable strictly wrapped in the required <document type="${params.documentFormat}" title="..." filename="...">...</document> block.`,
    };
  }

  // 4. Coding, Hardware & Deep Engineering
  if (
    params.intent === 'coding' ||
    params.intent === 'technical' ||
    CODING_ENGINEERING_REGEX.test(combined)
  ) {
    return {
      category: 'coding_engineering',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'ultra-architect',
          role: 'Principal Architecture & Deep Reasoning (Nemotron Ultra 550B)',
          model: 'nvidia/nemotron-3-ultra-550b-a55b',
          subPrompt: `Provide deep technical architecture, first-principles engineering design, and accurate specifications for:\n\n${engineered}`,
          timeoutMs: 26_000,
        },
        {
          id: 'kimi-implementer',
          role: 'Implementation & Edge-Case Specialist (Kimi K3.1 Pro)',
          model: 'moonshotai/kimi-k3.1-pro',
          subPrompt: `Provide clean, production-grade code/implementation details, edge-case checks, and practical pitfalls for:\n\n${engineered}`,
          timeoutMs: 24_000,
        },
        {
          id: 'lightning-verifier',
          role: 'Fast Verification & Practicality Check (Nemotron Lightning 30B)',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Verify key formulas, pinouts/APIs, and highlight concise actionable steps for:\n\n${engineered}`,
          timeoutMs: 18_000,
        },
      ],
      aggregatorHint:
        'Merge the architectural depth, verified code blocks, and practical checks into one cohesive, error-free engineering answer.',
    };
  }

  // 5. Deep Scientific / Mathematical / Analytical Reasoning
  if (
    params.complexity === 'high' ||
    params.intent === 'comparison' ||
    DEEP_REASONING_REGEX.test(combined)
  ) {
    return {
      category: 'deep_reasoning',
      engineeredPrompt: engineered,
      specialists: [
        {
          id: 'ultra-reasoner',
          role: 'Deep Scientific & Analytical Specialist (Nemotron Ultra 550B)',
          model: 'nvidia/nemotron-3-ultra-550b-a55b',
          subPrompt: `Deliver a rigorous, step-by-step analytical breakdown with clear formulas and intuition for:\n\n${engineered}`,
          timeoutMs: 26_000,
        },
        {
          id: 'lightning-critic',
          role: 'Cross-Check & Counterexample Specialist (Nemotron Lightning 30B)',
          model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
          subPrompt: `Verify assumptions, check numerical/logical edge cases, and add practical examples for:\n\n${engineered}`,
          timeoutMs: 20_000,
        },
        {
          id: 'glm-clarity',
          role: 'Concise Synthesis Draft (GLM 5.3 Flash)',
          model: 'z-ai/glm-5.3-flash',
          subPrompt: `Summarize the essential takeaways and crisp comparison points for:\n\n${engineered}`,
          timeoutMs: 15_000,
        },
      ],
      aggregatorHint:
        'Unify the rigorous derivation, verified edge cases, and crisp takeaways into a clear, readable final response.',
    };
  }

  // 6. General / Bilingual / Knowledge Queries
  return {
    category: 'general',
    engineeredPrompt: engineered,
    specialists: [
      {
        id: 'lightning-primary',
        role: 'Primary Reasoning & Structure Specialist (Nemotron Lightning 30B)',
        model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
        subPrompt: `Answer accurately with clear structure and helpful context:\n\n${engineered}`,
        timeoutMs: 20_000,
      },
      {
        id: 'glm-fast',
        role: 'Precision & Factuality Specialist (GLM 5.3 Flash)',
        model: 'z-ai/glm-5.3-flash',
        subPrompt: `Give a crisp, direct, fact-checked perspective on:\n\n${engineered}`,
        timeoutMs: 15_000,
      },
      {
        id: 'bolt-verifier',
        role: 'Rapid Sanity-Check Specialist (Nemotron Bolt E4B)',
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        subPrompt: `Quickly check for subtle traps, arithmetic/logic gotchas, or missing details in:\n\n${engineered}`,
        timeoutMs: 14_000,
      },
    ],
    aggregatorHint:
      'Combine the best insights from all specialists into one natural, direct, well-structured answer.',
  };
}

/**
 * Optional Stage 1 Prompt Engineering pass via NVIDIA NIM when Gemini Stage 1 did not run
 * (for instance when only NVIDIA_API_KEY is configured or Stage 1 was bypassed locally).
 */
async function refinePromptWithNvidiaPlanner(params: {
  nvidiaApiKey: string;
  rawPrompt: string;
  basePlan: SmartOrchestrationPlan;
  targetLanguage: 'fa' | 'en';
}): Promise<{
  engineeredPrompt: string;
  specialistPrompts: Record<string, string>;
  trace: OrchestrationStepTrace;
}> {
  const startedAt = Date.now();
  const plannerModel: NvidiaModelId = 'z-ai/glm-5.3-flash';
  const specialistSpec = params.basePlan.specialists
    .map((s) => `- "${s.id}" (${s.role}, model=${s.model})`)
    .join('\n');

  const plannerSystem = `You are Stage 1 Multi-Agent Prompt Engineer.
Do NOT answer the user's question. Output ONLY valid JSON:
{
  "engineered_prompt": "clear, disambiguated, structured version of the user's core request",
  "specialist_prompts": {
    "<specialist_id>": "concise tailored instruction for that specialist's role"
  }
}
Specialists available:
${specialistSpec}`;

  try {
    const res = await executeNvidiaNimRequest({
      apiKey: params.nvidiaApiKey,
      model: plannerModel,
      rawPrompt: params.rawPrompt,
      systemInstruction: plannerSystem,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Category: ${params.basePlan.category}\nTarget reply language: ${params.targetLanguage}\nUser request:\n${params.rawPrompt}`,
            },
          ],
        },
      ],
      stream: false,
      timeoutMs: 9_000,
      maxTokensOverride: 700,
    });

    const parsed = extractSafeJsonObject(res.text);
    const engineered =
      typeof parsed?.engineered_prompt === 'string' &&
      parsed.engineered_prompt.trim().length > 0
        ? parsed.engineered_prompt.trim().slice(0, 1400)
        : params.basePlan.engineeredPrompt;

    const spMap: Record<string, string> = {};
    if (
      parsed?.specialist_prompts &&
      typeof parsed.specialist_prompts === 'object' &&
      !Array.isArray(parsed.specialist_prompts)
    ) {
      for (const [k, v] of Object.entries(
        parsed.specialist_prompts as Record<string, unknown>
      )) {
        if (typeof v === 'string' && v.trim().length > 0) {
          spMap[k] = v.trim().slice(0, 1200);
        }
      }
    }

    return {
      engineeredPrompt: engineered,
      specialistPrompts: spMap,
      trace: {
        stage: 'prompt_engineering',
        role: 'Multi-Agent Prompt Planner',
        model: plannerModel,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - startedAt),
        summary: engineered.slice(0, 140),
      },
    };
  } catch {
    return {
      engineeredPrompt: params.basePlan.engineeredPrompt,
      specialistPrompts: {},
      trace: {
        stage: 'prompt_engineering',
        role: 'Multi-Agent Prompt Planner',
        model: plannerModel,
        status: 'skipped',
        latencyMs: Math.max(1, Date.now() - startedAt),
      },
    };
  }
}

export function buildAggregatorSynthesisPrompt(params: {
  rawPrompt: string;
  engineeredPrompt: string;
  category: SmartTaskCategory;
  aggregatorHint: string;
  targetLanguage: 'fa' | 'en';
  specialistOutputs: Array<{
    role: string;
    model: string;
    output: string;
  }>;
}): string {
  const sections = params.specialistOutputs.map(
    (s, idx) =>
      `### Specialist ${idx + 1}: ${s.role} (${s.model})\n${s.output.slice(0, 4500)}`
  );

  const langDirective =
    params.targetLanguage === 'fa'
      ? 'Write the final unified response in natural, fluent Persian (فارسی) with clean technical terms and Markdown/LaTeX formatting.'
      : 'Write the final unified response in clear, fluent English with clean Markdown/LaTeX formatting.';

  return [
    '[Smart Multi-Model Synthesis Task]',
    `Detected Task Category: ${params.category}`,
    `Synthesis Directive: ${params.aggregatorHint}`,
    langDirective,
    'Rules:',
    '- Synthesize the specialist analyses below into ONE cohesive, accurate, authoritative answer.',
    '- Resolve contradictions using sound reasoning, preserve verified code/formulas/predictions, and eliminate repetition.',
    '- Do NOT mention internal orchestration stages, specialist IDs, or that multiple APIs were queried unless the user specifically asks.',
    '',
    `[Original User Request]\n${params.rawPrompt}`,
    ...(params.engineeredPrompt && params.engineeredPrompt !== params.rawPrompt
      ? [`[Engineered Problem Specification]\n${params.engineeredPrompt}`]
      : []),
    '',
    '[Specialist API Outputs]',
    ...sections,
    buildFinalLanguageReminder(params.targetLanguage),
  ].join('\n\n');
}

export interface SmartOrchestratorExecutionResult {
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  groundingSources: ScrapedWebSource[];
  modelUsed: string;
  attemptedModels: string[];
  orchestrationSteps: OrchestrationStepTrace[];
  finishReason?: string;
}

export async function runSmartMultiModelOrchestrator(params: {
  nvidiaApiKey: string;
  nvidiaKeyPool?: NvidiaApiKeySlot[];
  geminiApiKey: string;
  rawPrompt: string;
  compiledPrompt?: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  hasImages: boolean;
  intent?: string;
  complexity?: 'low' | 'medium' | 'high';
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills?: NvidiaCuoptSkillId[];
  documentFormat?: AgenticDocumentFormat | null;
  contextTextForDecision?: string;
  stream: boolean;
  onStage?: (payload: Record<string, unknown>) => void;
  onDelta?: (chunkText: string) => void;
  runGeminiAggregator?: (aggregatorParams: {
    systemInstruction: string;
    contents: GeminiContentMessage[];
    onDelta?: (chunkText: string) => void;
  }) => Promise<{
    text: string;
    latencyMs: number;
    groundingSources: ScrapedWebSource[];
    modelUsed: string;
    attemptedModels: string[];
    finishReason?: string;
  }>;
}): Promise<SmartOrchestratorExecutionResult> {
  const startedAt = Date.now();
  const traces: OrchestrationStepTrace[] = [];
  const attemptedModels: string[] = ['smart-orchestrator'];
  const reasoningParts: string[] = [];
  const keyPool =
    params.nvidiaKeyPool && params.nvidiaKeyPool.length > 0
      ? params.nvidiaKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.nvidiaApiKey);
  const effectiveNvidiaKey = keyPool[0]?.key || params.nvidiaApiKey;

  // Stage 1: Plan & Prompt Engineering
  const plan = planSmartOrchestration({
    rawPrompt: params.rawPrompt,
    compiledPrompt: params.compiledPrompt,
    hasImages: params.hasImages,
    intent: params.intent,
    complexity: params.complexity,
    targetLanguage: params.targetLanguage,
    activeCuoptSkills: params.activeCuoptSkills,
    documentFormat: params.documentFormat,
  });

  let engineeredPrompt = plan.engineeredPrompt;
  let specialistPromptOverrides: Record<string, string> = {};

  if (
    effectiveNvidiaKey &&
    plan.category !== 'tabular' &&
    plan.category !== 'relational'
  ) {
    params.onStage?.({ phase: 'refining' });
    const planned = await refinePromptWithNvidiaPlanner({
      nvidiaApiKey: effectiveNvidiaKey,
      rawPrompt: params.rawPrompt,
      basePlan: plan,
      targetLanguage: params.targetLanguage,
    });
    engineeredPrompt = planned.engineeredPrompt;
    specialistPromptOverrides = planned.specialistPrompts;
    traces.push(planned.trace);
    if (planned.trace.status === 'ok' && !attemptedModels.includes(planned.trace.model)) {
      attemptedModels.push(planned.trace.model);
    }
  }

  // Stage 2: Parallel Specialist Fan-Out (when NVIDIA_API_KEY or Chatbothelper API is available)
  const specialistOutputs: Array<{ role: string; model: string; output: string }> = [];

  if (effectiveNvidiaKey) {
    params.onStage?.({
      phase: 'orchestrating',
      category: plan.category,
      specialists: plan.specialists.map((s) => s.model),
    });

    const settled = await Promise.allSettled(
      plan.specialists.map(async (spec) => {
        const spStart = Date.now();
        const promptForSpecialist =
          spec.model === 'kumo-tabular' ||
          spec.model === 'kumo-relational' ||
          spec.model === 'perplexity-ai/pplx-decider-v1.3' ||
          spec.model === 'nvidia/nemotron-3.5-decision-8b'
            ? spec.subPrompt
            : specialistPromptOverrides[spec.id] || spec.subPrompt;

        // Preserve image attachments for vision-capable specialists
        const lastTurn = params.contents[params.contents.length - 1];
        const imageParts =
          nvidiaModelSupportsVision(spec.model) && lastTurn?.role === 'user'
            ? lastTurn.parts.filter((p) => 'inlineData' in p)
            : [];

        const specialistContents: GeminiContentMessage[] = [
          ...params.contents.slice(0, -1),
          {
            role: 'user',
            parts: [...imageParts, { text: promptForSpecialist }],
          },
        ];

        try {
          const res = await executeNvidiaNimRequest({
            apiKey: effectiveNvidiaKey,
            fallbackKeyPool: keyPool,
            model: spec.model,
            rawPrompt: promptForSpecialist,
            systemInstruction: `You are acting as a domain specialist (${spec.role}). Be concise, technically exact, and focus deeply on your specialty.`,
            contents: specialistContents,
            stream: false,
            thinkingLevel: params.thinkingLevel,
            targetLanguage: params.targetLanguage,
            contextTextForDecision: params.contextTextForDecision,
            timeoutMs: spec.timeoutMs,
            maxTokensOverride: 2400,
          });
          return {
            spec,
            ok: true as const,
            res,
            latencyMs: Math.max(1, Date.now() - spStart),
          };
        } catch (err) {
          return {
            spec,
            ok: false as const,
            error: err instanceof Error ? err.message : String(err),
            latencyMs: Math.max(1, Date.now() - spStart),
          };
        }
      })
    );

    for (const item of settled) {
      if (item.status !== 'fulfilled') continue;
      const val = item.value;
      if (!attemptedModels.includes(val.spec.model)) {
        attemptedModels.push(val.spec.model);
      }
      if (val.ok && val.res.text.trim()) {
        specialistOutputs.push({
          role: val.spec.role,
          model: val.spec.model,
          output: val.res.text.trim(),
        });
        if (val.res.reasoningContent) {
          reasoningParts.push(
            `[${val.spec.model}]\n${val.res.reasoningContent.slice(0, 1400)}`
          );
        }
        traces.push({
          stage: 'specialist',
          role: val.spec.role,
          model: val.spec.model,
          status: 'ok',
          latencyMs: val.latencyMs,
          summary: val.res.text.replace(/\s+/g, ' ').trim().slice(0, 140),
        });
      } else {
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

    const failedSpecialists = traces.filter(
      (trace) => trace.stage === 'specialist' && trace.status === 'error'
    );
    if (failedSpecialists.length > 0) {
      traces.push({
        stage: 'aggregator',
        role: 'Specialist Fan-Out Recovery Notice',
        model: 'deterministic-fallback',
        status: 'skipped',
        latencyMs: 0,
        summary: `${failedSpecialists.length}/${plan.specialists.length} specialist(s) failed; continuing synthesis with available outputs.`,
      });
    }
  }

  // Stage 3: Final Aggregator / Synthesizer API
  params.onStage?.({ phase: 'synthesizing' });

  const lastTurn = params.contents[params.contents.length - 1];
  const preservedImages =
    lastTurn?.role === 'user'
      ? lastTurn.parts.filter((p) => 'inlineData' in p)
      : [];

  const aggregatorUserText =
    specialistOutputs.length > 0
      ? buildAggregatorSynthesisPrompt({
          rawPrompt: params.rawPrompt,
          engineeredPrompt,
          category: plan.category,
          aggregatorHint: plan.aggregatorHint,
          targetLanguage: params.targetLanguage,
          specialistOutputs,
        })
      : params.rawPrompt;

  const aggregatorContents: GeminiContentMessage[] = [
    ...params.contents.slice(0, -1),
    {
      role: 'user',
      parts: [...preservedImages, { text: aggregatorUserText }],
    },
  ];

  const lockedSystemInstruction = [
    buildLanguageDirective(params.targetLanguage),
    params.systemInstruction,
  ]
    .filter(Boolean)
    .join('\n\n');

  // Prefer Gemini 3.5 Flash aggregator when GEMINI_API_KEY + runner are available
  if (params.geminiApiKey && params.runGeminiAggregator) {
    const aggStart = Date.now();
    try {
      const aggRes = await params.runGeminiAggregator({
        systemInstruction: lockedSystemInstruction,
        contents: aggregatorContents,
        onDelta: params.stream ? params.onDelta : undefined,
      });
      for (const m of aggRes.attemptedModels) {
        if (!attemptedModels.includes(m)) attemptedModels.push(m);
      }
      traces.push({
        stage: 'aggregator',
        role: 'Final Synthesizer (Gemini 3.5 Priority)',
        model: aggRes.modelUsed,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - aggStart),
      });
      return {
        text: aggRes.text,
        ...(reasoningParts.length > 0
          ? { reasoningContent: reasoningParts.join('\n\n---\n\n') }
          : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources: aggRes.groundingSources,
        modelUsed: `smart-orchestrator (${aggRes.modelUsed})`,
        attemptedModels,
        orchestrationSteps: traces,
        finishReason: aggRes.finishReason,
      };
    } catch (geminiAggErr) {
      traces.push({
        stage: 'aggregator',
        role: 'Final Synthesizer (Gemini)',
        model: 'gemini-3.5-flash',
        status: 'error',
        latencyMs: Math.max(1, Date.now() - aggStart),
        summary:
          geminiAggErr instanceof Error
            ? geminiAggErr.message.slice(0, 140)
            : 'Gemini aggregator failed',
      });
      // Fall through to NVIDIA/Chatbothelper aggregator if any NVIDIA key is configured
      if (!effectiveNvidiaKey) {
        throw geminiAggErr;
      }
    }
  }

  // NVIDIA / Chatbothelper Aggregator Fallback / Primary when Gemini is unavailable or rate-limited
  const nvidiaAggregatorModel: NvidiaModelId = params.hasImages
    ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
    : 'nvidia/nemotron-3.5-lightning-30b-a3b';

  const aggStart = Date.now();
  try {
    const aggRes = await executeNvidiaNimRequest({
      apiKey: effectiveNvidiaKey,
      fallbackKeyPool: keyPool,
      model: nvidiaAggregatorModel,
      rawPrompt: aggregatorUserText,
      systemInstruction: lockedSystemInstruction,
      contents: aggregatorContents,
      stream: params.stream,
      thinkingLevel: params.thinkingLevel,
      targetLanguage: params.targetLanguage,
      onDelta: params.stream ? params.onDelta : undefined,
    });
    for (const m of aggRes.attemptedModels) {
      if (!attemptedModels.includes(m)) attemptedModels.push(m);
    }
    if (aggRes.reasoningContent) {
      reasoningParts.push(
        `[Aggregator: ${aggRes.modelUsed}]\n${aggRes.reasoningContent.slice(0, 1400)}`
      );
    }
    traces.push({
      stage: 'aggregator',
      role: 'Final Synthesizer (NVIDIA NIM)',
      model: aggRes.modelUsed,
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - aggStart),
    });
    return {
      text: aggRes.text,
      ...(reasoningParts.length > 0
        ? { reasoningContent: reasoningParts.join('\n\n---\n\n') }
        : {}),
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: [],
      modelUsed: `smart-orchestrator (${aggRes.modelUsed})`,
      attemptedModels,
      orchestrationSteps: traces,
      finishReason: aggRes.finishReason,
    };
  } catch (aggErr) {
    // Graceful last-resort rescue: if at least one specialist succeeded, return its result instead of hard-failing
    if (specialistOutputs.length > 0) {
      const best = specialistOutputs[0];
      if (params.stream && params.onDelta) {
        params.onDelta(best.output);
      }
      traces.push({
        stage: 'aggregator',
        role: 'Specialist Direct Fallback',
        model: best.model,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - aggStart),
      });
      return {
        text: best.output,
        ...(reasoningParts.length > 0
          ? { reasoningContent: reasoningParts.join('\n\n---\n\n') }
          : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources: [],
        modelUsed: `smart-orchestrator (${best.model})`,
        attemptedModels,
        orchestrationSteps: traces,
      };
    }
    throw aggErr;
  }
}
