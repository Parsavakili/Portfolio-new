import {
  BYOK_LLAMA_EXCLUDE_RE,
  BYOK_PROVIDER_META,
  DEFAULT_BYOK_CONFIG,
  type ByokConfig,
  type ByokProviderId,
} from './types';

export const BYOK_STORAGE_KEY = 'pv_byok_config_v1';

export interface ByokStorageAdapters {
  local?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  session?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

function getDefaultAdapters(): ByokStorageAdapters {
  if (typeof window === 'undefined') return { local: null, session: null };
  let local: Storage | null = null;
  let session: Storage | null = null;
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  return { local, session };
}

function isValidProvider(val: unknown): val is ByokProviderId {
  return val === 'gemini' || val === 'openrouter' || val === 'mistral';
}

export function normalizeByokConfig(raw: unknown): ByokConfig {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const provider: ByokProviderId = isValidProvider(rec.provider) ? rec.provider : 'gemini';
  const rawModel = typeof rec.modelId === 'string' ? rec.modelId.trim() : '';
  const modelId =
    rawModel && !BYOK_LLAMA_EXCLUDE_RE.test(rawModel)
      ? rawModel
      : BYOK_PROVIDER_META[provider].defaultModel;
  const apiKey = typeof rec.apiKey === 'string' ? rec.apiKey.trim() : '';
  return {
    enabled: Boolean(rec.enabled),
    provider,
    apiKey,
    modelId,
    sessionOnly: Boolean(rec.sessionOnly),
  };
}

export function loadByokConfig(adapters?: ByokStorageAdapters): ByokConfig {
  const { local, session } = adapters ?? getDefaultAdapters();
  try {
    const sessRaw = session?.getItem(BYOK_STORAGE_KEY);
    if (sessRaw) {
      return normalizeByokConfig({ ...JSON.parse(sessRaw), sessionOnly: true });
    }
  } catch {
    // ignore malformed session payload
  }
  try {
    const locRaw = local?.getItem(BYOK_STORAGE_KEY);
    if (locRaw) {
      return normalizeByokConfig({ ...JSON.parse(locRaw), sessionOnly: false });
    }
  } catch {
    // ignore malformed local payload
  }
  return { ...DEFAULT_BYOK_CONFIG };
}

export function saveByokConfig(
  config: ByokConfig,
  adapters?: ByokStorageAdapters
): ByokConfig {
  const normalized = normalizeByokConfig(config);
  const { local, session } = adapters ?? getDefaultAdapters();
  const serialized = JSON.stringify(normalized);
  try {
    if (normalized.sessionOnly) {
      session?.setItem(BYOK_STORAGE_KEY, serialized);
      local?.removeItem(BYOK_STORAGE_KEY);
    } else {
      local?.setItem(BYOK_STORAGE_KEY, serialized);
      session?.removeItem(BYOK_STORAGE_KEY);
    }
  } catch {
    // ignore quota/private-mode storage errors
  }
  return normalized;
}

export function clearByokKey(adapters?: ByokStorageAdapters): ByokConfig {
  const { local, session } = adapters ?? getDefaultAdapters();
  try {
    local?.removeItem(BYOK_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    session?.removeItem(BYOK_STORAGE_KEY);
  } catch {
    // ignore
  }
  return { ...DEFAULT_BYOK_CONFIG };
}

export function maskByokKey(apiKey: string): string {
  const clean = apiKey.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••';
  const prefixLen = clean.startsWith('sk-or-') ? 6 : 4;
  return `${clean.slice(0, prefixLen)}•••••${clean.slice(-4)}`;
}

export function isByokActive(config: ByokConfig | null | undefined): boolean {
  if (!config) return false;
  return (
    config.enabled &&
    config.apiKey.trim().length >= 8 &&
    config.modelId.trim().length > 0 &&
    !BYOK_LLAMA_EXCLUDE_RE.test(config.modelId)
  );
}
