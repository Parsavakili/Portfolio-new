import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PENDING_CHAT_JOB_STORAGE_KEY,
  PENDING_CHAT_JOB_TTL_MS,
  buildChatJobUrl,
  buildMessagePatchFromJobSnapshot,
  cancelRemoteChatJob,
  generateClientJobId,
  isLikelyBackgroundDisconnectError,
  isPendingChatJobExpired,
  loadPendingChatJobs,
  pollRemoteChatJob,
  removePendingChatJob,
  savePendingChatJob,
  updatePendingChatJob,
  type StorageLike,
} from './pendingChatJob';

function createMemoryStorage(): StorageLike & { rawMap: Map<string, string> } {
  const rawMap = new Map<string, string>();
  return {
    rawMap,
    getItem(key: string) {
      return rawMap.has(key) ? rawMap.get(key)! : null;
    },
    setItem(key: string, value: string) {
      rawMap.set(key, value);
    },
    removeItem(key: string) {
      rawMap.delete(key);
    },
  };
}

describe('pendingChatJob — 10-minute frontend recovery & background disconnect handling', () => {
  it('enforces 600,000 ms (10-minute) expiration and prunes stale pending jobs automatically', () => {
    assert.equal(PENDING_CHAT_JOB_TTL_MS, 600_000);
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    const id = generateClientJobId();
    assert.match(id, /^[A-Za-z0-9_-]{4,80}$/);

    savePendingChatJob(
      {
        jobId: id,
        resumeToken: 'tok_abc123',
        conversationId: 'conv-1',
        userMessageId: 'u-1',
        userMessageText: 'Explain Maxwell equations',
        assistantMessageId: 'ai-1',
        backendBaseUrl: 'https://render-ai.example.com',
        startedAt: t0,
        updatedAt: t0,
      },
      storage,
      t0
    );

    // Still active at 9m 59s
    assert.equal(isPendingChatJobExpired({ startedAt: t0, updatedAt: t0 }, t0 + 599_000), false);
    const withinWindow = loadPendingChatJobs(storage, t0 + 599_000);
    assert.equal(withinWindow.active.length, 1);
    assert.equal(withinWindow.expired.length, 0);
    assert.equal(withinWindow.active[0].resumeToken, 'tok_abc123');

    // Update token & jobId seamlessly
    const updated = updatePendingChatJob(
      id,
      { nextJobId: 'server_job_99', resumeToken: 'tok_updated' },
      storage,
      t0 + 10_000
    );
    assert.equal(updated?.jobId, 'server_job_99');
    assert.equal(updated?.resumeToken, 'tok_updated');

    // Expired at 10m + 1ms -> discarded from storage and returned in expired list
    const afterExpiry = loadPendingChatJobs(storage, t0 + PENDING_CHAT_JOB_TTL_MS + 1);
    assert.equal(afterExpiry.active.length, 0);
    assert.equal(afterExpiry.expired.length, 1);
    assert.equal(afterExpiry.expired[0].jobId, 'server_job_99');
    assert.equal(storage.getItem(PENDING_CHAT_JOB_STORAGE_KEY), null);
  });

  it('classifies passive background disconnects separately from explicit user Stop', () => {
    assert.equal(
      isLikelyBackgroundDisconnectError(new TypeError('Failed to fetch'), false, false),
      true
    );
    assert.equal(
      isLikelyBackgroundDisconnectError(new Error('Load failed'), false, false),
      true
    );
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    assert.equal(isLikelyBackgroundDisconnectError(abortErr, false, false), true);
    assert.equal(
      isLikelyBackgroundDisconnectError(new Error('anything while hidden'), false, true),
      true
    );

    // Explicit user stop MUST NEVER be treated as a background disconnect
    assert.equal(isLikelyBackgroundDisconnectError(abortErr, true, false), false);
    assert.equal(
      isLikelyBackgroundDisconnectError(new TypeError('Failed to fetch'), true, true),
      false
    );
  });

  it('polls remote job endpoint with X-Chat-Resume-Token, maps completed snapshot, and sends explicit cancel', async () => {
    const calls: Array<{ url: string; method: string; token: string | null }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        method: init?.method ?? 'GET',
        token: headers.get('X-Chat-Resume-Token'),
      });
      if (url.endsWith('/cancel')) {
        return new Response(
          JSON.stringify({ ok: true, jobId: 'job_42', status: 'cancelled' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          jobId: 'job_42',
          status: 'done',
          content: 'Recovered background answer',
          thinking: 'Step-by-step reasoning',
          metadata: {
            intent: 'scientific',
            model: 'gemini-3.5-flash',
            debugMeta: { status: 'ok', intent: 'scientific' },
          },
          error: null,
          updatedAt: Date.now(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    assert.equal(
      buildChatJobUrl('https://render-ai.example.com/', 'job_42'),
      'https://render-ai.example.com/api/chat/jobs/job_42'
    );
    assert.equal(buildChatJobUrl('', 'job_42', '/cancel'), '/api/chat/jobs/job_42/cancel');

    const polled = await pollRemoteChatJob({
      backendBaseUrl: 'https://render-ai.example.com',
      jobId: 'job_42',
      resumeToken: 'secret_resume_tok',
      fetchImpl: mockFetch,
    });
    assert.equal(polled.ok, true);
    if (polled.ok) {
      const patch = buildMessagePatchFromJobSnapshot(polled.snapshot, false);
      assert.equal(patch.text, 'Recovered background answer');
      assert.equal(patch.isStreaming, false);
      assert.equal(patch.isSyncing, false);
      assert.equal(patch.isError, false);
      assert.equal(patch.intent, 'scientific');
      assert.equal(patch.debugMeta?.reasoningContent, 'Step-by-step reasoning');
    }

    const cancelled = await cancelRemoteChatJob({
      backendBaseUrl: 'https://render-ai.example.com',
      jobId: 'job_42',
      resumeToken: 'secret_resume_tok',
      fetchImpl: mockFetch,
    });
    assert.equal(cancelled, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].method, 'GET');
    assert.equal(calls[0].token, 'secret_resume_tok');
    assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].url, 'https://render-ai.example.com/api/chat/jobs/job_42/cancel');
    assert.equal(calls[1].token, 'secret_resume_tok');

    // Removal helper clears entry cleanly
    const storage = createMemoryStorage();
    savePendingChatJob(
      {
        jobId: 'job_42',
        resumeToken: 'secret_resume_tok',
        conversationId: 'conv-1',
        assistantMessageId: 'ai-42',
        backendBaseUrl: '',
        startedAt: Date.now(),
        updatedAt: Date.now(),
      },
      storage
    );
    removePendingChatJob('job_42', storage);
    assert.equal(loadPendingChatJobs(storage).active.length, 0);
  });
});
