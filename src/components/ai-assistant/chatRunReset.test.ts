import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resetActiveChatRun } from './chatRunReset';

describe('resetActiveChatRun (New Chat mid-stream)', () => {
  it('aborts, supersedes the old run, cancels remote job and resets UI to idle', () => {
    const controller = new AbortController();
    const recovery = new AbortController();
    const calls: string[] = [];
    const activeRequestAbortRef = { current: controller as AbortController | null };
    const recoveryAbortRef = { current: recovery as AbortController | null };
    const activeJobRef = {
      current: { jobId: 'job-1', resumeToken: 'tok-1234567890abcdef', backendBaseUrl: 'https://r', assistantMessageId: 'm1' } as {
        jobId: string; resumeToken?: string; backendBaseUrl: string; assistantMessageId: string;
      } | null,
    };
    const isSubmittingRef = { current: true };
    const runGenerationRef = { current: 0 };

    resetActiveChatRun({
      activeRequestAbortRef, recoveryAbortRef, activeJobRef, isSubmittingRef, runGenerationRef,
      removePendingJob: (id) => calls.push(`rm:${id}`),
      cancelRemoteJob: (j) => calls.push(`cancel:${j.jobId}`),
      resetUi: () => calls.push('ui-idle'),
    });

    assert.equal(controller.signal.aborted, true);
    assert.equal(recovery.signal.aborted, true);
    // old run's `finally` compares activeRequestAbortRef.current === its controller -> now false => ignored
    assert.equal(activeRequestAbortRef.current, null);
    assert.equal(activeJobRef.current, null);
    assert.equal(isSubmittingRef.current, false);
    assert.equal(runGenerationRef.current, 1);
    assert.deepEqual(calls, ['rm:job-1', 'rm:m1', 'cancel:job-1', 'ui-idle']);
  });

  it('is a safe idle reset when nothing is streaming', () => {
    const calls: string[] = [];
    resetActiveChatRun({
      activeRequestAbortRef: { current: null },
      recoveryAbortRef: { current: null },
      activeJobRef: { current: null },
      isSubmittingRef: { current: false },
      runGenerationRef: { current: 5 },
      removePendingJob: () => calls.push('rm'),
      cancelRemoteJob: () => calls.push('cancel'),
      resetUi: () => calls.push('ui-idle'),
    });
    assert.deepEqual(calls, ['ui-idle']);
  });
});
