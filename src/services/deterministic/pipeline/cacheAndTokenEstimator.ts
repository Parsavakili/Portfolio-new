import type { CachedResponseEntry, ResponseCacheAdapter } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Token Estimation & Canonical Cache Store
// ─────────────────────────────────────────────────────────────────────────────

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  // Persian/Arabic characters carry ~1.8 chars/token; Latin carries ~3.8 chars/token.
  const persianChars = (text.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || [])
    .length;
  const nonPersianChars = Math.max(0, text.length - persianChars);
  return Math.max(1, Math.ceil(persianChars / 1.9 + nonPersianChars / 3.8));
}

export function normalizePromptCacheKey(prompt: string, scope = 'default'): string {
  const normalized = prompt
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[؟?!.,،؛:]+$/g, '');
  return `${scope}::${normalized}`;
}

const DEFAULT_CACHE_LS_KEY = 'parsa_ai_response_cache_v1';

export class MemoryResponseCacheAdapter implements ResponseCacheAdapter {
  public readonly name = 'memory';
  private readonly store = new Map<string, CachedResponseEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string): CachedResponseEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return { ...entry };
  }

  set(entry: CachedResponseEntry): void {
    if (this.store.size >= this.maxEntries && !this.store.has(entry.key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(entry.key, { ...entry });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

export class LocalStorageResponseCacheAdapter implements ResponseCacheAdapter {
  public readonly name = 'localStorage';
  private readonly storageKey: string;
  private readonly maxEntries: number;

  constructor(storageKey = DEFAULT_CACHE_LS_KEY, maxEntries = 150) {
    this.storageKey = storageKey;
    this.maxEntries = maxEntries;
  }

  private readMap(): Record<string, CachedResponseEntry> {
    try {
      if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
        return {};
      }
      const raw = globalThis.localStorage.getItem(this.storageKey);
      return raw ? (JSON.parse(raw) as Record<string, CachedResponseEntry>) : {};
    } catch {
      return {};
    }
  }

  private writeMap(map: Record<string, CachedResponseEntry>): void {
    try {
      if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
        return;
      }
      globalThis.localStorage.setItem(this.storageKey, JSON.stringify(map));
    } catch {
      // Ignore quota exceeded
    }
  }

  get(key: string): CachedResponseEntry | null {
    const map = this.readMap();
    const hit = map[key];
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      delete map[key];
      this.writeMap(map);
      return null;
    }
    return hit;
  }

  set(entry: CachedResponseEntry): void {
    const map = this.readMap();
    const now = Date.now();
    for (const [k, v] of Object.entries(map)) {
      if (now > v.expiresAt) delete map[k];
    }
    const keys = Object.keys(map);
    if (keys.length >= this.maxEntries && !map[entry.key]) {
      keys.sort((a, b) => map[a].createdAt - map[b].createdAt);
      delete map[keys[0]];
    }
    map[entry.key] = entry;
    this.writeMap(map);
  }

  delete(key: string): void {
    const map = this.readMap();
    if (key in map) {
      delete map[key];
      this.writeMap(map);
    }
  }

  clear(): void {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        globalThis.localStorage.removeItem(this.storageKey);
      }
    } catch {
      // Ignore errors
    }
  }
}

export function createDefaultResponseCache(): ResponseCacheAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageResponseCacheAdapter();
  }
  return new MemoryResponseCacheAdapter();
}

export const defaultResponseCache: ResponseCacheAdapter =
  createDefaultResponseCache();

export function cacheDeterministicResponse(input: {
  prompt: string;
  response: string;
  modelId: string;
  scope?: string;
  ttlMs?: number;
  cacheAdapter?: ResponseCacheAdapter;
}): void {
  const cache = input.cacheAdapter ?? defaultResponseCache;
  const ttlMs = Math.max(5_000, input.ttlMs ?? 15 * 60_000);
  const key = normalizePromptCacheKey(input.prompt, input.scope ?? 'default');
  const now = Date.now();
  cache.set({
    key,
    response: input.response,
    modelId: input.modelId,
    createdAt: now,
    expiresAt: now + ttlMs,
    estimatedTokens:
      estimateTokenCount(input.prompt) + estimateTokenCount(input.response),
  });
}
