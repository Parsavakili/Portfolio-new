import { create } from 'zustand';
import {
  normalizeAdminGuestbookEntry,
  normalizePublicGuestbookEntry,
  validateGuestbookSubmission,
  type AdminGuestbookEntry,
  type PublicGuestbookEntry,
} from '../guestbook/guestbookTypes';

interface GuestbookState {
  /** Approved entries shown on the public page. */
  entries: PublicGuestbookEntry[];
  entriesLoaded: boolean;
  entriesBusy: boolean;
  entriesError: string | null;

  /** Admin moderation list (pending + approved + rejected). */
  adminEntries: AdminGuestbookEntry[];
  adminBusy: boolean;
  adminError: string | null;

  /** Result of the last public submission, for the form UI. */
  submitBusy: boolean;
  submitDone: boolean;
  submitError: string | null;

  loadEntries: () => Promise<void>;
  submitEntry: (input: {
    name: string;
    message: string;
    contact: string;
    elapsedMs: number;
    honeypot: string;
  }) => Promise<boolean>;
  resetSubmitState: () => void;

  loadAdminEntries: (token: string | null) => Promise<void>;
  moderateEntry: (
    token: string | null,
    id: string,
    patch: {
      status?: 'pending' | 'approved' | 'rejected';
      adminReply?: string;
      moderationNote?: string;
    }
  ) => Promise<boolean>;
  deleteEntry: (token: string | null, id: string) => Promise<boolean>;
}

export const useGuestbookStore = create<GuestbookState>((set, get) => ({
  entries: [],
  entriesLoaded: false,
  entriesBusy: false,
  entriesError: null,

  adminEntries: [],
  adminBusy: false,
  adminError: null,

  submitBusy: false,
  submitDone: false,
  submitError: null,

  loadEntries: async () => {
    set({ entriesBusy: true, entriesError: null });
    try {
      const res = await fetch('/api/guestbook');
      if (!res.ok) {
        set({ entriesBusy: false, entriesLoaded: true, entriesError: 'Could not load messages.' });
        return;
      }
      const data = (await res.json()) as { entries?: unknown[] };
      const normalized = Array.isArray(data.entries)
        ? data.entries
            .map(normalizePublicGuestbookEntry)
            .filter((item): item is PublicGuestbookEntry => item !== null)
        : [];
      set({
        entries: normalized,
        entriesBusy: false,
        entriesLoaded: true,
        entriesError: null,
      });
    } catch {
      set({
        entriesBusy: false,
        entriesLoaded: true,
        entriesError: 'Could not reach the server.',
      });
    }
  },

  resetSubmitState: () => set({ submitDone: false, submitError: null }),

  submitEntry: async ({ name, message, contact, elapsedMs, honeypot }) => {
    // Local pre-check only to give fast feedback; the server re-validates and is
    // the authority on every rule.
    const local = validateGuestbookSubmission({ name, message, contact });
    if (!local.ok) {
      set({ submitError: local.error, submitDone: false });
      return false;
    }
    set({ submitBusy: true, submitError: null, submitDone: false });
    try {
      const res = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: local.value.name,
          message: local.value.message,
          contact: local.value.contact,
          elapsedMs,
          website: honeypot,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (res.status === 429) {
        set({
          submitBusy: false,
          submitError:
            data?.error ?? 'Too many messages from this address. Please try again later.',
        });
        return false;
      }
      if (!res.ok) {
        set({
          submitBusy: false,
          submitError: data?.error ?? 'Could not send your message.',
        });
        return false;
      }
      set({ submitBusy: false, submitDone: true, submitError: null });
      return true;
    } catch {
      set({
        submitBusy: false,
        submitError: 'Could not reach the server. Please try again.',
      });
      return false;
    }
  },

  loadAdminEntries: async (token) => {
    if (!token) {
      set({ adminEntries: [], adminError: 'Admin sign-in required.' });
      return;
    }
    set({ adminBusy: true, adminError: null });
    try {
      const res = await fetch('/api/guestbook/admin', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as
        | { entries?: unknown[]; error?: string }
        | null;
      if (!res.ok) {
        set({ adminBusy: false, adminError: data?.error ?? 'Could not load messages.' });
        return;
      }
      const normalized = Array.isArray(data?.entries)
        ? data.entries
            .map(normalizeAdminGuestbookEntry)
            .filter((item): item is AdminGuestbookEntry => item !== null)
        : [];
      set({
        adminEntries: normalized,
        adminBusy: false,
        adminError: null,
      });
    } catch {
      set({ adminBusy: false, adminError: 'Could not reach the server.' });
    }
  },

  moderateEntry: async (token, id, patch) => {
    if (!token) {
      set({ adminError: 'Admin sign-in required.' });
      return false;
    }
    set({ adminBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/guestbook/admin/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => null)) as
        | { entry?: unknown; error?: string }
        | null;
      const updated = normalizeAdminGuestbookEntry(data?.entry);
      if (!res.ok || !updated) {
        set({ adminBusy: false, adminError: data?.error ?? 'Could not update the entry.' });
        return false;
      }
      set((state) => ({
        adminEntries: state.adminEntries.map((e) => (e.id === id ? updated : e)),
        adminBusy: false,
      }));
      // Approving/replying changes what the public page shows.
      void get().loadEntries();
      return true;
    } catch {
      set({ adminBusy: false, adminError: 'Could not reach the server.' });
      return false;
    }
  },

  deleteEntry: async (token, id) => {
    if (!token) {
      set({ adminError: 'Admin sign-in required.' });
      return false;
    }
    set({ adminBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/guestbook/admin/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        set({ adminBusy: false, adminError: data?.error ?? 'Could not delete the entry.' });
        return false;
      }
      set((state) => ({
        adminEntries: state.adminEntries.filter((e) => e.id !== id),
        adminBusy: false,
      }));
      void get().loadEntries();
      return true;
    } catch {
      set({ adminBusy: false, adminError: 'Could not reach the server.' });
      return false;
    }
  },
}));
