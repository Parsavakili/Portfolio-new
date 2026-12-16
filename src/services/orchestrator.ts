/**
 * Modular Multi-Mode Orchestrator
 *
 * Central entry point for Phase 3 specialized orchestration modes:
 *   - `symphony-orchestrator`: 4-Stage Council of Scientists
 *   - `autonomous-agent`: Goal-Driven ReAct Loop (<=5 steps, confirmation gate)
 *   - `academic-writer`: 3-Stage Academic Paper Writer Studio (IEEE/ACM/Nature/General)
 *
 * Enforces Tier/RBAC eligibility via `tierPolicyEngine`, zero-timeout streaming,
 * stage-decoupled checkpointing via `pipelineStateStore`, and resume from checkpoint.
 */

import {
  pipelineStateStore,
  type PipelineCheckpointRecord,
  type PipelineStateStore,
} from './runtime/pipelineStateStore';
import type { SseHeartbeatPayload } from './runtime/zeroTimeoutTransport';
import type { ConversationMessage } from './deterministic/deterministicPipeline';
import {
  tierPolicyEngine,
  type PolicyCheckResult,
  type StructuredLimitPayload,
  type TierActorContext,
  type TierPolicyEngine,
} from './tiers/tierPolicyEngine';
import type { UnifiedLlmClient, LlmAttachmentInput } from './llm';
import type { SpiderCrawlEngine } from './scraper';
import type {
  AcademicPaperConfig,
  AgentPendingConfirmation,
  OrchestrationLiveState,
} from './promptEngine';
import {
  runSymphonyMode,
  type SymphonyRunResult,
} from './modes/symphonyMode';
import {
  runAutonomousAgentMode,
  type AutonomousAgentResult,
} from './modes/autonomousAgentMode';
import {
  runAcademicPaperMode,
  type AcademicPaperRunResult,
} from './modes/academicPaperMode';

export type SpecializedModeId =
  | 'symphony-orchestrator'
  | 'autonomous-agent'
  | 'academic-writer';

export interface OrchestratorRunRequest {
  mode: SpecializedModeId;
  prompt: string;
  systemPrompt?: string;
  history?: ConversationMessage[];
  attachments?: LlmAttachmentInput[];
  actor: TierActorContext;
  authBearerToken?: string;
  language?: 'en' | 'fa';
  academicConfig?: AcademicPaperConfig;
  resumeJobId?: string;
  /** Bound ONLY to explicit user Stop button. Never a timer. */
  signal?: AbortSignal;
  onStateChange?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunk: string) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  onRequestConfirmation?: (
    payload: AgentPendingConfirmation
  ) => Promise<boolean>;
}

export interface OrchestratorRunResponse {
  ok: boolean;
  mode: SpecializedModeId;
  jobId: string;
  finalText: string;
  state?: OrchestrationLiveState;
  stoppedByUser: boolean;
  blockedByTier?: StructuredLimitPayload;
  tokensSaved: number;
  elapsedMs: number;
  rawResult?: SymphonyRunResult | AutonomousAgentResult | AcademicPaperRunResult;
}

export class UnifiedOrchestrator {
  private readonly policyEngine: TierPolicyEngine;
  private readonly stateStore: PipelineStateStore;
  private readonly llm?: UnifiedLlmClient;
  private readonly spider?: SpiderCrawlEngine;

  constructor(deps?: {
    policyEngine?: TierPolicyEngine;
    stateStore?: PipelineStateStore;
    llm?: UnifiedLlmClient;
    spider?: SpiderCrawlEngine;
  }) {
    this.policyEngine = deps?.policyEngine ?? tierPolicyEngine;
    this.stateStore = deps?.stateStore ?? pipelineStateStore;
    this.llm = deps?.llm;
    this.spider = deps?.spider;
  }

  /**
   * Checks tier eligibility for any orchestration mode (Smart, Symphony,
   * Autonomous Agent, Academic Paper Writer) deterministically at 0 tokens.
   */
  checkModeEligibility(
    actor: TierActorContext,
    modeId: string
  ): PolicyCheckResult {
    return this.policyEngine.checkModelAccess(actor, modeId);
  }

  async listResumableJobs(
    mode?: SpecializedModeId
  ): Promise<PipelineCheckpointRecord[]> {
    const all = await this.stateStore.listAllCheckpoints();
    return all.filter((rec) => {
      const modeMatches = mode
        ? rec.mode === mode
        : rec.mode === 'symphony-orchestrator' ||
          rec.mode === 'autonomous-agent' ||
          rec.mode === 'academic-writer';
      return (
        modeMatches &&
        (rec.status === 'running' ||
          rec.status === 'paused' ||
          rec.status === 'interrupted' ||
          rec.status === 'cancelled' ||
          rec.status === 'failed')
      );
    });
  }

  async runMode(request: OrchestratorRunRequest): Promise<OrchestratorRunResponse> {
    const startedAt = Date.now();
    const eligibility = this.checkModeEligibility(request.actor, request.mode);
    if (!eligibility.allowed) {
      return {
        ok: false,
        mode: request.mode,
        jobId: request.resumeJobId || '',
        finalText: '',
        stoppedByUser: false,
        blockedByTier: eligibility,
        tokensSaved: 0,
        elapsedMs: Date.now() - startedAt,
      };
    }

    const injectedDeps = {
      ...(this.llm ? { llm: this.llm } : {}),
      stateStore: this.stateStore,
      ...(this.spider ? { spider: this.spider } : {}),
    };

    if (request.mode === 'symphony-orchestrator') {
      const res = await runSymphonyMode({
        prompt: request.prompt,
        systemPrompt: request.systemPrompt,
        history: request.history,
        attachments: request.attachments,
        actor: request.actor,
        authBearerToken: request.authBearerToken,
        language: request.language,
        resumeJobId: request.resumeJobId,
        signal: request.signal,
        onStateChange: request.onStateChange,
        onDelta: request.onDelta,
        onHeartbeat: request.onHeartbeat,
        deps: injectedDeps,
      });
      return {
        ok: res.ok,
        mode: request.mode,
        jobId: res.jobId,
        finalText: res.finalText,
        state: res.state,
        stoppedByUser: res.stoppedByUser,
        tokensSaved: res.tokensSaved,
        elapsedMs: res.elapsedMs,
        rawResult: res,
      };
    }

    if (request.mode === 'autonomous-agent') {
      const res = await runAutonomousAgentMode({
        prompt: request.prompt,
        systemPrompt: request.systemPrompt,
        history: request.history,
        attachments: request.attachments,
        actor: request.actor,
        authBearerToken: request.authBearerToken,
        language: request.language,
        resumeJobId: request.resumeJobId,
        signal: request.signal,
        onRequestConfirmation: request.onRequestConfirmation,
        onStateChange: request.onStateChange,
        onDelta: request.onDelta,
        onHeartbeat: request.onHeartbeat,
        deps: injectedDeps,
      });
      return {
        ok: res.ok,
        mode: request.mode,
        jobId: res.jobId,
        finalText: res.finalText,
        state: res.state,
        stoppedByUser: res.stoppedByUser,
        tokensSaved: res.tokensSaved,
        elapsedMs: res.elapsedMs,
        rawResult: res,
      };
    }

    const res = await runAcademicPaperMode({
      prompt: request.prompt,
      systemPrompt: request.systemPrompt,
      config: request.academicConfig ?? {
        format: 'ieee',
        language: request.language ?? 'en',
        output: 'markdown_latex',
      },
      history: request.history,
      actor: request.actor,
      authBearerToken: request.authBearerToken,
      resumeJobId: request.resumeJobId,
      signal: request.signal,
      onStateChange: request.onStateChange,
      onDelta: request.onDelta,
      onHeartbeat: request.onHeartbeat,
      deps: injectedDeps,
    });
    return {
      ok: res.ok,
      mode: request.mode,
      jobId: res.jobId,
      finalText: res.manuscriptMarkdown,
      state: res.state,
      stoppedByUser: res.stoppedByUser,
      tokensSaved: res.tokensSaved,
      elapsedMs: res.elapsedMs,
      rawResult: res,
    };
  }
}

export const orchestrator = new UnifiedOrchestrator();
