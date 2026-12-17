/**
 * Await provider work without imposing a wall-clock deadline. The only early
 * cancellation path is an explicit AbortSignal supplied by the request owner
 * (manual Stop or a disconnected response socket).
 */
export function awaitWithManualAbort<T>(
  operation: Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (!signal) return operation;
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new Error('Request aborted by caller'));
  }

  return new Promise<T>((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      cleanup();
      reject(signal.reason ?? new Error('Request aborted by caller'));
    };

    signal.addEventListener('abort', onAbort, { once: true });
    operation.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      }
    );
  });
}
