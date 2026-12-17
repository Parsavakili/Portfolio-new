import type { OrchestrationLiveState } from '../promptEngine';

export interface ResumableConversationMessage {
  role: 'user' | 'assistant';
  text: string;
  orchestrationData?: Pick<OrchestrationLiveState, 'jobId' | 'mode'>;
}

export interface OrchestrationResumeTarget {
  mode: OrchestrationLiveState['mode'];
  prompt: string;
}

/** Restores prompt metadata for checkpoint buttons after a saved chat is reloaded. */
export function buildOrchestrationResumeTargets(
  messages: readonly ResumableConversationMessage[]
): Record<string, OrchestrationResumeTarget> {
  const targets: Record<string, OrchestrationResumeTarget> = {};
  messages.forEach((message, index) => {
    const state = message.orchestrationData;
    if (!state?.jobId || !state.mode) return;
    const priorUserMessage = messages
      .slice(0, index)
      .reverse()
      .find((item) => item.role === 'user');
    if (!priorUserMessage) return;
    targets[state.jobId] = { mode: state.mode, prompt: priorUserMessage.text };
  });
  return targets;
}
