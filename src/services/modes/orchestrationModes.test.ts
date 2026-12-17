import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicSymphonyPlan,
  parseAndRepairConductorPlan,
  runSymphonyMode,
  detectIrreversibleAction,
  verifyAgentStepDeterministically,
  runAutonomousAgentMode,
  parseAndRepairAgentPlan,
  extractDoiDeterministically,
  formatCitationsDeterministically,
  generateBibtexFromSources,
  auditCitationKeyConsistency,
  runAcademicPaperMode,
} from './index';
import { convertPaperMarkdownToLatex } from '../orchestrationModes';
import {
  buildPrintableHtmlDocument,
  generateWordDocxBlob,
  parseDocumentBlueprintFromMarkdown,
} from '../../utils/agenticDocumentExport';
import { UnifiedOrchestrator } from '../orchestrator';
import { PipelineStateStore, MemoryCheckpointAdapter } from '../runtime/pipelineStateStore';
import { TierPolicyEngine } from '../tiers/tierPolicyEngine';
import { UnifiedLlmClient, type LlmChatRequest, type LlmChatResponse } from '../llm';

const VIP_ACTOR = { subjectId: 'vip:tester', tier: 'vip' as const };
const GUEST_ACTOR = { subjectId: 'guest:tester', tier: 'guest' as const };

function createMockLlm(
  handler: (req: LlmChatRequest, callIndex: number) => Promise<Partial<LlmChatResponse>> | Partial<LlmChatResponse>
): { client: UnifiedLlmClient; calls: LlmChatRequest[] } {
  const calls: LlmChatRequest[] = [];
  const client = {
    async chat(req: LlmChatRequest): Promise<LlmChatResponse> {
      const idx = calls.length;
      calls.push(req);
      if (req.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      const partial = await handler(req, idx);
      const text = partial.text ?? `Mock response for ${req.modelId ?? 'default'}`;
      if (req.onDelta && text) {
        req.onDelta({ text });
      }
      return {
        ok: partial.ok ?? true,
        text,
        modelId: partial.modelId ?? req.modelId ?? 'gemini-3.5-flash',
        provider: partial.provider ?? 'mock',
        handledDeterministically: false,
        fallbackUsed: partial.fallbackUsed ?? false,
        fallbackFromModel: partial.fallbackFromModel,
        tokensEstimated: partial.tokensEstimated ?? { input: 50, output: 80, saved: 12 },
        elapsedMs: partial.elapsedMs ?? 5,
        heartbeatsReceived: partial.heartbeatsReceived ?? 0,
      };
    },
  } as unknown as UnifiedLlmClient;
  return { client, calls };
}

describe('Phase 3: Three Specialized Orchestration Modes & UnifiedOrchestrator', () => {
  it('Symphony Mode repairs Conductor JSON, executes 4 stages with checkpoints, and resumes cleanly without repeating completed stages', async () => {
    const fallbackPlan = buildDeterministicSymphonyPlan({
      prompt: 'Design a distributed CUDA scheduling architecture in TypeScript and verify latency math.',
      hasVision: false,
      urlsDetected: [],
      hasCodeSignals: true,
      hasMathSignals: true,
      hasTabularSignals: false,
      hasCuoptSignals: true,
    });
    assert.ok(fallbackPlan.specialists.length >= 2 && fallbackPlan.specialists.length <= 3);
    assert.ok(fallbackPlan.tools.includes('nvidia_cuopt'));

    const repaired = parseAndRepairConductorPlan(
      '```json\n{"summary":"Math + Code Council","tools":["nvidia_cuopt"],"specialists":[{"domain":"deep_reasoning","role":"Math Lead","modelId":"nvidia/nemotron-3-ultra-550b-a55b","subTask":"Prove latency bounds"},{"domain":"coding_architecture","role":"Code Lead","modelId":"moonshotai/kimi-k3.1-pro","subTask":"Draft TypeScript scheduler"}]}\n```',
      fallbackPlan
    );
    assert.equal(repaired.specialists.length, 2);
    assert.equal(repaired.criticModelId, 'gemini-3.5-flash');

    const store = new PipelineStateStore(new MemoryCheckpointAdapter());
    const { client, calls } = createMockLlm((req) => {
      if (req.modelId === 'nvidia/nemotron-3.5-decision-8b') {
        return {
          text: JSON.stringify({
            summary: 'Dual-scientist council',
            tools: [],
            specialists: [
              {
                domain: 'deep_reasoning',
                role: 'Math Scientist',
                modelId: 'nvidia/nemotron-3-ultra-550b-a55b',
                subTask: 'Derive mathematical proof',
              },
              {
                domain: 'coding_architecture',
                role: 'Systems Architect',
                modelId: 'moonshotai/kimi-k3.1-pro',
                subTask: 'Design TypeScript implementation',
              },
            ],
          }),
        };
      }
      if (req.temperature === 0.1) {
        return { text: '- Verified proof; tighten edge-case check for empty queues.' };
      }
      if (req.modelId === 'gemini-3.5-flash') {
        return { text: 'Authoritative synthesized council answer with verified edge cases.' };
      }
      return { text: `Detailed specialist analysis from ${req.modelId}.` };
    });

    const result = await runSymphonyMode({
      prompt: 'Prove queue bounds and design a TypeScript worker pool.',
      actor: VIP_ACTOR,
      deps: { llm: client, stateStore: store },
    });

    assert.equal(result.ok, true);
    assert.ok(result.finalText.includes('Authoritative synthesized'));
    assert.equal(result.debateLog.length, 3); // 2 specialists + 1 peer-review critic
    assert.equal(calls.length, 5); // conductor + 2 specialists + critic + synthesizer

    // Resuming the same jobId should reuse checkpointed conductor, specialists, and critic!
    const callCountBeforeResume = calls.length;
    const resumed = await runSymphonyMode({
      prompt: 'Prove queue bounds and design a TypeScript worker pool.',
      actor: VIP_ACTOR,
      resumeJobId: result.jobId,
      deps: { llm: client, stateStore: store },
    });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.state.resumedFromCheckpoint, true);
    // Only synthesizer ran on resume (conductor, specialists, critic loaded from checkpoint)
    assert.equal(calls.length - callCountBeforeResume, 1);
  });

  it('Symphony isolates terminal specialist HTTP 500 and waits for slow peers before fallback synthesis', async () => {
    const store = new PipelineStateStore(new MemoryCheckpointAdapter());
    let slowSpecialistCompleted = false;
    const { client } = createMockLlm(async (req) => {
      if (req.modelId === 'nvidia/nemotron-3.5-decision-8b') {
        return {
          text: JSON.stringify({
            summary: 'Two-specialist reliability check',
            tools: [],
            specialists: [
              { domain: 'deep_reasoning', role: 'Fast specialist expected to fail', modelId: 'nvidia/nemotron-3-ultra-550b-a55b', subTask: 'Return a terminal error' },
              { domain: 'coding_architecture', role: 'Slow specialist', modelId: 'moonshotai/kimi-k3.1-pro', subTask: 'Return a useful result after a delay' },
            ],
          }),
        };
      }
      if (req.modelId === 'nvidia/nemotron-3-ultra-550b-a55b') {
        throw Object.assign(new Error('HTTP 500 upstream failure'), { status: 500 });
      }
      if (req.modelId === 'moonshotai/kimi-k3.1-pro' && req.prompt.includes('Assigned Sub-Task')) {
        await new Promise((resolve) => setTimeout(resolve, 60));
        slowSpecialistCompleted = true;
        return { text: 'Slow specialist completed with a useful independent result.' };
      }
      if (req.temperature === 0.1) return { text: 'Critic review of available peer result.' };
      return { text: 'Fallback synthesis using the surviving specialist output.' };
    });
    const states: OrchestrationLiveState[] = [];
    const result = await runSymphonyMode({
      prompt: 'Prove a numerical method and implement a robust solver.',
      actor: VIP_ACTOR,
      deps: { llm: client, stateStore: store },
      onStateChange: (state) => states.push(state),
    });
    assert.equal(result.ok, true);
    assert.equal(slowSpecialistCompleted, true);
    assert.ok(result.debateLog.some((entry) => entry.status === 'error'));
    assert.ok(result.debateLog.some((entry) => entry.content.includes('Slow specialist completed')));
    assert.equal(result.state.symphonyTimeline?.[1].status, 'fallback');
    assert.match(result.state.fallbackNotice || '', /specialist.*failed.*continuing/i);
    assert.ok(states.some((state) => state.symphonyTimeline?.[1].status === 'fallback'));
    assert.match(result.finalText, /Fallback synthesis/);
  });

  it('Autonomous Agent Mode enforces <=5 steps, deterministic verification + retry self-correction, and irreversible action confirmation gate', async () => {
    assert.equal(
      detectIrreversibleAction('Delete all production database records').irreversible,
      true
    );
    assert.equal(
      detectIrreversibleAction('Analyze algorithm time complexity').irreversible,
      false
    );
    assert.equal(
      verifyAgentStepDeterministically({ tool: 'reasoning', output: 'ok' }).passed,
      false
    );
    assert.equal(
      verifyAgentStepDeterministically({
        tool: 'artifact',
        output: '```html\n<div>Interactive Chart Dashboard</div>\n```',
      }).passed,
      true
    );
    const cappedPlan = parseAndRepairAgentPlan(
      JSON.stringify({ steps: Array.from({ length: 7 }, (_, index) => ({ title: `Step ${index + 1}`, tool: 'reasoning' })) }),
      []
    );
    assert.equal(cappedPlan.length, 5);

    const store = new PipelineStateStore(new MemoryCheckpointAdapter());
    let step1Calls = 0;
    let confirmationPrompted = false;

    const { client } = createMockLlm((req) => {
      if (req.modelId === 'nvidia/nemotron-3.5-decision-8b') {
        return {
          text: JSON.stringify({
            steps: [
              { title: 'Compute optimal cuOpt delivery route', tool: 'cuopt', requiresConfirmation: false },
              { title: 'Send email blast to all customers', tool: 'document', requiresConfirmation: true },
            ],
          }),
        };
      }
      if (req.prompt.includes('Autonomous Agent Step 1/2')) {
        step1Calls += 1;
        // First attempt fails deterministic check (<24 chars), triggering self-correction retry!
        if (step1Calls === 1) return { text: 'short' };
        return {
          text: 'Optimal VRP solver result: 3 vehicles, total objective cost 142.5 km, all time-window constraints satisfied.',
        };
      }
      return { text: 'Final verified Autonomous Agent summary with cuOpt solution.' };
    });

    const result = await runAutonomousAgentMode({
      prompt: 'Optimize delivery routes with cuOpt and send email blast to customers.',
      actor: VIP_ACTOR,
      onRequestConfirmation: async (payload) => {
        confirmationPrompted = true;
        assert.ok(payload.title.toLowerCase().includes('send email'));
        return false; // Decline irreversible action safely
      },
      deps: { llm: client, stateStore: store },
    });

    assert.equal(result.ok, true);
    assert.equal(confirmationPrompted, true);
    assert.equal(step1Calls, 2); // Self-corrected after deterministic verification failed attempt 1
    assert.equal(result.steps[0].status, 'verified');
    assert.equal(result.steps[0].attempts, 2);
    assert.equal(result.steps[1].status, 'stopped'); // Declined irreversible step
  });

  it('Academic Paper Writer runs deterministic DOI/BibTeX/IEEE formatting, citation-key audit, and 3-stage checkpointed drafting', async () => {
    assert.equal(
      extractDoiDeterministically('Published at doi: 10.1145/358916.361990.'),
      '10.1145/358916.361990'
    );

    const sampleSources = [
      {
        key: 'vaswani2017',
        index: 1,
        title: 'Attention Is All You Need',
        authors: 'A. Vaswani et al.',
        year: '2017',
        doi: '10.48550/arXiv.1706.03762',
        url: 'https://arxiv.org/abs/1706.03762',
        venue: 'NeurIPS',
        snippet: 'Transformer architecture.',
      },
    ];

    const ieeeRef = formatCitationsDeterministically(sampleSources, 'ieee');
    assert.ok(ieeeRef.includes('[1] A. Vaswani et al., "Attention Is All You Need,"'));
    const bib = generateBibtexFromSources(sampleSources);
    assert.ok(bib.includes('@misc{vaswani2017,'));
    assert.ok(bib.includes('doi = {10.48550/arXiv.1706.03762}'));

    const auditBad = auditCitationKeyConsistency(
      '## 1. Introduction\nPrior work [1] and [2] proved this.\n\n## References\n[1] Source One.'
    );
    assert.equal(auditBad.valid, false);
    assert.deepEqual(auditBad.missingKeys, ['[2]']);

    const auditGood = auditCitationKeyConsistency(
      '## 1. Introduction\nPrior work [1] proved this.\n\n## References\n[1] Source One.'
    );
    assert.equal(auditGood.valid, true);

    const store = new PipelineStateStore(new MemoryCheckpointAdapter());
    const { client, calls } = createMockLlm((req) => {
      if (req.modelId === 'moonshotai/kimi-k3.1-pro') {
        return {
          text: '# Sparse Attention Acceleration\n\n## Abstract\nConcise abstract [1].\n\n## 3. Methodology\n$$O(N \\log N)$$\n\n## References\n[1] A. Vaswani et al., "Attention Is All You Need," NeurIPS, 2017.',
        };
      }
      return { text: `Drafted academic section using ${req.modelId} citing [1].` };
    });

    const paper = await runAcademicPaperMode({
      prompt: 'Write an IEEE paper on Sparse Attention Acceleration.',
      config: { format: 'ieee', language: 'en', output: 'markdown_latex' },
      actor: VIP_ACTOR,
      deps: { llm: client, stateStore: store },
    });

    assert.equal(paper.ok, true);
    assert.ok(paper.manuscriptMarkdown.includes('$$O(N \\log N)$$'));
    assert.equal(paper.citationAudit.valid, true);
    assert.equal(paper.state.academicSections?.every((s) => s.status === 'done'), true);
    const llmCallsBeforeExport = calls.length;
    const latex = convertPaperMarkdownToLatex(paper.manuscriptMarkdown, {
      format: 'ieee',
      language: 'en',
    });
    const blueprint = parseDocumentBlueprintFromMarkdown(paper.manuscriptMarkdown);
    assert.ok(latex.includes('\\documentclass[conference]{IEEEtran}'));
    assert.equal(buildPrintableHtmlDocument(blueprint), buildPrintableHtmlDocument(blueprint));
    const wordBlob = await generateWordDocxBlob(blueprint);
    assert.ok(wordBlob.size > 0);
    assert.equal(calls.length, llmCallsBeforeExport, 'PDF/Word/LaTeX export must not call an LLM');
  });

  it('UnifiedOrchestrator enforces tier eligibility cleanly before running specialized modes', async () => {
    const policy = new TierPolicyEngine();
    const store = new PipelineStateStore(new MemoryCheckpointAdapter());
    const { client } = createMockLlm(() => ({ text: 'Should not be called for guest.' }));
    const orch = new UnifiedOrchestrator({
      policyEngine: policy,
      stateStore: store,
      llm: client,
    });

    const guestBlocked = await orch.runMode({
      mode: 'symphony-orchestrator',
      prompt: 'Run council of scientists',
      actor: GUEST_ACTOR,
    });
    assert.equal(guestBlocked.ok, false);
    assert.equal(guestBlocked.blockedByTier?.allowed, false);
    assert.equal(orch.checkModeEligibility(VIP_ACTOR, 'symphony-orchestrator').allowed, true);
    assert.equal(orch.checkModeEligibility(VIP_ACTOR, 'autonomous-agent').allowed, true);
    assert.equal(orch.checkModeEligibility(VIP_ACTOR, 'academic-writer').allowed, true);
  });
});
