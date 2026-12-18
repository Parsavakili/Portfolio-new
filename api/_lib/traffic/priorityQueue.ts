import {
  getActiveTrafficPolicy,
  type TrafficTier,
} from './trafficPolicy';

export const PRIORITY_QUEUE_AGING_BOOST_MS = 15_000;

export type QueueJobKind = 'ai' | 'crawl';

export class TrafficQueueError extends Error {
  readonly status = 503;
  readonly code: 'SERVER_BUSY' | 'QUEUE_TIMEOUT' | 'QUEUE_ABORTED';
  readonly retryAfterSec: number;
  readonly queueLength: number;
  readonly messageFa: string;
  readonly messageEn: string;

  constructor(params: {
    code: 'SERVER_BUSY' | 'QUEUE_TIMEOUT' | 'QUEUE_ABORTED';
    retryAfterSec: number;
    queueLength: number;
    messageFa: string;
    messageEn: string;
  }) {
    super(params.messageEn);
    this.name = 'TrafficQueueError';
    this.code = params.code;
    this.retryAfterSec = Math.max(1, Math.round(params.retryAfterSec));
    this.queueLength = Math.max(0, params.queueLength);
    this.messageFa = params.messageFa;
    this.messageEn = params.messageEn;
  }
}

export interface PriorityQueuePermit {
  jobId: string;
  tier: TrafficTier;
  waitedMs: number;
  acquiredAt: number;
  release: () => void;
}

export interface PriorityQueueEnqueueOptions {
  jobId: string;
  tier: TrafficTier;
  maskedClient: string;
  modelOrMode: string;
  /** Signal fired ONLY if the client disconnects or cancels BEFORE acquiring an execution slot. */
  preAcquireAbortSignal?: AbortSignal;
  /** Callback invoked if an admin cancels this job AFTER it has started executing. */
  onActiveCancel?: () => void;
  /** Invoked whenever this queued job's 1-based position or ETA changes. */
  onPositionChange?: (position: number, estimatedWaitSec: number) => void;
}

export interface QueueJobTelemetryItem {
  jobId: string;
  kind: QueueJobKind;
  tier: TrafficTier;
  maskedClient: string;
  modelOrMode: string;
  status: 'active' | 'queued';
  queuePosition?: number;
  estimatedWaitSec?: number;
  elapsedSec: number;
  waitSec: number;
}

export interface PriorityQueueSnapshot {
  kind: QueueJobKind;
  activeCount: number;
  maxConcurrent: number;
  queuedCount: number;
  maxQueue: number;
  queueTimeoutSec: number;
  ewmaDurationMs: number;
  activeByTier: Record<TrafficTier, number>;
  queuedByTier: Record<TrafficTier, number>;
  totalCompleted: number;
  totalRejectedBusy: number;
  totalTimedOut: number;
  totalCancelled: number;
  jobs: QueueJobTelemetryItem[];
}

interface ActiveSlotEntry {
  jobId: string;
  tier: TrafficTier;
  maskedClient: string;
  modelOrMode: string;
  enqueuedAt: number;
  startedAt: number;
  onActiveCancel?: () => void;
}

interface WaitingQueueEntry {
  jobId: string;
  tier: TrafficTier;
  maskedClient: string;
  modelOrMode: string;
  enqueuedAt: number;
  seq: number;
  onActiveCancel?: () => void;
  onPositionChange?: (position: number, estimatedWaitSec: number) => void;
  resolve: (permit: PriorityQueuePermit) => void;
  reject: (err: unknown) => void;
  timeoutTimer: ReturnType<typeof setTimeout> | null;
  abortCleanup?: () => void;
  lastNotifiedPos?: number;
  lastNotifiedEta?: number;
}

function pqTierBaseRank(tier: TrafficTier): number {
  if (tier === 'P0') return 0;
  if (tier === 'P1') return 1;
  return 2;
}

export class PriorityBoundedQueue {
  private readonly kind: QueueJobKind;
  private readonly getConfig: () => {
    maxConcurrent: number;
    maxQueue: number;
    queueTimeoutSec: number;
  };
  private readonly active = new Map<string, ActiveSlotEntry>();
  private readonly waiting: WaitingQueueEntry[] = [];
  private seqCounter = 0;
  private ewmaDurationMs: number;
  private totalCompleted = 0;
  private totalRejectedBusy = 0;
  private totalTimedOut = 0;
  private totalCancelled = 0;

  constructor(
    kind: QueueJobKind,
    getConfig: () => {
      maxConcurrent: number;
      maxQueue: number;
      queueTimeoutSec: number;
    },
    initialEwmaMs?: number
  ) {
    this.kind = kind;
    this.getConfig = getConfig;
    this.ewmaDurationMs = initialEwmaMs ?? (kind === 'crawl' ? 8_000 : 4_500);
  }

  activeCount(): number {
    return this.active.size;
  }

  queuedCount(): number {
    return this.waiting.length;
  }

  maxConcurrent(): number {
    return Math.max(1, Math.floor(this.getConfig().maxConcurrent));
  }

  getEwmaDurationMs(): number {
    return Math.round(this.ewmaDurationMs);
  }

  private effectivePriorityScore(entry: WaitingQueueEntry, nowMs: number): number {
    const base = pqTierBaseRank(entry.tier);
    if (entry.tier === 'P0') return 0;
    // Anti-starvation aging: waiting P2 jobs boost ahead of fresh P1 arrivals after 15s
    const waitMs = Math.max(0, nowMs - entry.enqueuedAt);
    if (entry.tier === 'P2' && waitMs >= PRIORITY_QUEUE_AGING_BOOST_MS) {
      return 0.5;
    }
    return base;
  }

  private sortWaiting(nowMs: number = Date.now()): void {
    this.waiting.sort((a, b) => {
      const rankA = this.effectivePriorityScore(a, nowMs);
      const rankB = this.effectivePriorityScore(b, nowMs);
      if (rankA !== rankB) return rankA - rankB;
      return a.seq - b.seq;
    });
  }

  private estimateWaitSecondsForIndex(index: number): number {
    const maxConc = this.maxConcurrent();
    const batchesAhead = Math.floor(index / maxConc) + 1;
    const rawSec = (batchesAhead * this.ewmaDurationMs) / 1000 / Math.max(1, Math.min(2, maxConc * 0.5));
    return Math.max(1, Math.min(180, Math.round(rawSec)));
  }

  private notifyWaitingPositions(nowMs: number = Date.now()): void {
    this.sortWaiting(nowMs);
    for (let i = 0; i < this.waiting.length; i += 1) {
      const entry = this.waiting[i];
      const pos = i + 1;
      const eta = this.estimateWaitSecondsForIndex(i);
      if (entry.lastNotifiedPos !== pos || entry.lastNotifiedEta !== eta) {
        entry.lastNotifiedPos = pos;
        entry.lastNotifiedEta = eta;
        try {
          entry.onPositionChange?.(pos, eta);
        } catch {
          // Never break queue scheduling if callback throws
        }
      }
    }
  }

  private createPermit(entry: ActiveSlotEntry, enqueuedAt: number): PriorityQueuePermit {
    let released = false;
    const acquiredAt = entry.startedAt;
    return {
      jobId: entry.jobId,
      tier: entry.tier,
      waitedMs: Math.max(0, acquiredAt - enqueuedAt),
      acquiredAt,
      release: () => {
        if (released) return;
        released = true;
        const removed = this.active.delete(entry.jobId);
        if (removed) {
          const durationMs = Math.max(150, Date.now() - acquiredAt);
          this.ewmaDurationMs = Math.round(this.ewmaDurationMs * 0.75 + durationMs * 0.25);
          this.totalCompleted += 1;
        }
        this.promoteNext();
      },
    };
  }

  private cleanupWaitingEntry(entry: WaitingQueueEntry): void {
    if (entry.timeoutTimer) {
      clearTimeout(entry.timeoutTimer);
      entry.timeoutTimer = null;
    }
    if (entry.abortCleanup) {
      entry.abortCleanup();
      entry.abortCleanup = undefined;
    }
  }

  private promoteNext(nowMs: number = Date.now()): void {
    const maxConc = this.maxConcurrent();
    let promotedAny = false;
    while (this.active.size < maxConc && this.waiting.length > 0) {
      this.sortWaiting(nowMs);
      const next = this.waiting.shift();
      if (!next) break;
      this.cleanupWaitingEntry(next);
      const startedAt = Date.now();
      const activeEntry: ActiveSlotEntry = {
        jobId: next.jobId,
        tier: next.tier,
        maskedClient: next.maskedClient,
        modelOrMode: next.modelOrMode,
        enqueuedAt: next.enqueuedAt,
        startedAt,
        onActiveCancel: next.onActiveCancel,
      };
      this.active.set(next.jobId, activeEntry);
      promotedAny = true;
      next.resolve(this.createPermit(activeEntry, next.enqueuedAt));
    }
    if (promotedAny && this.waiting.length > 0) {
      this.notifyWaitingPositions(Date.now());
    }
  }

  async enqueue(opts: PriorityQueueEnqueueOptions): Promise<PriorityQueuePermit> {
    const nowMs = Date.now();
    if (opts.preAcquireAbortSignal?.aborted) {
      this.totalCancelled += 1;
      throw new TrafficQueueError({
        code: 'QUEUE_ABORTED',
        retryAfterSec: 2,
        queueLength: this.waiting.length,
        messageFa: 'درخواست پیش از شروع پردازش لغو شد.',
        messageEn: 'Request was cancelled before starting execution.',
      });
    }

    const cfg = this.getConfig();
    const maxConc = Math.max(1, Math.floor(cfg.maxConcurrent));
    const maxQueue = Math.max(0, Math.floor(cfg.maxQueue));
    const timeoutSec = Math.max(1, Math.floor(cfg.queueTimeoutSec));

    if (this.active.size < maxConc && this.waiting.length === 0) {
      const activeEntry: ActiveSlotEntry = {
        jobId: opts.jobId,
        tier: opts.tier,
        maskedClient: opts.maskedClient,
        modelOrMode: opts.modelOrMode,
        enqueuedAt: nowMs,
        startedAt: nowMs,
        onActiveCancel: opts.onActiveCancel,
      };
      this.active.set(opts.jobId, activeEntry);
      return this.createPermit(activeEntry, nowMs);
    }

    // Queue full check (P0 Admin can still enter if maxQueue > 0 or displace only if space permits;
    // when maxQueue === 0, reject non-admin immediately)
    const queueFull =
      maxQueue === 0 || (this.waiting.length >= maxQueue && opts.tier !== 'P0');
    if (queueFull || this.waiting.length >= Math.max(maxQueue, 50) + 5) {
      this.totalRejectedBusy += 1;
      const retryAfterSec = this.estimateWaitSecondsForIndex(this.waiting.length);
      throw new TrafficQueueError({
        code: 'SERVER_BUSY',
        retryAfterSec,
        queueLength: this.waiting.length,
        messageFa:
          this.kind === 'crawl'
            ? `ظرفیت صف خزنده وب پر است (${this.waiting.length} درخواست در انتظار). لطفاً حدود ${retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`
            : `سرور هوش مصنوعی در حال حاضر شلوغ است (${this.waiting.length} درخواست در صف). لطفاً حدود ${retryAfterSec} ثانیه دیگر دوباره امتحان کنید.`,
        messageEn:
          this.kind === 'crawl'
            ? `Web crawler queue is currently full (${this.waiting.length} waiting). Please retry in ~${retryAfterSec}s.`
            : `AI servers are currently at capacity (${this.waiting.length} queued). Please retry in ~${retryAfterSec}s.`,
      });
    }

    return new Promise<PriorityQueuePermit>((resolve, reject) => {
      const entry: WaitingQueueEntry = {
        jobId: opts.jobId,
        tier: opts.tier,
        maskedClient: opts.maskedClient,
        modelOrMode: opts.modelOrMode,
        enqueuedAt: nowMs,
        seq: ++this.seqCounter,
        onActiveCancel: opts.onActiveCancel,
        onPositionChange: opts.onPositionChange,
        resolve,
        reject,
        timeoutTimer: null,
      };

      const removeFromWaiting = (): boolean => {
        const idx = this.waiting.indexOf(entry);
        if (idx === -1) return false;
        this.waiting.splice(idx, 1);
        this.cleanupWaitingEntry(entry);
        this.notifyWaitingPositions(Date.now());
        return true;
      };

      if (opts.preAcquireAbortSignal) {
        const onAbort = () => {
          if (!removeFromWaiting()) return;
          this.totalCancelled += 1;
          reject(
            new TrafficQueueError({
              code: 'QUEUE_ABORTED',
              retryAfterSec: 2,
              queueLength: this.waiting.length,
              messageFa: 'درخواست در صف پردازش لغو شد.',
              messageEn: 'Queued request was cancelled.',
            })
          );
        };
        opts.preAcquireAbortSignal.addEventListener('abort', onAbort, { once: true });
        entry.abortCleanup = () => {
          opts.preAcquireAbortSignal?.removeEventListener('abort', onAbort);
        };
      }

      entry.timeoutTimer = setTimeout(() => {
        if (!removeFromWaiting()) return;
        this.totalTimedOut += 1;
        const retryAfterSec = Math.max(5, Math.min(30, this.estimateWaitSecondsForIndex(0)));
        reject(
          new TrafficQueueError({
            code: 'SERVER_BUSY',
            retryAfterSec,
            queueLength: this.waiting.length,
            messageFa: `زمان انتظار در صف به پایان رسید. لطفاً ${retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`,
            messageEn: `Queue wait time exceeded. Please try again in ${retryAfterSec}s.`,
          })
        );
      }, timeoutSec * 1000);
      if (typeof entry.timeoutTimer.unref === 'function') {
        entry.timeoutTimer.unref();
      }

      this.waiting.push(entry);
      this.notifyWaitingPositions(nowMs);
    });
  }

  cancelJob(jobId: string): { found: boolean; state?: 'queued' | 'active' } {
    const idx = this.waiting.findIndex((e) => e.jobId === jobId);
    if (idx !== -1) {
      const [removed] = this.waiting.splice(idx, 1);
      this.cleanupWaitingEntry(removed);
      this.totalCancelled += 1;
      removed.reject(
        new TrafficQueueError({
          code: 'QUEUE_ABORTED',
          retryAfterSec: 2,
          queueLength: this.waiting.length,
          messageFa: 'درخواست توسط مدیر یا کاربر از صف حذف شد.',
          messageEn: 'Request was cancelled from the queue.',
        })
      );
      this.notifyWaitingPositions(Date.now());
      return { found: true, state: 'queued' };
    }

    const activeEntry = this.active.get(jobId);
    if (activeEntry) {
      this.totalCancelled += 1;
      try {
        activeEntry.onActiveCancel?.();
      } catch {
        // Ignore cancel hook error
      }
      return { found: true, state: 'active' };
    }

    return { found: false };
  }

  drainWaitingQueue(): number {
    const count = this.waiting.length;
    if (count === 0) return 0;
    const drained = this.waiting.splice(0, count);
    for (const entry of drained) {
      this.cleanupWaitingEntry(entry);
      this.totalRejectedBusy += 1;
      entry.reject(
        new TrafficQueueError({
          code: 'SERVER_BUSY',
          retryAfterSec: 10,
          queueLength: 0,
          messageFa: 'صف پردازش توسط مدیر سیستم تخلیه شد. لطفاً چند لحظه دیگر دوباره ارسال کنید.',
          messageEn: 'The processing queue was drained by an administrator. Please retry shortly.',
        })
      );
    }
    return count;
  }

  getSnapshot(nowMs: number = Date.now()): PriorityQueueSnapshot {
    const cfg = this.getConfig();
    this.sortWaiting(nowMs);
    const activeByTier: Record<TrafficTier, number> = { P0: 0, P1: 0, P2: 0 };
    const queuedByTier: Record<TrafficTier, number> = { P0: 0, P1: 0, P2: 0 };
    const jobs: QueueJobTelemetryItem[] = [];

    for (const entry of this.active.values()) {
      activeByTier[entry.tier] += 1;
      jobs.push({
        jobId: entry.jobId,
        kind: this.kind,
        tier: entry.tier,
        maskedClient: entry.maskedClient,
        modelOrMode: entry.modelOrMode,
        status: 'active',
        elapsedSec: Math.max(0, Math.round((nowMs - entry.startedAt) / 1000)),
        waitSec: Math.max(0, Math.round((entry.startedAt - entry.enqueuedAt) / 1000)),
      });
    }

    for (let i = 0; i < this.waiting.length; i += 1) {
      const entry = this.waiting[i];
      queuedByTier[entry.tier] += 1;
      jobs.push({
        jobId: entry.jobId,
        kind: this.kind,
        tier: entry.tier,
        maskedClient: entry.maskedClient,
        modelOrMode: entry.modelOrMode,
        status: 'queued',
        queuePosition: i + 1,
        estimatedWaitSec: this.estimateWaitSecondsForIndex(i),
        elapsedSec: 0,
        waitSec: Math.max(0, Math.round((nowMs - entry.enqueuedAt) / 1000)),
      });
    }

    return {
      kind: this.kind,
      activeCount: this.active.size,
      maxConcurrent: Math.max(1, Math.floor(cfg.maxConcurrent)),
      queuedCount: this.waiting.length,
      maxQueue: Math.max(0, Math.floor(cfg.maxQueue)),
      queueTimeoutSec: Math.max(1, Math.floor(cfg.queueTimeoutSec)),
      ewmaDurationMs: Math.round(this.ewmaDurationMs),
      activeByTier,
      queuedByTier,
      totalCompleted: this.totalCompleted,
      totalRejectedBusy: this.totalRejectedBusy,
      totalTimedOut: this.totalTimedOut,
      totalCancelled: this.totalCancelled,
      jobs,
    };
  }

  resetForTests(): void {
    for (const entry of this.waiting) {
      this.cleanupWaitingEntry(entry);
    }
    this.waiting.length = 0;
    this.active.clear();
    this.seqCounter = 0;
    this.totalCompleted = 0;
    this.totalRejectedBusy = 0;
    this.totalTimedOut = 0;
    this.totalCancelled = 0;
    this.ewmaDurationMs = this.kind === 'crawl' ? 8_000 : 4_500;
  }
}

export const aiPriorityQueue = new PriorityBoundedQueue('ai', () => {
  const p = getActiveTrafficPolicy();
  return {
    maxConcurrent: p.maxAiStreams,
    maxQueue: p.maxAiQueue,
    queueTimeoutSec: p.aiQueueTimeoutSec,
  };
});

export const crawlPriorityQueue = new PriorityBoundedQueue('crawl', () => {
  const p = getActiveTrafficPolicy();
  return {
    maxConcurrent: p.maxCrawls,
    maxQueue: p.maxCrawlQueue,
    queueTimeoutSec: p.crawlQueueTimeoutSec,
  };
});
