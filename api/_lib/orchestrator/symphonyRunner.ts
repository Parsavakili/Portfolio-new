import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import type { NvidiaModelId } from '../modelConfig';
import {
  buildCuoptSkillsSystemDirective,
  type NvidiaCuoptSkillId,
} from '../nvidiaCuoptSkills';
import {
  executeNvidiaNimRequest,
  nvidiaModelSupportsVision,
  resolveNvidiaApiKeyPool,
  type NvidiaApiKeySlot,
} from '../nvidiaNemotron';
import type {
  OrchestrationLiveState,
  OrchestrationStepTrace,
  SymphonyDebateEntry,
  SymphonyTimelineStage,
} from '../promptEngine';
import {
  buildSymphonySynthesisPrompt,
  getInitialSymphonyTimeline,
  runSymphonyConductorStage,
} from './symphonyPlanning';
import {
  throwIfOrchestratorAborted,
  type MultiModeOrchestratorResult,
  type OrchestratorGeminiRunner,
} from './types';
import {
  buildFinalLanguageReminder,
  buildLanguageDirective,
} from '../ai/responseLanguage';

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

  // Stage 1 — Conductor (Router) + optional live web search
  const conductorResult = await runSymphonyConductorStage({
    effectiveNvidiaKey,
    keyPool,
    rawPrompt: params.rawPrompt,
    compiledPrompt: params.compiledPrompt,
    hasImages: params.hasImages,
    needsWebSearch: params.needsWebSearch,
    targetLanguage: params.targetLanguage,
    activeCuoptSkills: params.activeCuoptSkills,
    abortSignal: params.abortSignal,
    attemptedModels,
    traces,
    setStageStatus,
  });
  const plan = conductorResult.plan;
  fallbackNotice = conductorResult.fallbackNotice;
  const webSearchContext = conductorResult.webSearchContext;
  const gatheredSources = conductorResult.gatheredSources;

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
        throwIfOrchestratorAborted(params.abortSignal);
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

    throwIfOrchestratorAborted(params.abortSignal);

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
        throwIfOrchestratorAborted(params.abortSignal);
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
        throwIfOrchestratorAborted(params.abortSignal);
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
  const lockedSystemInstruction = [
    buildLanguageDirective(params.targetLanguage),
    params.systemInstruction,
  ]
    .filter(Boolean)
    .join('\n\n');
  const synthesisText = [
    webSearchContext,
    synthesisPrompt,
    buildFinalLanguageReminder(params.targetLanguage),
  ]
    .filter(Boolean)
    .join('\n\n');
  const synthesisContents: GeminiContentMessage[] = [
    ...params.contents.slice(0, -1),
    {
      role: 'user',
      parts: [...preservedImages, { text: synthesisText }],
    },
  ];

  const synthStart = Date.now();
  if (params.geminiApiKey && params.runGeminiRunner) {
    try {
      throwIfOrchestratorAborted(params.abortSignal);
      const synthRes = await params.runGeminiRunner({
        systemInstruction: lockedSystemInstruction,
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
      systemInstruction: lockedSystemInstruction,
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
