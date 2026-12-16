import { useCallback, useEffect, useRef, useState } from 'react';

export function formatElapsedMmSs(elapsedMs: number): string {
  const safeSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatElapsedBadge(elapsedMs: number): string {
  return `⏱️ ${formatElapsedMmSs(elapsedMs)}`;
}

export interface UseElapsedTimerOptions {
  active: boolean;
  /** Optional externally tracked start timestamp (e.g. from checkpoint resume). */
  startedAtMs?: number | null;
  /** UI refresh cadence in ms (default 250ms for crisp MM:SS transitions). */
  tickMs?: number;
}

export interface UseElapsedTimerResult {
  elapsedMs: number;
  formatted: string;
  badge: string;
  reset: () => void;
}

/**
 * Reusable React hook supplying a live `⏱️ MM:SS` elapsed timer for any
 * running LLM model, orchestrator stage, crawler, or tool execution.
 */
export function useElapsedTimer({
  active,
  startedAtMs = null,
  tickMs = 250,
}: UseElapsedTimerOptions): UseElapsedTimerResult {
  const anchorRef = useRef<number>(startedAtMs ?? Date.now());
  const [elapsedMs, setElapsedMs] = useState<number>(() =>
    active && startedAtMs !== null ? Math.max(0, Date.now() - startedAtMs) : 0
  );

  useEffect(() => {
    if (!active) return;
    anchorRef.current = startedAtMs ?? Date.now();
    setElapsedMs(Math.max(0, Date.now() - anchorRef.current));

    const interval = setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - anchorRef.current));
    }, Math.max(100, tickMs));

    return () => {
      clearInterval(interval);
    };
  }, [active, startedAtMs, tickMs]);

  const reset = useCallback(() => {
    anchorRef.current = Date.now();
    setElapsedMs(0);
  }, []);

  const formatted = formatElapsedMmSs(elapsedMs);
  return {
    elapsedMs,
    formatted,
    badge: `⏱️ ${formatted}`,
    reset,
  };
}
