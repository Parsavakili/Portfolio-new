import {
  getTrackedClientsSnapshot,
  type TrackedClientSummary,
} from './rateLimiter';

export function taResolveRenderUrl(
  env: Record<string, string | undefined> = process.env
): string {
  const raw = (env.VITE_LONG_AI_API_URL || env.LONG_AI_API_URL || '').trim();
  if (!raw) return '';
  const trimmed = raw.replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

export function getTopTrackedClientsSafe(limit = 40): TrackedClientSummary[] {
  return getTrackedClientsSnapshot(limit);
}
