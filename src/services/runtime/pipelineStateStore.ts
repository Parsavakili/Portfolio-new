/**
 * Persistent Pipeline Checkpoint Store
 *
 * Uses a clean Adapter Pattern backed by IndexedDB in the browser (with
 * automatic localStorage fallback and in-memory adapter for Node/SSR/tests)
 * and swappable to PostgreSQL/Supabase/Firebase without changing callers.
 */

export type PipelineStatus =
  | 'running'
  | 'paused'
  | 'interrupted'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface PipelineStageCheckpoint<TOutput = unknown> {
  stageId: string;
  label: string;
  modelOrTool?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt: number;
  completedAt?: number;
  elapsedMs?: number;
  output?: TOutput;
  error?: string;
}

export interface PipelineCheckpointRecord {
  jobId: string;
  mode: string;
  prompt: string;
  language?: 'fa' | 'en';
  status: PipelineStatus;
  createdAt: number;
  updatedAt: number;
  currentStageId?: string;
  completedStageIds: string[];
  stages: Record<string, PipelineStageCheckpoint>;
  metadata?: Record<string, unknown>;
}

export interface CheckpointStorageAdapter {
  readonly name: string;
  get(jobId: string): Promise<PipelineCheckpointRecord | null>;
  put(record: PipelineCheckpointRecord): Promise<void>;
  delete(jobId: string): Promise<void>;
  getAll(): Promise<PipelineCheckpointRecord[]>;
  clear(): Promise<void>;
}

const DEFAULT_DB_NAME = 'parsa_ai_pipeline_checkpoints_v1';
const DEFAULT_STORE_NAME = 'checkpoints';
const DEFAULT_LS_PREFIX = 'parsa_ai_checkpoint_v1:';

export class MemoryCheckpointAdapter implements CheckpointStorageAdapter {
  public readonly name = 'memory';
  private readonly records = new Map<string, PipelineCheckpointRecord>();

  async get(jobId: string): Promise<PipelineCheckpointRecord | null> {
    const hit = this.records.get(jobId);
    return hit ? structuredClone(hit) : null;
  }

  async put(record: PipelineCheckpointRecord): Promise<void> {
    this.records.set(record.jobId, structuredClone(record));
  }

  async delete(jobId: string): Promise<void> {
    this.records.delete(jobId);
  }

  async getAll(): Promise<PipelineCheckpointRecord[]> {
    return Array.from(this.records.values())
      .map((r) => structuredClone(r))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async clear(): Promise<void> {
    this.records.clear();
  }
}

export class LocalStorageCheckpointAdapter implements CheckpointStorageAdapter {
  public readonly name = 'localStorage';
  private readonly prefix: string;

  constructor(prefix = DEFAULT_LS_PREFIX) {
    this.prefix = prefix;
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

  async get(jobId: string): Promise<PipelineCheckpointRecord | null> {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(this.prefix + jobId);
      return raw ? (JSON.parse(raw) as PipelineCheckpointRecord) : null;
    } catch {
      return null;
    }
  }

  async put(record: PipelineCheckpointRecord): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(this.prefix + record.jobId, JSON.stringify(record));
    } catch {
      // Quota exceeded or restricted storage; fail gracefully
    }
  }

  async delete(jobId: string): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(this.prefix + jobId);
    } catch {
      // Ignore storage errors
    }
  }

  async getAll(): Promise<PipelineCheckpointRecord[]> {
    const storage = this.getStorage();
    if (!storage) return [];
    const results: PipelineCheckpointRecord[] = [];
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key || !key.startsWith(this.prefix)) continue;
        const raw = storage.getItem(key);
        if (!raw) continue;
        try {
          results.push(JSON.parse(raw) as PipelineCheckpointRecord);
        } catch {
          // Skip corrupted entry
        }
      }
    } catch {
      return [];
    }
    return results.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async clear(): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(this.prefix)) {
          keysToDelete.push(key);
        }
      }
      for (const k of keysToDelete) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export class IndexedDBCheckpointAdapter implements CheckpointStorageAdapter {
  public readonly name = 'indexedDB';
  private readonly dbName: string;
  private readonly storeName: string;
  private readonly fallback: LocalStorageCheckpointAdapter;
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  constructor(
    dbName = DEFAULT_DB_NAME,
    storeName = DEFAULT_STORE_NAME,
    fallback = new LocalStorageCheckpointAdapter()
  ) {
    this.dbName = dbName;
    this.storeName = storeName;
    this.fallback = fallback;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName, { keyPath: 'jobId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async get(jobId: string): Promise<PipelineCheckpointRecord | null> {
    const db = await this.openDb();
    if (!db) return this.fallback.get(jobId);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).get(jobId);
        req.onsuccess = () =>
          resolve((req.result as PipelineCheckpointRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async put(record: PipelineCheckpointRecord): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.put(record);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          void this.fallback.put(record).finally(resolve);
        };
      } catch {
        void this.fallback.put(record).finally(resolve);
      }
    });
  }

  async delete(jobId: string): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.delete(jobId);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).delete(jobId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async getAll(): Promise<PipelineCheckpointRecord[]> {
    const db = await this.openDb();
    if (!db) return this.fallback.getAll();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).getAll();
        req.onsuccess = () => {
          const list = (req.result as PipelineCheckpointRecord[] | undefined) ?? [];
          resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      await this.fallback.clear();
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export function createDefaultCheckpointAdapter(): CheckpointStorageAdapter {
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDBCheckpointAdapter();
  }
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageCheckpointAdapter();
  }
  return new MemoryCheckpointAdapter();
}

export class PipelineStateStore {
  private adapter: CheckpointStorageAdapter;
  private readonly maxRetainedRecords: number;
  private readonly jobLocks = new Map<string, Promise<unknown>>();

  constructor(
    adapter: CheckpointStorageAdapter = createDefaultCheckpointAdapter(),
    maxRetainedRecords = 50
  ) {
    this.adapter = adapter;
    this.maxRetainedRecords = maxRetainedRecords;
  }

  /**
   * Serializes read-modify-write mutations per jobId so parallel stages
   * (e.g., Symphony Mode's Promise.allSettled specialists) never clobber
   * each other's saved checkpoints.
   */
  private withJobLock<T>(jobId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.jobLocks.get(jobId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    const tail = next.then(
      () => undefined,
      () => undefined
    );
    this.jobLocks.set(jobId, tail);
    void tail.finally(() => {
      if (this.jobLocks.get(jobId) === tail) {
        this.jobLocks.delete(jobId);
      }
    });
    return next;
  }

  setAdapter(adapter: CheckpointStorageAdapter): void {
    this.adapter = adapter;
  }

  getAdapterName(): string {
    return this.adapter.name;
  }

  async startPipeline(input: {
    jobId: string;
    mode: string;
    prompt: string;
    language?: 'fa' | 'en';
    metadata?: Record<string, unknown>;
  }): Promise<PipelineCheckpointRecord> {
    return this.withJobLock(input.jobId, async () => {
      const now = Date.now();
      const record: PipelineCheckpointRecord = {
        jobId: input.jobId,
        mode: input.mode,
        prompt: input.prompt,
        language: input.language,
        status: 'running',
        createdAt: now,
        updatedAt: now,
        completedStageIds: [],
        stages: {},
        metadata: input.metadata,
      };
      await this.adapter.put(record);
      await this.pruneOldRecords();
      return record;
    });
  }

  async markStageRunning(
    jobId: string,
    stageId: string,
    label: string,
    modelOrTool?: string
  ): Promise<PipelineCheckpointRecord | null> {
    return this.withJobLock(jobId, async () => {
      const record = await this.adapter.get(jobId);
      if (!record) return null;
      const now = Date.now();
      record.status = 'running';
      record.currentStageId = stageId;
      record.updatedAt = now;
      record.stages[stageId] = {
        stageId,
        label,
        modelOrTool,
        status: 'running',
        startedAt: record.stages[stageId]?.startedAt ?? now,
      };
      await this.adapter.put(record);
      return record;
    });
  }

  async saveStageComplete<TOutput = unknown>(
    jobId: string,
    stageId: string,
    output: TOutput,
    meta?: { label?: string; modelOrTool?: string }
  ): Promise<PipelineCheckpointRecord | null> {
    return this.withJobLock(jobId, async () => {
      const record = await this.adapter.get(jobId);
      if (!record) return null;
      const now = Date.now();
      const prev = record.stages[stageId];
      const startedAt = prev?.startedAt ?? now;
      record.stages[stageId] = {
        stageId,
        label: meta?.label ?? prev?.label ?? stageId,
        modelOrTool: meta?.modelOrTool ?? prev?.modelOrTool,
        status: 'completed',
        startedAt,
        completedAt: now,
        elapsedMs: Math.max(0, now - startedAt),
        output,
      };
      if (!record.completedStageIds.includes(stageId)) {
        record.completedStageIds.push(stageId);
      }
      record.updatedAt = now;
      await this.adapter.put(record);
      return record;
    });
  }

  async markStageFailed(
    jobId: string,
    stageId: string,
    error: string
  ): Promise<PipelineCheckpointRecord | null> {
    return this.withJobLock(jobId, async () => {
      const record = await this.adapter.get(jobId);
      if (!record) return null;
      const now = Date.now();
      const prev = record.stages[stageId];
      const startedAt = prev?.startedAt ?? now;
      record.stages[stageId] = {
        stageId,
        label: prev?.label ?? stageId,
        modelOrTool: prev?.modelOrTool,
        status: 'failed',
        startedAt,
        completedAt: now,
        elapsedMs: Math.max(0, now - startedAt),
        error,
      };
      record.status = 'interrupted';
      record.updatedAt = now;
      await this.adapter.put(record);
      return record;
    });
  }

  async setStatus(
    jobId: string,
    status: PipelineStatus,
    metadataPatch?: Record<string, unknown>
  ): Promise<PipelineCheckpointRecord | null> {
    return this.withJobLock(jobId, async () => {
      const record = await this.adapter.get(jobId);
      if (!record) return null;
      record.status = status;
      record.updatedAt = Date.now();
      if (metadataPatch) {
        record.metadata = { ...(record.metadata ?? {}), ...metadataPatch };
      }
      await this.adapter.put(record);
      return record;
    });
  }

  async loadCheckpoint(jobId: string): Promise<PipelineCheckpointRecord | null> {
    return this.adapter.get(jobId);
  }

  async getStageOutput<TOutput = unknown>(
    jobId: string,
    stageId: string
  ): Promise<TOutput | undefined> {
    const record = await this.adapter.get(jobId);
    const stage = record?.stages[stageId];
    if (!stage || stage.status !== 'completed') return undefined;
    return stage.output as TOutput;
  }

  async listResumablePipelines(): Promise<PipelineCheckpointRecord[]> {
    const all = await this.adapter.getAll();
    return all.filter(
      (r) =>
        r.status === 'running' ||
        r.status === 'paused' ||
        r.status === 'interrupted'
    );
  }

  async listAllCheckpoints(): Promise<PipelineCheckpointRecord[]> {
    return this.adapter.getAll();
  }

  async clearCheckpoint(jobId: string): Promise<void> {
    await this.adapter.delete(jobId);
  }

  async clearAll(): Promise<void> {
    await this.adapter.clear();
  }

  private async pruneOldRecords(): Promise<void> {
    const all = await this.adapter.getAll();
    if (all.length <= this.maxRetainedRecords) return;
    const toRemove = all.slice(this.maxRetainedRecords);
    await Promise.all(toRemove.map((r) => this.adapter.delete(r.jobId)));
  }
}

export const pipelineStateStore = new PipelineStateStore();
