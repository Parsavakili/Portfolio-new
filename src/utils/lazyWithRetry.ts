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

const STALE_RELOAD_KEY = 'pv-stale-bundle-reload-at';
const STALE_RELOAD_COOLDOWN_MS = 10_000;

export function isStaleBundleError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('invalid hook call') ||
    msg.includes("reading 'usestate'") ||
    msg.includes("reading 'useeffect'") ||
    msg.includes("reading 'useref'") ||
    msg.includes("reading 'usecontext'") ||
    msg.includes("reading 'usememo'") ||
    msg.includes("reading 'usecallback'") ||
    msg.includes('reactcurrentdispatcher') ||
    msg.includes('cannot read properties of null (reading \'use')
  );
}

/**
 * Triggers a single guarded page reload when a stale browser tab encounters
 * mismatched React/Vite chunk hashes after a server restart or fresh deploy.
 * Returns true if a reload was initiated.
 */
export function tryReloadForStaleBundle(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastReloadRaw = window.sessionStorage.getItem(STALE_RELOAD_KEY);
    const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
    const now = Date.now();
    if (Number.isFinite(lastReload) && now - lastReload < STALE_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(STALE_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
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
          if (isChunkLoadError(error) && tryReloadForStaleBundle()) {
            // Keep Suspense pending while the browser reloads cleanly
            return await new Promise<never>(() => {});
          }
          throw error;
        }
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    }
    throw lastError;
  });
}
