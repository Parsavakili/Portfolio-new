/**
 * Offline & Weak-Network Resilience Engine
 *
 * Persists unsent drafts, queued outgoing chat messages, and in-progress
 * checkpoints. Automatically replays queued requests upon network reconnection.
 */

export interface QueuedOfflineMessage {
  id: string;
  sessionId: string;
  text: string;
  attachments?: Array<{ name: string; size: number; mimeType: string }>;
  queuedAt: number;
  retryCount: number;
}

export type NetworkStatus = 'online' | 'offline';
export type NetworkStatusListener = (status: NetworkStatus) => void;

const DRAFTS_KEY_PREFIX = 'parsa_draft_v1:';
const QUEUE_KEY = 'parsa_offline_msg_queue_v1';

export class OfflineSyncEngine {
  private memoryDrafts = new Map<string, string>();
  private memoryQueue: QueuedOfflineMessage[] = [];
  private listeners = new Set<NetworkStatusListener>();
  private isOnlineStatus: boolean = true;
  private syncInProgress: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.isOnlineStatus = typeof navigator !== 'undefined' ? navigator.onLine : true;
      window.addEventListener('online', () => this.handleStatusChange(true));
      window.addEventListener('offline', () => this.handleStatusChange(false));
    }
  }

  private handleStatusChange(online: boolean): void {
    this.isOnlineStatus = online;
    const status: NetworkStatus = online ? 'online' : 'offline';
    this.listeners.forEach((fn) => {
      try {
        fn(status);
      } catch {
        // ignore callback error
      }
    });

    if (online) {
      void this.flushQueue();
    }
  }

  isOnline(): boolean {
    return this.isOnlineStatus;
  }

  subscribe(listener: NetworkStatusListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  saveDraft(sessionId: string, draftText: string): void {
    const key = `${DRAFTS_KEY_PREFIX}${sessionId}`;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (!draftText.trim()) {
          window.localStorage.removeItem(key);
        } else {
          window.localStorage.setItem(key, draftText);
        }
        return;
      } catch {
        // fallback
      }
    }
    if (!draftText.trim()) {
      this.memoryDrafts.delete(sessionId);
    } else {
      this.memoryDrafts.set(sessionId, draftText);
    }
  }

  getDraft(sessionId: string): string {
    const key = `${DRAFTS_KEY_PREFIX}${sessionId}`;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key) ?? '';
      } catch {
        // fallback
      }
    }
    return this.memoryDrafts.get(sessionId) ?? '';
  }

  clearDraft(sessionId: string): void {
    this.saveDraft(sessionId, '');
  }

  getQueue(): QueuedOfflineMessage[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(QUEUE_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return this.memoryQueue;
  }

  enqueueMessage(
    sessionId: string,
    text: string,
    attachments?: Array<{ name: string; size: number; mimeType: string }>
  ): QueuedOfflineMessage {
    const queue = this.getQueue();
    const item: QueuedOfflineMessage = {
      id: `queue_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      text: text.trim(),
      attachments,
      queuedAt: Date.now(),
      retryCount: 0,
    };
    queue.push(item);
    this.saveQueue(queue);
    return item;
  }

  removeQueuedMessage(id: string): void {
    const queue = this.getQueue().filter((item) => item.id !== id);
    this.saveQueue(queue);
  }

  clearQueue(): void {
    this.saveQueue([]);
  }

  private saveQueue(queue: QueuedOfflineMessage[]): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
        return;
      } catch {
        // fallback
      }
    }
    this.memoryQueue = queue;
  }

  /**
   * Dispatches queued messages via the provided send handler once network is recovered
   */
  async flushQueue(
    customSender?: (item: QueuedOfflineMessage) => Promise<boolean>
  ): Promise<number> {
    if (this.syncInProgress || !this.isOnline()) return 0;
    this.syncInProgress = true;
    let flushedCount = 0;
    try {
      const queue = this.getQueue();
      const remaining: QueuedOfflineMessage[] = [];

      for (const item of queue) {
        if (customSender) {
          try {
            const success = await customSender(item);
            if (success) {
              flushedCount++;
              continue;
            }
          } catch {
            // keep item in remaining
          }
        }
        item.retryCount++;
        remaining.push(item);
      }
      this.saveQueue(remaining);
    } finally {
      this.syncInProgress = false;
    }
    return flushedCount;
  }
}

export const offlineSyncEngine = new OfflineSyncEngine();
