import { create } from 'zustand';
import type {
  ContactMessage,
  ContactMessageStatus,
  ContactReplyRecord,
} from '../contact/contactTypes';

interface ContactMessagesState {
  messages: ContactMessage[];
  unreadCount: number;
  busy: boolean;
  error: string | null;

  loadMessages: (token: string | null) => Promise<void>;
  updateStatus: (
    token: string | null,
    id: string,
    status: ContactMessageStatus
  ) => Promise<boolean>;
  sendReply: (
    token: string | null,
    id: string,
    body: string,
    senderName?: string
  ) => Promise<{
    ok: boolean;
    emailSent: boolean;
    emailProvider?: string | null;
    reply?: ContactReplyRecord;
    error?: string;
  }>;
  deleteMessage: (token: string | null, id: string) => Promise<boolean>;
}

function countUnread(list: readonly ContactMessage[]): number {
  return list.filter((m) => m.status === 'unread').length;
}

export const useContactMessagesStore = create<ContactMessagesState>((set, get) => ({
  messages: [],
  unreadCount: 0,
  busy: false,
  error: null,

  loadMessages: async (token) => {
    if (!token) return;
    set({ busy: true, error: null });
    try {
      const res = await fetch('/api/admin/messages', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as
        | { messages?: ContactMessage[]; unreadCount?: number; error?: string }
        | null;
      if (!res.ok) {
        set({
          busy: false,
          error: data?.error ?? 'Could not load inbox messages.',
        });
        return;
      }
      const list = Array.isArray(data?.messages) ? data.messages : [];
      set({
        messages: list,
        unreadCount:
          typeof data?.unreadCount === 'number'
            ? data.unreadCount
            : countUnread(list),
        busy: false,
        error: null,
      });
    } catch {
      set({ busy: false, error: 'Could not reach the server.' });
    }
  },

  updateStatus: async (token, id, status) => {
    if (!token) return false;
    set({ error: null });
    try {
      const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => null)) as
        | { message?: ContactMessage; error?: string }
        | null;
      if (!res.ok || !data?.message) {
        set({ error: data?.error ?? 'Could not update message status.' });
        return false;
      }
      const next = get().messages.map((m) => (m.id === id ? data.message! : m));
      set({ messages: next, unreadCount: countUnread(next) });
      return true;
    } catch {
      set({ error: 'Network error while updating message status.' });
      return false;
    }
  },

  sendReply: async (token, id, body, senderName) => {
    if (!token) {
      return { ok: false, emailSent: false, error: 'Not signed in.' };
    }
    set({ error: null });
    try {
      const res = await fetch(
        `/api/admin/messages/${encodeURIComponent(id)}/reply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ body, senderName }),
        }
      );
      const data = (await res.json().catch(() => null)) as
        | {
            message?: ContactMessage;
            reply?: ContactReplyRecord;
            emailSent?: boolean;
            emailProvider?: string | null;
            error?: string;
          }
        | null;
      if (!res.ok || !data?.message) {
        const err = data?.error ?? 'Could not send reply.';
        set({ error: err });
        return { ok: false, emailSent: false, error: err };
      }
      const next = get().messages.map((m) => (m.id === id ? data.message! : m));
      set({ messages: next, unreadCount: countUnread(next) });
      return {
        ok: true,
        emailSent: Boolean(data.emailSent),
        emailProvider: data.emailProvider,
        reply: data.reply,
      };
    } catch {
      const err = 'Network error while sending reply.';
      set({ error: err });
      return { ok: false, emailSent: false, error: err };
    }
  },

  deleteMessage: async (token, id) => {
    if (!token) return false;
    set({ error: null });
    try {
      const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        set({ error: data?.error ?? 'Could not delete message.' });
        return false;
      }
      const next = get().messages.filter((m) => m.id !== id);
      set({ messages: next, unreadCount: countUnread(next) });
      return true;
    } catch {
      set({ error: 'Network error while deleting message.' });
      return false;
    }
  },
}));
