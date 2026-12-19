/**
 * Pure helper used by "New Chat" / "Clear Chat" to hard-reset any in-flight reply.
 * Detaches the active run first (so late chunks and the old `finally` are ignored
 * as "superseded"), aborts transports, fires idempotent remote cancel, then resets
 * every loading indicator to idle.
 */
export interface ActiveJobSnapshot {
  jobId: string;
  resumeToken?: string;
  backendBaseUrl: string;
  assistantMessageId: string;
}

export interface ChatRunResetDeps {
  activeRequestAbortRef: { current: AbortController | null };
  recoveryAbortRef: { current: AbortController | null };
  activeJobRef: { current: ActiveJobSnapshot | null };
  isSubmittingRef: { current: boolean };
  runGenerationRef: { current: number };
  removePendingJob: (id: string) => void;
  cancelRemoteJob: (job: { backendBaseUrl: string; jobId: string; resumeToken: string }) => void;
  resetUi: () => void;
}

export function resetActiveChatRun(deps: ChatRunResetDeps): void {
  deps.runGenerationRef.current += 1;
  const request = deps.activeRequestAbortRef.current;
  const recovery = deps.recoveryAbortRef.current;
  deps.activeRequestAbortRef.current = null;
  deps.recoveryAbortRef.current = null;
  const job = deps.activeJobRef.current;
  deps.activeJobRef.current = null;
  deps.isSubmittingRef.current = false;

  try {
    request?.abort();
    recovery?.abort();
  } catch {
    // aborting an already-finished controller is harmless
  }

  if (job) {
    deps.removePendingJob(job.jobId);
    deps.removePendingJob(job.assistantMessageId);
    if (job.resumeToken) {
      deps.cancelRemoteJob({
        backendBaseUrl: job.backendBaseUrl,
        jobId: job.jobId,
        resumeToken: job.resumeToken,
      });
    }
  }
  deps.resetUi();
}
