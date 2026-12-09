import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('networkerror') ||
    msg.includes('load failed')
  );
}

/**
 * Wraps React.lazy with automatic exponential-backoff retries for transient
 * network hiccups or dev-server restarts while fetching dynamic ES modules.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 3,
  baseDelayMs = 450
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (error) {
        lastError = error;
        if (!isChunkLoadError(error) || attempt === retries) {
          throw error;
        }
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    }
    throw lastError;
  });
}
