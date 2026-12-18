export type ProviderBreakerSlotId =
  | 'gemini'
  | 'nvidia:primary'
  | 'nvidia:secondary'
  | 'orcarouter'
  | 'cloudflare';

export type ProviderBreakerState = 'closed' | 'open' | 'half-open';

export interface ProviderBreakerSnapshot {
  slotId: ProviderBreakerSlotId;
  label: string;
  state: ProviderBreakerState;
  consecutiveFailures: number;
  failuresInWindow: number;
  totalSuccesses: number;
  totalFailures: number;
  totalTrips: number;
  cooldownRemainingSec: number;
  lastFailureReason: string | null;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
}

interface ProviderBreakerRecord {
  slotId: ProviderBreakerSlotId;
  label: string;
  state: ProviderBreakerState;
  consecutiveFailures: number;
  failureTimestamps: number[];
  openedUntilMs: number;
  totalSuccesses: number;
  totalFailures: number;
  totalTrips: number;
  lastFailureReason: string | null;
  lastFailureAt: number | null;
  lastSuccessAt: number | null;
}

export const PROVIDER_BREAKER_FAILURE_THRESHOLD = 3;
export const PROVIDER_BREAKER_WINDOW_MS = 60_000;
export const PROVIDER_BREAKER_COOLDOWN_MS = 30_000;

const PB_SLOT_LABELS: Record<ProviderBreakerSlotId, string> = {
  gemini: 'Gemini API',
  'nvidia:primary': 'NVIDIA NIM (Primary)',
  'nvidia:secondary': 'NVIDIA NIM (Secondary)',
  orcarouter: 'OrcaRouter',
  cloudflare: 'Cloudflare Workers AI',
};

const pbSlots = new Map<ProviderBreakerSlotId, ProviderBreakerRecord>();

function pbGetOrCreate(slotId: ProviderBreakerSlotId): ProviderBreakerRecord {
  let rec = pbSlots.get(slotId);
  if (!rec) {
    rec = {
      slotId,
      label: PB_SLOT_LABELS[slotId] ?? slotId,
      state: 'closed',
      consecutiveFailures: 0,
      failureTimestamps: [],
      openedUntilMs: 0,
      totalSuccesses: 0,
      totalFailures: 0,
      totalTrips: 0,
      lastFailureReason: null,
      lastFailureAt: null,
      lastSuccessAt: null,
    };
    pbSlots.set(slotId, rec);
  }
  return rec;
}

function pbSanitizeFailureReason(raw: unknown): string {
  const msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : String(raw ?? 'upstream_error');
  return msg
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
    .replace(/accounts\/[a-zA-Z0-9_-]{8,64}\//gi, 'accounts/[redacted]/')
    .replace(/nvapi-[A-Za-z0-9_-]{6,}/gi, '[redacted-key]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[redacted-key]')
    .slice(0, 180);
}

export function mapNvidiaLabelToBreakerSlot(
  label: string
): ProviderBreakerSlotId {
  return label === 'chatbothelper' || label === 'secondary'
    ? 'nvidia:secondary'
    : 'nvidia:primary';
}

export function isProviderCircuitBreakerFailure(errOrStatus: unknown): boolean {
  if (typeof errOrStatus === 'number') {
    return errOrStatus === 429 || errOrStatus === 503 || errOrStatus === 502 || errOrStatus === 504;
  }
  if (errOrStatus && typeof errOrStatus === 'object') {
    const status = Number((errOrStatus as { status?: unknown; httpStatus?: unknown }).status ?? (errOrStatus as { httpStatus?: unknown }).httpStatus ?? 0);
    if (status === 429 || status === 503 || status === 502 || status === 504) {
      return true;
    }
  }
  const msg =
    errOrStatus instanceof Error
      ? errOrStatus.message
      : String(errOrStatus ?? '');
  return (
    /\b(?:429|502|503|504)\b/.test(msg) ||
    /rate[- ]?limit|too many requests|resource_exhausted|overloaded|temporarily unavailable|timeout|timed out|etimedout|econnreset|fetch failed/i.test(
      msg
    )
  );
}

export function canAttemptProviderSlot(
  slotId: ProviderBreakerSlotId,
  nowMs: number = Date.now()
): boolean {
  const rec = pbGetOrCreate(slotId);
  if (rec.state === 'closed') return true;
  if (rec.state === 'open') {
    if (nowMs >= rec.openedUntilMs) {
      rec.state = 'half-open';
      return true;
    }
    return false;
  }
  // half-open allows probe
  return true;
}

export function recordProviderSlotSuccess(
  slotId: ProviderBreakerSlotId,
  nowMs: number = Date.now()
): void {
  const rec = pbGetOrCreate(slotId);
  rec.state = 'closed';
  rec.consecutiveFailures = 0;
  rec.failureTimestamps = [];
  rec.openedUntilMs = 0;
  rec.totalSuccesses += 1;
  rec.lastSuccessAt = nowMs;
}

export function recordProviderSlotFailure(
  slotId: ProviderBreakerSlotId,
  reason: unknown,
  nowMs: number = Date.now()
): ProviderBreakerState {
  const rec = pbGetOrCreate(slotId);
  const cutoff = nowMs - PROVIDER_BREAKER_WINDOW_MS;
  rec.failureTimestamps = rec.failureTimestamps.filter((ts) => ts > cutoff);
  rec.failureTimestamps.push(nowMs);
  rec.consecutiveFailures += 1;
  rec.totalFailures += 1;
  rec.lastFailureReason = pbSanitizeFailureReason(reason);
  rec.lastFailureAt = nowMs;

  if (
    rec.state === 'half-open' ||
    (rec.consecutiveFailures >= PROVIDER_BREAKER_FAILURE_THRESHOLD &&
      rec.failureTimestamps.length >= PROVIDER_BREAKER_FAILURE_THRESHOLD)
  ) {
    rec.state = 'open';
    rec.openedUntilMs = nowMs + PROVIDER_BREAKER_COOLDOWN_MS;
    rec.totalTrips += 1;
  }

  return rec.state;
}

export function getProviderBreakerSnapshots(
  nowMs: number = Date.now()
): ProviderBreakerSnapshot[] {
  const orderedSlots: ProviderBreakerSlotId[] = [
    'gemini',
    'nvidia:primary',
    'nvidia:secondary',
    'orcarouter',
    'cloudflare',
  ];
  const cutoff = nowMs - PROVIDER_BREAKER_WINDOW_MS;

  return orderedSlots.map((slotId) => {
    const rec = pbGetOrCreate(slotId);
    rec.failureTimestamps = rec.failureTimestamps.filter((ts) => ts > cutoff);

    let effectiveState: ProviderBreakerState = rec.state;
    let cooldownRemainingSec = 0;
    if (rec.state === 'open') {
      if (nowMs >= rec.openedUntilMs) {
        effectiveState = 'half-open';
      } else {
        cooldownRemainingSec = Math.max(
          1,
          Math.ceil((rec.openedUntilMs - nowMs) / 1000)
        );
      }
    }

    return {
      slotId: rec.slotId,
      label: rec.label,
      state: effectiveState,
      consecutiveFailures: rec.consecutiveFailures,
      failuresInWindow: rec.failureTimestamps.length,
      totalSuccesses: rec.totalSuccesses,
      totalFailures: rec.totalFailures,
      totalTrips: rec.totalTrips,
      cooldownRemainingSec,
      lastFailureReason: rec.lastFailureReason,
      lastFailureAt: rec.lastFailureAt ? new Date(rec.lastFailureAt).toISOString() : null,
      lastSuccessAt: rec.lastSuccessAt ? new Date(rec.lastSuccessAt).toISOString() : null,
    };
  });
}

export function resetProviderBreakersForTests(): void {
  pbSlots.clear();
}
