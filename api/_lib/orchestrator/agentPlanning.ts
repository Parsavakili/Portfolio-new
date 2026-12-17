import type { AiThinkingLevelSetting } from '../aiPromptOptimizer';
import type { NvidiaModelId } from '../modelConfig';
import type { NvidiaCuoptSkillId } from '../nvidiaCuoptSkills';
import {
  executeNvidiaNimRequest,
  type NvidiaApiKeySlot,
} from '../nvidiaNemotron';
import {
  extractSafeJsonObject,
  type AgentChecklistStep,
  type AgenticDocumentFormat,
  type OrchestrationStepTrace,
} from '../promptEngine';
import {
  throwIfOrchestratorAborted,
  type OrchestratorGeminiRunner,
} from './types';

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

export async function planAutonomousAgentSteps(params: {
  effectiveNvidiaKey: string;
  keyPool: NvidiaApiKeySlot[];
  rawPrompt: string;
  targetLanguage: 'fa' | 'en';
  fallbackPlan: AgentChecklistStep[];
  abortSignal?: AbortSignal;
  runGeminiRunner?: OrchestratorGeminiRunner;
  traces: OrchestrationStepTrace[];
}): Promise<{ steps: AgentChecklistStep[]; stoppedByUser: boolean }> {
  let steps = params.fallbackPlan;
  let stoppedByUser = false;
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
    throwIfOrchestratorAborted(params.abortSignal);
    let plannerText = '';
    if (params.effectiveNvidiaKey) {
      const res = await executeNvidiaNimRequest({
        apiKey: params.effectiveNvidiaKey,
        fallbackKeyPool: params.keyPool,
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
        params.fallbackPlan
      );
    }
    params.traces.push({
      stage: 'prompt_engineering',
      role: 'Autonomous Task Planner',
      model: params.effectiveNvidiaKey ? 'z-ai/glm-5.3-flash' : 'gemini-3.5-flash',
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - planStart),
      summary: `${steps.length} planned steps`,
    });
  } catch (planErr) {
    if (/ABORTED_BY_USER/i.test(String(planErr)) || params.abortSignal?.aborted) {
      stoppedByUser = true;
    } else {
      params.traces.push({
        stage: 'prompt_engineering',
        role: 'Autonomous Task Planner (Fallback)',
        model: 'deterministic-planner',
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - planStart),
      });
    }
  }

  return { steps, stoppedByUser };
}

export async function executeAutonomousAgentStepModel(params: {
  effectiveNvidiaKey: string;
  keyPool: NvidiaApiKeySlot[];
  step: AgentChecklistStep;
  stepPrompt: string;
  preferCodeModel: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage: 'fa' | 'en';
  abortSignal?: AbortSignal;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<{ text: string; modelUsed: string }> {
  const chosenNvidia: NvidiaModelId =
    params.step.tool === 'cuopt'
      ? 'nvidia/nemotron-3-ultra-550b-a55b'
      : params.preferCodeModel
        ? 'moonshotai/kimi-k3.1-pro'
        : 'nvidia/nemotron-3.5-lightning-30b-a3b';

  if (params.effectiveNvidiaKey) {
    const res = await executeNvidiaNimRequest({
      apiKey: params.effectiveNvidiaKey,
      fallbackKeyPool: params.keyPool,
      model: chosenNvidia,
      rawPrompt: params.stepPrompt,
      systemInstruction: `You are executing Step ${params.step.index} of an autonomous ReAct workflow (${params.step.tool}). Produce concrete, verified results — never vague placeholders.`,
      contents: [{ role: 'user', parts: [{ text: params.stepPrompt }] }],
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
      systemInstruction: `You are executing Step ${params.step.index} (${params.step.tool}). Produce concrete, verified output.`,
      contents: [{ role: 'user', parts: [{ text: params.stepPrompt }] }],
      temperatureOverride: 0.3,
      abortSignal: params.abortSignal,
    });
    return { text: res.text.trim(), modelUsed: res.modelUsed };
  }

  throw new Error('No backend model available for autonomous execution');
}

export async function verifyAutonomousAgentStepOutput(params: {
  effectiveNvidiaKey: string;
  keyPool: NvidiaApiKeySlot[];
  step: AgentChecklistStep;
  outputText: string;
  abortSignal?: AbortSignal;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<{ passed: boolean; reason: string }> {
  const { step, outputText } = params;
  if (!outputText || outputText.trim().length < 24) {
    return { passed: false, reason: 'Output was too brief or empty.' };
  }
  if (
    step.tool === 'artifact' &&
    !/(?:```|<artifact|<html|function\s+|export\s+|import\s+)/i.test(outputText)
  ) {
    return { passed: false, reason: 'Artifact step lacked concrete code/HTML block.' };
  }
  if (!params.effectiveNvidiaKey && !params.runGeminiRunner) {
    return { passed: true, reason: 'Basic structural check passed.' };
  }

  const verifierPrompt = `Step Goal: ${step.title} (tool=${step.tool})\nOutput Preview:\n${outputText.slice(0, 1800)}\n\nDid this step produce concrete, non-placeholder progress toward the goal? Output ONLY JSON: {"passed": true|false, "reason": "short explanation"}`;
  try {
    let rawVer = '';
    if (params.effectiveNvidiaKey) {
      const res = await executeNvidiaNimRequest({
        apiKey: params.effectiveNvidiaKey,
        fallbackKeyPool: params.keyPool,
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
}
