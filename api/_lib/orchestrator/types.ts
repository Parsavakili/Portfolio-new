import type { GeminiContentMessage } from '../aiPromptOptimizer';
import type { NvidiaModelId } from '../modelConfig';
import type {
  OrchestrationLiveState,
  OrchestrationStepTrace,
} from '../promptEngine';
import type { ScrapedWebSource } from '../webScraper';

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

export function throwIfOrchestratorAborted(abortSignal?: AbortSignal): void {
  if (abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
}
