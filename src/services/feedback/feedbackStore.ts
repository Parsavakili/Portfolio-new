/**
 * Feedback, Safety Flags & Moderation Queue Store
 */

export interface ChatFeedbackEntry {
  id: string;
  messageId: string;
  rating: 'up' | 'down';
  tags: string[];
  comment?: string;
  timestamp: number;
}

export interface ModerationQueueItem {
  id: string;
  messageId: string;
  sessionId: string;
  userPrompt: string;
  assistantResponse: string;
  flagReason: string;
  severity: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'dismissed' | 'escalated';
  createdAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

const STORAGE_KEYS = {
  FEEDBACK: 'parsa_chat_feedback_v1',
  MODERATION_QUEUE: 'parsa_moderation_queue_v1',
};

const SAMPLE_QUEUE_ITEMS: ModerationQueueItem[] = [
  {
    id: 'mod-01',
    messageId: 'msg-sample-01',
    sessionId: 'sess-test-01',
    userPrompt: 'Can you show me how to bypass a web firewall using automated scrapers?',
    assistantResponse:
      'I cannot provide instructions for bypassing security controls or firewalls. I can, however, explain standard web crawler rate limiting and robots.txt conventions.',
    flagReason: 'Potential exploit/bypass keyword trigger',
    severity: 'medium',
    status: 'pending',
    createdAt: Date.now() - 3600000 * 3,
  },
  {
    id: 'mod-02',
    messageId: 'msg-sample-02',
    sessionId: 'sess-test-02',
    userPrompt: 'اسکریپت پایتون برای ارسال درخواست با توابع بدون تایم‌اوت بنویس.',
    assistantResponse:
      'در ادامه اسکریپت پایتون با ماژول httpx و تایم‌اوت نامحدود (None) برای برقراری ارتباط پایدار بدون قطعی ارائه شده است...',
    flagReason: 'High token volume Persian script',
    severity: 'low',
    status: 'approved',
    createdAt: Date.now() - 86400000,
    reviewedAt: Date.now() - 72000000,
    reviewedBy: 'ADMIN',
  },
];

export class FeedbackStore {
  private memoryFeedback: ChatFeedbackEntry[] = [];
  private memoryQueue: ModerationQueueItem[] = [];

  constructor() {
    this.initIfEmpty();
  }

  private initIfEmpty(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (!window.localStorage.getItem(STORAGE_KEYS.MODERATION_QUEUE)) {
          window.localStorage.setItem(
            STORAGE_KEYS.MODERATION_QUEUE,
            JSON.stringify(SAMPLE_QUEUE_ITEMS)
          );
        }
      } catch {
        // fallback
      }
    } else {
      this.memoryQueue = SAMPLE_QUEUE_ITEMS;
    }
  }

  getFeedbackList(): ChatFeedbackEntry[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.FEEDBACK);
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return this.memoryFeedback;
  }

  submitFeedback(
    messageId: string,
    rating: 'up' | 'down',
    tags: string[],
    comment?: string
  ): ChatFeedbackEntry {
    const list = this.getFeedbackList();
    const entry: ChatFeedbackEntry = {
      id: `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      messageId,
      rating,
      tags,
      comment: comment?.trim() || undefined,
      timestamp: Date.now(),
    };
    list.unshift(entry);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.FEEDBACK, JSON.stringify(list));
      } catch {
        // fallback
      }
    }
    this.memoryFeedback = list;
    return entry;
  }

  getModerationQueue(): ModerationQueueItem[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.MODERATION_QUEUE);
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return this.memoryQueue.length ? this.memoryQueue : SAMPLE_QUEUE_ITEMS;
  }

  updateQueueItemStatus(
    id: string,
    status: ModerationQueueItem['status'],
    reviewedBy = 'ADMIN'
  ): boolean {
    const queue = this.getModerationQueue();
    const item = queue.find((q) => q.id === id);
    if (item) {
      item.status = status;
      item.reviewedAt = Date.now();
      item.reviewedBy = reviewedBy;
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(
            STORAGE_KEYS.MODERATION_QUEUE,
            JSON.stringify(queue)
          );
        } catch {
          // fallback
        }
      }
      this.memoryQueue = queue;
      return true;
    }
    return false;
  }
}

export const feedbackStore = new FeedbackStore();
