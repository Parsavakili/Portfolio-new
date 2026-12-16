import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAcademicPaperSystemPrompt,
  buildDeterministicAgentPlan,
  buildDeterministicSymphonyPlan,
  buildSymphonySynthesisPrompt,
  getInitialAcademicSections,
  getInitialSymphonyTimeline,
  normalizeAgentChecklistPlan,
  runAcademicPaperOrchestrator,
  runAutonomousAgentOrchestrator,
  runSymphonyOrchestrator,
} from './orchestrator';
import type { OrchestrationLiveState } from './promptEngine';

test('buildDeterministicSymphonyPlan assigns domain specialists cleanly and caps at 3', () => {
  const mathCodingPlan = buildDeterministicSymphonyPlan({
    rawPrompt: 'Prove the MILP optimality bound and write TypeScript cuOpt solver code',
    hasImages: true,
    needsWebSearch: true,
    activeCuoptSkills: ['cuopt'],
  });
  assert.ok(mathCodingPlan.specialists.length >= 2 && mathCodingPlan.specialists.length <= 3);
  assert.ok(mathCodingPlan.requiredTools.includes('vision'));
  assert.ok(mathCodingPlan.requiredTools.includes('cuopt'));
  assert.ok(mathCodingPlan.requiredTools.includes('web_search'));
  assert.equal(
    mathCodingPlan.specialists[0].model,
    'nvidia/nemotron-3.5-super-vl-120b-a12b'
  );
  assert.ok(
    mathCodingPlan.specialists.some(
      (s) => s.model === 'nvidia/nemotron-3-ultra-550b-a55b'
    )
  );

  const tabularPlan = buildDeterministicSymphonyPlan({
    rawPrompt: 'Predict customer churn across instance_table and related_tables with kumo-relational',
    hasImages: false,
  });
  assert.equal(tabularPlan.specialists[0].model, 'kumo-relational');

  const synthPrompt = buildSymphonySynthesisPrompt({
    rawPrompt: 'Derive Kalman filter gain',
    plan: mathCodingPlan,
    specialistOutputs: [
      {
        role: 'Deep Reasoning Scientist',
        model: 'nvidia/nemotron-3-ultra-550b-a55b',
        status: 'ok',
        latencyMs: 120,
        content: 'Derivation step: K = P H^T (H P H^T + R)^{-1}',
      },
    ],
    criticFeedback: 'Check covariance symmetry assumption.',
    targetLanguage: 'en',
  });
  assert.ok(synthPrompt.includes('Chief Synthesizer Directive'));
  assert.ok(synthPrompt.includes('Check covariance symmetry assumption.'));
  assert.equal(getInitialSymphonyTimeline().length, 4);
});

test('runSymphonyOrchestrator runs 4-stage pipeline with Gemini fallback and critic temperature 0.1', async () => {
  const emittedStates: OrchestrationLiveState[] = [];
  const criticTemps: Array<number | undefined> = [];
  let runnerCalls = 0;

  const res = await runSymphonyOrchestrator({
    nvidiaApiKey: '',
    nvidiaKeyPool: [],
    geminiApiKey: 'mock-gem-key',
    rawPrompt: 'Explain Newton-Raphson convergence rate',
    systemInstruction: 'System base',
    contents: [{ role: 'user', parts: [{ text: 'Explain Newton-Raphson convergence rate' }] }],
    hasImages: false,
    needsWebSearch: false,
    targetLanguage: 'en',
    stream: true,
    onOrchestration: (st) => emittedStates.push(st),
    runGeminiRunner: async ({ temperatureOverride, onDelta }) => {
      runnerCalls += 1;
      if (runnerCalls === 1) {
        return {
          text: 'Quadratic convergence near simple roots via Taylor expansion.',
          latencyMs: 40,
          groundingSources: [],
          modelUsed: 'gemini-3.5-flash',
          attemptedModels: ['gemini-3.5-flash'],
        };
      }
      if (runnerCalls === 2) {
        criticTemps.push(temperatureOverride);
        return {
          text: '1. Verify non-zero derivative assumption f\'(x*) != 0.',
          latencyMs: 25,
          groundingSources: [],
          modelUsed: 'gemini-3.5-flash',
          attemptedModels: ['gemini-3.5-flash'],
        };
      }
      onDelta?.('Final synthesized Newton-Raphson proof with quadratic error bound.');
      return {
        text: 'Final synthesized Newton-Raphson proof with quadratic error bound.',
        latencyMs: 35,
        groundingSources: [],
        modelUsed: 'gemini-3.5-flash',
        attemptedModels: ['gemini-3.5-flash'],
      };
    },
  });

  assert.equal(runnerCalls, 3);
  assert.equal(criticTemps[0], 0.1);
  assert.ok(res.orchestrationData.fallbackNotice?.includes('NVIDIA API key unavailable'));
  assert.equal(res.orchestrationData.symphonyTimeline?.length, 4);
  assert.equal(res.orchestrationData.symphonyTimeline?.[3].status, 'done');
  assert.ok((res.orchestrationData.symphonyDebateLog?.length ?? 0) >= 2);
  assert.ok(res.text.includes('Newton-Raphson'));
  assert.ok(emittedStates.length >= 4);
});

test('normalizeAgentChecklistPlan and buildDeterministicAgentPlan enforce max 5 steps', () => {
  const deterministic = buildDeterministicAgentPlan({
    rawPrompt: 'Check https://example.com and build an interactive TSP route optimizer',
    targetLanguage: 'en',
    needsWebSearch: true,
    activeCuoptSkills: ['cuopt'],
    artifactEnabled: true,
    documentFormat: null,
  });
  assert.ok(deterministic.length >= 3 && deterministic.length <= 5);
  assert.equal(deterministic[0].tool, 'web_search');
  assert.equal(deterministic[1].tool, 'cuopt');

  const raw7 = Array.from({ length: 7 }, (_, i) => ({
    title: `Step ${i + 1}`,
    tool: i === 0 ? 'cuopt' : 'unknown_tool',
  }));
  const normalized = normalizeAgentChecklistPlan(raw7, deterministic);
  assert.equal(normalized.length, 5);
  assert.equal(normalized[0].tool, 'cuopt');
  assert.equal(normalized[1].tool, 'reasoning');
});

test('runAutonomousAgentOrchestrator performs max 1 self-correction retry and handles clean AbortController stop', async () => {
  let stepExecCount = 0;
  const geminiCalls: string[] = [];

  const result = await runAutonomousAgentOrchestrator({
    nvidiaApiKey: '',
    nvidiaKeyPool: [],
    geminiApiKey: 'mock-gem-key',
    rawPrompt: 'Derive Dijkstra complexity and edge cases',
    systemInstruction: 'Base',
    contents: [{ role: 'user', parts: [{ text: 'Derive Dijkstra complexity and edge cases' }] }],
    needsWebSearch: false,
    targetLanguage: 'en',
    activeCuoptSkills: [],
    artifactEnabled: false,
    documentFormat: null,
    stream: false,
    runGeminiRunner: async ({ systemInstruction }) => {
      geminiCalls.push(systemInstruction);
      if (systemInstruction.includes('Task Planner')) {
        return {
          text: JSON.stringify({
            steps: [{ title: 'Analyze priority queue invariants', tool: 'reasoning' }],
          }),
          latencyMs: 10,
          groundingSources: [],
          modelUsed: 'gemini-3.5-flash',
          attemptedModels: ['gemini-3.5-flash'],
        };
      }
      if (systemInstruction.includes('Strict autonomous step verifier')) {
        return {
          text: JSON.stringify({
            passed: stepExecCount >= 2,
            reason: stepExecCount >= 2 ? 'Verified' : 'Need Fibonacci vs binary heap bound',
          }),
          latencyMs: 10,
          groundingSources: [],
          modelUsed: 'gemini-3.5-flash',
          attemptedModels: ['gemini-3.5-flash'],
        };
      }
      if (systemInstruction.includes('executing Step')) {
        stepExecCount += 1;
        return {
          text:
            stepExecCount === 1
              ? 'Initial short note about Dijkstra algorithm edge relaxations.'
              : 'Detailed derivation: O((V + E) log V) with binary heap and O(E + V log V) with Fibonacci heap.',
          latencyMs: 20,
          groundingSources: [],
          modelUsed: 'gemini-3.5-flash',
          attemptedModels: ['gemini-3.5-flash'],
        };
      }
      return {
        text: 'Final Agent Report: Dijkstra runs in O((V + E) log V) with binary heap.',
        latencyMs: 15,
        groundingSources: [],
        modelUsed: 'gemini-3.5-flash',
        attemptedModels: ['gemini-3.5-flash'],
      };
    },
  });

  // Step 1 ran twice (initial + 1 retry) before passing
  assert.equal(stepExecCount, 2);
  assert.equal(result.orchestrationData.agentSteps?.[0].attempts, 2);
  assert.equal(result.orchestrationData.agentSteps?.[0].status, 'verified');
  assert.ok(result.text.includes('Fibonacci') || result.text.includes('Dijkstra'));

  // Test clean abort handling
  const abortController = new AbortController();
  abortController.abort();

  const stoppedResult = await runAutonomousAgentOrchestrator({
    nvidiaApiKey: '',
    nvidiaKeyPool: [],
    geminiApiKey: 'mock-gem-key',
    rawPrompt: 'Long autonomous workflow',
    systemInstruction: 'Base',
    contents: [{ role: 'user', parts: [{ text: 'Long autonomous workflow' }] }],
    needsWebSearch: false,
    targetLanguage: 'en',
    activeCuoptSkills: [],
    artifactEnabled: false,
    documentFormat: null,
    stream: false,
    abortSignal: abortController.signal,
    runGeminiRunner: async () => {
      throw new Error('Should not run after abort');
    },
  });

  assert.equal(stoppedResult.orchestrationData.agentStoppedByUser, true);
  assert.equal(stoppedResult.finishReason, 'stop');
  assert.ok(stoppedResult.orchestrationData.agentSteps?.every((s) => s.status === 'stopped'));
});

test('Academic Paper Writer helpers and orchestrator support IEEE/ACM/Nature + EN/FA and complete 5 sections', async () => {
  const ieeePrompt = buildAcademicPaperSystemPrompt({ format: 'ieee', language: 'en' });
  assert.ok(ieeePrompt.includes('IEEE'));
  assert.ok(ieeePrompt.includes('## Abstract'));
  assert.ok(ieeePrompt.includes('## 3. Methodology'));

  const faPrompt = buildAcademicPaperSystemPrompt({ format: 'nature', language: 'fa' });
  assert.ok(faPrompt.includes('NATURE'));
  assert.ok(faPrompt.includes('فارسی آکادمیک'));

  assert.equal(getInitialAcademicSections().length, 5);

  const res = await runAcademicPaperOrchestrator({
    nvidiaApiKey: '',
    nvidiaKeyPool: [],
    geminiApiKey: 'mock-gem-key',
    rawPrompt: 'Federated learning privacy guarantees',
    academicConfig: { format: 'acm', language: 'en' },
    systemInstruction: 'Base',
    contents: [{ role: 'user', parts: [{ text: 'Federated learning privacy guarantees' }] }],
    needsWebSearch: false,
    stream: true,
    runGeminiRunner: async ({ onDelta }) => {
      const manuscript = [
        '# Differential Privacy in Federated Learning',
        '## Abstract',
        'Formal guarantee.',
        '## 3. Methodology',
        '$$\\epsilon = \\sqrt{2 \\ln(1.25/\\delta)} / \\sigma$$',
        '## References',
        '[1] McMahan et al., AISTATS 2017.',
      ].join('\n');
      onDelta?.(manuscript);
      return {
        text: manuscript,
        latencyMs: 30,
        groundingSources: [],
        modelUsed: 'gemini-3.5-flash',
        attemptedModels: ['gemini-3.5-flash'],
      };
    },
  });

  assert.equal(res.orchestrationData.mode, 'academic-writer');
  assert.equal(res.orchestrationData.academicConfig?.format, 'acm');
  assert.ok(res.orchestrationData.academicSections?.every((s) => s.status === 'done'));
  assert.ok(res.text.includes('Differential Privacy'));
});
