import { awaitWithManualAbort } from './patientAbort';
import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Guards the rule that broke production: no request may wait forever on the
 * Firestore warm-up. When it did, the middleware never called `next()`, the
 * invocation was killed by the platform, and the browser received an opaque
 * `500 FUNCTION_INVOCATION_FAILED` with no body.
 *
 * `withDeadline` mirrors the helper in api/index.ts. It is duplicated rather
 * than imported because importing api/index.ts would construct the whole
 * Express app (and touch the network) as a side effect.
 */
function withDeadline<T>(
  promise: Promise<T>,
  ms: number
): Promise<{ timedOut: true } | { timedOut: false; value: T }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<{ timedOut: true }>((resolve) => {
    timer = setTimeout(() => resolve({ timedOut: true }), ms);
  });
  const settled = promise.then(
    (value) => ({ timedOut: false as const, value }),
    () => ({ timedOut: true as const })
  );
  return Promise.race([settled, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<{ timedOut: true } | { timedOut: false; value: T }>;
}

test('a promise that never settles still returns control', async () => {
  const started = Date.now();
  const result = await withDeadline(new Promise<string>(() => {}), 120);
  const elapsed = Date.now() - started;
  assert.equal(result.timedOut, true);
  assert.ok(elapsed >= 110, `returned too early (${elapsed}ms)`);
  assert.ok(elapsed < 1500, `deadline was not honoured (${elapsed}ms)`);
});

test('a fast promise resolves with its value and no delay', async () => {
  const started = Date.now();
  const result = await withDeadline(Promise.resolve('settings'), 5000);
  assert.equal(result.timedOut, false);
  if (!result.timedOut) assert.equal(result.value, 'settings');
  assert.ok(Date.now() - started < 500, 'should not wait for the deadline');
});

test('a rejection is treated as a timeout, never an unhandled throw', async () => {
  const result = await withDeadline(Promise.reject(new Error('boom')), 500);
  assert.equal(result.timedOut, true);
});

test('a slow promise slower than the deadline is abandoned', async () => {
  const slow = new Promise<string>((resolve) =>
    setTimeout(() => resolve('too late'), 400)
  );
  const result = await withDeadline(slow, 80);
  assert.equal(result.timedOut, true);
});

test('the race does not keep the process alive after it settles', async () => {
  // If the timer were not cleared, the test runner would hang for the full
  // deadline on every call. A 30s deadline completing instantly proves it.
  const started = Date.now();
  await withDeadline(Promise.resolve(1), 30_000);
  assert.ok(Date.now() - started < 1000);
});


test('patient provider work remains pending past ordinary first-token windows', async () => {
  let finished = false;
  const operation = new Promise<string>((resolve) => {
    setTimeout(() => {
      finished = true;
      resolve('late token');
    }, 80);
  });
  const controller = new AbortController();
  const result = await awaitWithManualAbort(operation, controller.signal);
  assert.equal(result, 'late token');
  assert.equal(finished, true);
  assert.equal(controller.signal.aborted, false);
});

test('patient provider work is cancelled only when the external signal aborts', async () => {
  const controller = new AbortController();
  const operation = new Promise<string>(() => {});
  const waiting = awaitWithManualAbort(operation, controller.signal);
  controller.abort(new Error('manual stop'));
  await assert.rejects(waiting, /manual stop/);
  assert.equal(controller.signal.aborted, true);
});

test('patient stream iteration stays pending until an explicit abort signal cancels the socket', async () => {
  const controller = new AbortController();
  let streamCancelled = false;
  const pendingNext = new Promise<IteratorResult<string>>((_resolve, reject) => {
    controller.signal.addEventListener('abort', () => {
      streamCancelled = true;
      reject(new Error('stream socket aborted'));
    }, { once: true });
  });
  const pendingRead = awaitWithManualAbort(pendingNext, controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(streamCancelled, false, 'silent thinking must not cancel a live stream');
  controller.abort(new Error('client disconnected'));
  await assert.rejects(pendingRead, /client disconnected/);
  await Promise.resolve();
  assert.equal(streamCancelled, true);
});
