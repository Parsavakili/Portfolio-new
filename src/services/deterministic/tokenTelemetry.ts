/**
 * Token-Savings Telemetry Store
 *
 * Persists and exposes deterministic offloading savings using a swappable
 * storage adapter (`localStorage` out-of-the-box in browsers, in-memory in
 * Node/SSR/tests, swappable to PostgreSQL/Supabase/Firebase).
 */

export interface TokenTelemetrySnapshot {
  tokensSavedByCache: number;
  tokensSavedByDeterministicOffload: number;
  tokensSavedByCrawlCompression: number;
  totalTokensSaved: number;
  cacheHits: number;
  deterministicOffloadHits: number;
  crawlCompressions: number;
  lastUpdatedAt: string;
}

export interface TelemetryStorageAdapter {
  readonly name: string;
  read(): TokenTelemetrySnapshot | null;
  write(snapshot: TokenTelemetrySnapshot): void;
  clear(): void;
}

const DEFAULT_TELEMETRY_KEY = 'parsa_ai_token_telemetry_v1';

function createEmptySnapshot(): TokenTelemetrySnapshot {
  return {
    tokensSavedByCache: 0,
    tokensSavedByDeterministicOffload: 0,
    tokensSavedByCrawlCompression: 0,
    totalTokensSaved: 0,
    cacheHits: 0,
    deterministicOffloadHits: 0,
    crawlCompressions: 0,
    lastUpdatedAt: new Date().toISOString(),
  };
}

export class MemoryTelemetryAdapter implements TelemetryStorageAdapter {
  public readonly name = 'memory';
  private data: TokenTelemetrySnapshot | null = null;

  read(): TokenTelemetrySnapshot | null {
    return this.data ? { ...this.data } : null;
  }

  write(snapshot: TokenTelemetrySnapshot): void {
    this.data = { ...snapshot };
  }

  clear(): void {
    this.data = null;
  }
}

export class LocalStorageTelemetryAdapter implements TelemetryStorageAdapter {
  public readonly name = 'localStorage';
  private readonly key: string;

  constructor(key = DEFAULT_TELEMETRY_KEY) {
    this.key = key;
  }

  private getStorage(): Storage | null {
    try {
      return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  read(): TokenTelemetrySnapshot | null {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(this.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<TokenTelemetrySnapshot>;
      const base = createEmptySnapshot();
      const tokensSavedByCache = Number(parsed.tokensSavedByCache) || 0;
      const tokensSavedByDeterministicOffload =
        Number(parsed.tokensSavedByDeterministicOffload) || 0;
      const tokensSavedByCrawlCompression =
        Number(parsed.tokensSavedByCrawlCompression) || 0;
      return {
        ...base,
        tokensSavedByCache,
        tokensSavedByDeterministicOffload,
        tokensSavedByCrawlCompression,
        totalTokensSaved:
          tokensSavedByCache +
          tokensSavedByDeterministicOffload +
          tokensSavedByCrawlCompression,
        cacheHits: Number(parsed.cacheHits) || 0,
        deterministicOffloadHits: Number(parsed.deterministicOffloadHits) || 0,
        crawlCompressions: Number(parsed.crawlCompressions) || 0,
        lastUpdatedAt:
          typeof parsed.lastUpdatedAt === 'string'
            ? parsed.lastUpdatedAt
            : base.lastUpdatedAt,
      };
    } catch {
      return null;
    }
  }

  write(snapshot: TokenTelemetrySnapshot): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(this.key, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }

  clear(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(this.key);
    } catch {
      // Ignore storage errors
    }
  }
}

function createDefaultTelemetryAdapter(): TelemetryStorageAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageTelemetryAdapter();
  }
  return new MemoryTelemetryAdapter();
}

export type TelemetryListener = (snapshot: TokenTelemetrySnapshot) => void;

export class TokenTelemetryStore {
  private adapter: TelemetryStorageAdapter;
  private state: TokenTelemetrySnapshot;
  private readonly listeners = new Set<TelemetryListener>();

  constructor(
    adapter: TelemetryStorageAdapter = createDefaultTelemetryAdapter()
  ) {
    this.adapter = adapter;
    this.state = adapter.read() ?? createEmptySnapshot();
  }

  setAdapter(adapter: TelemetryStorageAdapter): void {
    this.adapter = adapter;
    this.state = adapter.read() ?? createEmptySnapshot();
    this.emit();
  }

  getSnapshot(): TokenTelemetrySnapshot {
    return { ...this.state };
  }

  recordCacheSaving(estimatedTokens: number): TokenTelemetrySnapshot {
    const safe = Math.max(0, Math.round(estimatedTokens));
    this.state = {
      ...this.state,
      tokensSavedByCache: this.state.tokensSavedByCache + safe,
      totalTokensSaved: this.state.totalTokensSaved + safe,
      cacheHits: this.state.cacheHits + 1,
      lastUpdatedAt: new Date().toISOString(),
    };
    this.persist();
    return this.getSnapshot();
  }

  recordDeterministicOffloadSaving(
    estimatedTokens: number
  ): TokenTelemetrySnapshot {
    const safe = Math.max(0, Math.round(estimatedTokens));
    this.state = {
      ...this.state,
      tokensSavedByDeterministicOffload:
        this.state.tokensSavedByDeterministicOffload + safe,
      totalTokensSaved: this.state.totalTokensSaved + safe,
      deterministicOffloadHits: this.state.deterministicOffloadHits + 1,
      lastUpdatedAt: new Date().toISOString(),
    };
    this.persist();
    return this.getSnapshot();
  }

  recordCrawlCompressionSaving(
    rawTokens: number,
    compressedTokens: number
  ): TokenTelemetrySnapshot {
    const saved = Math.max(0, Math.round(rawTokens - compressedTokens));
    this.state = {
      ...this.state,
      tokensSavedByCrawlCompression:
        this.state.tokensSavedByCrawlCompression + saved,
      totalTokensSaved: this.state.totalTokensSaved + saved,
      crawlCompressions: this.state.crawlCompressions + 1,
      lastUpdatedAt: new Date().toISOString(),
    };
    this.persist();
    return this.getSnapshot();
  }

  reset(): TokenTelemetrySnapshot {
    this.state = createEmptySnapshot();
    this.adapter.clear();
    this.persist();
    return this.getSnapshot();
  }

  subscribe(listener: TelemetryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persist(): void {
    this.adapter.write(this.state);
    this.emit();
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors
      }
    }
  }
}

export const tokenTelemetry = new TokenTelemetryStore();
