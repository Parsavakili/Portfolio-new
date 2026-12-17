export interface AiNetworkDiagnostic {
  internalModelId: string;
  provider: string;
  apiKeySlot: string;
  endpoint: string;
  stage: string;
  failingLayer: string;
  httpStatus: number | null;
  elapsedSeconds: number;
  upstreamError: string;
  fallbackUsed: boolean;
}

export type AiDiagnosticInput = Partial<AiNetworkDiagnostic> & {
  internalModelId?: string;
  error?: unknown;
};

function sanitizeDiagnosticText(value: unknown): string {
  return String(value ?? 'Unknown provider failure')
    .replace(/Bearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-google-key]')
    .replace(/(?:api[_-]?key|token)=?[^\s&]+/gi, 'apiKey=[redacted]')
    .slice(0, 800);
}

function errorMessage(error: unknown): string {
  return sanitizeDiagnosticText(error instanceof Error ? error.message : error);
}

export function createAiNetworkDiagnostic(input: AiDiagnosticInput): AiNetworkDiagnostic {
  const status = typeof input.httpStatus === 'number' && Number.isFinite(input.httpStatus)
    ? input.httpStatus
    : (() => {
        const match = errorMessage(input.error).match(/\b(?:HTTP[_ ]?)(\d{3})\b/i);
        return match ? Number(match[1]) : null;
      })();
  return {
    internalModelId: input.internalModelId || 'unknown',
    provider: input.provider || 'unknown',
    apiKeySlot: input.apiKeySlot || 'unknown',
    endpoint: input.endpoint || 'unknown',
    stage: input.stage || 'request',
    failingLayer: input.failingLayer || 'network',
    httpStatus: status,
    elapsedSeconds: typeof input.elapsedSeconds === 'number' && Number.isFinite(input.elapsedSeconds)
      ? Math.max(0, input.elapsedSeconds)
      : 0,
    upstreamError: sanitizeDiagnosticText(input.upstreamError || errorMessage(input.error)),
    fallbackUsed: Boolean(input.fallbackUsed),
  };
}


/** Lightweight, dependency-free transient-network classifier used by storage/auth fallbacks. */
export function isTransientNetworkError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code === 'unavailable' || code === 'auth/network-request-failed' ||
    message.includes('network-request-failed') || message.includes('failed to fetch') ||
    message.includes('networkerror');
}
