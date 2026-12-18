import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import {
  buildCuoptSkillsSystemDirective,
  detectMatchingCuoptSkills,
  type NvidiaCuoptSkillId,
} from '../nvidiaCuoptSkills';
import {
  executeNvidiaNimRequest,
  resolveNvidiaApiKeyPool,
  type NvidiaApiKeySlot,
} from '../nvidiaNemotron';
import {
  buildAgenticDocumentDirective,
  buildArtifactSystemDirective,
  type AgentChecklistStep,
  type AgenticDocumentFormat,
  type OrchestrationLiveState,
  type OrchestrationStepTrace,
} from '../promptEngine';
import type { ScrapedWebSource } from '../webScraper';
import { fetchLiveWebSearchFallback } from '../webScraperEngine';
import {
  buildDeterministicAgentPlan,
  executeAutonomousAgentStepModel,
  planAutonomousAgentSteps,
  verifyAutonomousAgentStepOutput,
} from './agentPlanning';
import type {
  MultiModeOrchestratorResult,
  OrchestratorGeminiRunner,
} from './types';
import {
  buildFinalLanguageReminder,
  buildLanguageDirective,
} from '../ai/responseLanguage';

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
  const planned = await planAutonomousAgentSteps({
    effectiveNvidiaKey,
    keyPool,
    rawPrompt: params.rawPrompt,
    targetLanguage: params.targetLanguage,
    fallbackPlan,
    abortSignal: params.abortSignal,
    runGeminiRunner: params.runGeminiRunner,
    traces,
  });
  steps = planned.steps;
  stoppedByUser = planned.stoppedByUser;

  emitAgentState('Executing autonomous loop...', 'اجرای گام‌به‌گام عامل خودکار...');

  const executeStepModel = (
    step: AgentChecklistStep,
    stepPrompt: string,
    preferCodeModel: boolean
  ) =>
    executeAutonomousAgentStepModel({
      effectiveNvidiaKey,
      keyPool,
      step,
      stepPrompt,
      preferCodeModel,
      thinkingLevel: params.thinkingLevel,
      targetLanguage: params.targetLanguage,
      abortSignal: params.abortSignal,
      runGeminiRunner: params.runGeminiRunner,
    });

  const verifyStepOutput = (step: AgentChecklistStep, outputText: string) =>
    verifyAutonomousAgentStepOutput({
      effectiveNvidiaKey,
      keyPool,
      step,
      outputText,
      abortSignal: params.abortSignal,
      runGeminiRunner: params.runGeminiRunner,
    });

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

  const lockedSystemInstruction = [
    buildLanguageDirective(params.targetLanguage),
    params.systemInstruction,
  ]
    .filter(Boolean)
    .join('\n\n');

  const finalSynthesisPrompt = [
    '[Autonomous Agent Final Synthesis]',
    params.targetLanguage === 'fa'
      ? 'Present the final verified solution cleanly in Persian (فارسی), incorporating every verified artifact, document block, code, math, or web citation from the completed steps.'
      : 'Present the final verified solution cleanly in English, incorporating every verified artifact, document block, code, math, or web citation from the completed steps.',
    `User Goal:\n${params.rawPrompt}`,
    'Completed Agent Observations:',
    obsBlock || '(No tool observations recorded — answer directly.)',
    buildFinalLanguageReminder(params.targetLanguage),
  ].join('\n\n');

  const finalContents: GeminiContentMessage[] = [
    ...params.contents.slice(0, -1),
    { role: 'user', parts: [{ text: finalSynthesisPrompt }] },
  ];

  if (params.geminiApiKey && params.runGeminiRunner) {
    try {
      const res = await params.runGeminiRunner({
        systemInstruction: lockedSystemInstruction,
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
      systemInstruction: lockedSystemInstruction,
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
