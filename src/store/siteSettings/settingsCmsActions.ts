import {
  isValidCmsDocId,
  sanitizeCmsItemPayload,
  type CmsItemRecord,
} from '../../cms/cmsTypes';
import { isTransientNetworkError } from '../../utils/networkErrors';
import { DEFAULT_SITE_SETTINGS } from './defaults';
import { describeSettingsChanges } from './normalizationHelpers';
import { sanitizeSiteSettings } from './sanitizeAiSettings';
import {
  authHeaders,
  normalizeCmsRecord,
  parseJsonSafe,
  writeCachedCmsItems,
  writeCachedSettings,
  writeSessionToken,
} from './storage';
import type {
  SiteSettingsGet,
  SiteSettingsSet,
  SiteSettingsState,
} from './types';

export type SettingsCmsActionsSlice = Pick<
  SiteSettingsState,
  | 'loadSettings'
  | 'loadCmsItems'
  | 'saveSettings'
  | 'applyRemoteSettings'
  | 'resetSettingsToDefaults'
  | 'saveCmsItem'
  | 'deleteCmsItem'
  | 'restoreCmsItem'
  | 'swapCmsItemOrder'
  | 'resetAllCmsItems'
  | 'importFullBackup'
>;

export function createSettingsCmsActions(
  set: SiteSettingsSet,
  get: SiteSettingsGet
): SettingsCmsActionsSlice {
  return {
    loadSettings: async () => {
      try {
        const res = await fetch('/api/settings', { cache: 'no-store' });
        const data = await parseJsonSafe<{
          exists: boolean;
          settings: Record<string, unknown> | null;
          updatedAt: string | null;
        }>(res);
        if (!res.ok || !data) {
          set({ settingsLoaded: true });
          return;
        }
        if (data.exists && data.settings) {
          const sanitized = sanitizeSiteSettings(data.settings);
          writeCachedSettings(sanitized);
          set({
            settings: sanitized,
            hasRemoteOverrides: true,
            settingsLoaded: true,
            lastSavedAt: data.updatedAt,
          });
        } else {
          writeCachedSettings(null);
          set({
            settings: DEFAULT_SITE_SETTINGS,
            hasRemoteOverrides: false,
            settingsLoaded: true,
            lastSavedAt: null,
          });
        }
      } catch (error) {
        if (!isTransientNetworkError(error)) {
          console.warn('Could not load site settings:', error);
        }
        set({ settingsLoaded: true });
      }
    },

    loadCmsItems: async (asAdmin = false) => {
      try {
        const token = asAdmin ? get().sessionToken : null;
        const res = await fetch('/api/cms', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await parseJsonSafe<{
          items: Record<string, Record<string, unknown>>;
        }>(res);
        if (!res.ok || !data || !data.items) {
          set({ cmsLoaded: true });
          return;
        }
        const nextMap: Record<string, CmsItemRecord> = {};
        for (const [id, raw] of Object.entries(data.items)) {
          nextMap[id] = normalizeCmsRecord(id, raw);
        }
        writeCachedCmsItems(nextMap);
        set({ cmsItemsMap: nextMap, cmsLoaded: true });
      } catch (error) {
        if (!isTransientNetworkError(error)) {
          console.warn('Could not load CMS items:', error);
        }
        set({ cmsLoaded: true });
      }
    },

    saveSettings: async (next) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to save changes.' });
        return false;
      }
      set({ saveBusy: true, errorMessage: null });
      const sanitized = sanitizeSiteSettings(next);
      const localAdjustments = describeSettingsChanges(
        next as unknown as Record<string, unknown>,
        sanitized as unknown as Record<string, unknown>
      );
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: authHeaders(token),
          body: JSON.stringify(sanitized),
        });
        const data = await parseJsonSafe<{
          settings?: Record<string, unknown>;
          updatedAt?: string;
          error?: string;
          adjusted?: Array<{ field: string; note: string }>;
        }>(res);

        if (!res.ok) {
          if (res.status === 401) {
            writeSessionToken(null);
            set({ sessionToken: null, isAdmin: false, authMethod: null });
          }
          set({
            saveBusy: false,
            errorMessage: data?.error ?? 'Failed to save site settings.',
          });
          return false;
        }

        const saved = data?.settings
          ? sanitizeSiteSettings(data.settings)
          : sanitized;
        writeCachedSettings(saved);
        set({
          settings: saved,
          hasRemoteOverrides: true,
          lastSavedAt: data?.updatedAt ?? new Date().toISOString(),
          lastAdjustments: [
            ...localAdjustments,
            ...(Array.isArray(data?.adjusted) ? data.adjusted : []),
          ],
          saveBusy: false,
        });
        return true;
      } catch (error) {
        set({
          saveBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to save settings.',
        });
        return false;
      }
    },

    applyRemoteSettings: (raw, updatedAt) => {
      if (!raw) {
        writeCachedSettings(null);
        set({
          settings: DEFAULT_SITE_SETTINGS,
          hasRemoteOverrides: false,
          settingsLoaded: true,
          lastSavedAt: null,
        });
        return;
      }
      const sanitized = sanitizeSiteSettings(raw);
      writeCachedSettings(sanitized);
      set((state) => ({
        settings: sanitized,
        hasRemoteOverrides: true,
        settingsLoaded: true,
        lastSavedAt: updatedAt ?? state.lastSavedAt ?? new Date().toISOString(),
      }));
    },

    resetSettingsToDefaults: async () => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to reset settings.' });
        return false;
      }
      set({ saveBusy: true, errorMessage: null });
      try {
        const res = await fetch('/api/settings', {
          method: 'DELETE',
          headers: authHeaders(token),
        });
        if (!res.ok) {
          const data = await parseJsonSafe<{ error?: string }>(res);
          set({
            saveBusy: false,
            errorMessage: data?.error ?? 'Failed to reset settings.',
          });
          return false;
        }
        writeCachedSettings(null);
        set({
          settings: DEFAULT_SITE_SETTINGS,
          hasRemoteOverrides: false,
          lastSavedAt: null,
          saveBusy: false,
        });
        return true;
      } catch (error) {
        set({
          saveBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to reset settings.',
        });
        return false;
      }
    },

    saveCmsItem: async (item) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to save content.' });
        return false;
      }
      if (!isValidCmsDocId(item.id)) {
        set({ errorMessage: `Invalid item ID: ${item.id}` });
        return false;
      }
      set({ cmsBusy: true, errorMessage: null });
      const sanitized = sanitizeCmsItemPayload(item);
      try {
        const res = await fetch(`/api/cms/${encodeURIComponent(item.id)}`, {
          method: 'PUT',
          headers: authHeaders(token),
          body: JSON.stringify(sanitized),
        });
        const data = await parseJsonSafe<{
          item?: Record<string, unknown>;
          error?: string;
        }>(res);
        if (!res.ok) {
          set({
            cmsBusy: false,
            errorMessage: data?.error ?? 'Failed to save item.',
          });
          return false;
        }
        const nextRecord: CmsItemRecord = {
          ...(data?.item ? normalizeCmsRecord(item.id, data.item) : sanitized),
          id: item.id,
          isBuiltIn: item.isBuiltIn,
          isOverridden: true,
        };
        set((state) => {
          const nextMap = { ...state.cmsItemsMap, [item.id]: nextRecord };
          writeCachedCmsItems(nextMap);
          return { cmsItemsMap: nextMap, cmsBusy: false };
        });
        return true;
      } catch (error) {
        set({
          cmsBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to save item.',
        });
        return false;
      }
    },

    deleteCmsItem: async (item) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to delete content.' });
        return false;
      }
      if (!isValidCmsDocId(item.id)) {
        set({ errorMessage: `Invalid item ID: ${item.id}` });
        return false;
      }
      set({ cmsBusy: true, errorMessage: null });

      try {
        if (item.isBuiltIn) {
          const tombstone = sanitizeCmsItemPayload({
            ...item,
            deleted: true,
            isPublic: true,
          });
          const res = await fetch(`/api/cms/${encodeURIComponent(item.id)}`, {
            method: 'PUT',
            headers: authHeaders(token),
            body: JSON.stringify(tombstone),
          });
          if (!res.ok) {
            const data = await parseJsonSafe<{ error?: string }>(res);
            set({
              cmsBusy: false,
              errorMessage: data?.error ?? 'Failed to hide item.',
            });
            return false;
          }
          set((state) => {
            const nextMap = {
              ...state.cmsItemsMap,
              [item.id]: {
                ...tombstone,
                id: item.id,
                isBuiltIn: true,
                isOverridden: true,
              },
            };
            writeCachedCmsItems(nextMap);
            return { cmsItemsMap: nextMap, cmsBusy: false };
          });
        } else {
          const res = await fetch(`/api/cms/${encodeURIComponent(item.id)}`, {
            method: 'DELETE',
            headers: authHeaders(token),
          });
          if (!res.ok) {
            const data = await parseJsonSafe<{ error?: string }>(res);
            set({
              cmsBusy: false,
              errorMessage: data?.error ?? 'Failed to delete item.',
            });
            return false;
          }
          set((state) => {
            const next = { ...state.cmsItemsMap };
            delete next[item.id];
            writeCachedCmsItems(next);
            return { cmsItemsMap: next, cmsBusy: false };
          });
        }
        return true;
      } catch (error) {
        set({
          cmsBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to delete item.',
        });
        return false;
      }
    },

    restoreCmsItem: async (itemId) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to restore content.' });
        return false;
      }
      if (!isValidCmsDocId(itemId)) return false;
      set({ cmsBusy: true, errorMessage: null });
      try {
        const res = await fetch(`/api/cms/${encodeURIComponent(itemId)}`, {
          method: 'DELETE',
          headers: authHeaders(token),
        });
        if (!res.ok) {
          const data = await parseJsonSafe<{ error?: string }>(res);
          set({
            cmsBusy: false,
            errorMessage: data?.error ?? 'Failed to restore item.',
          });
          return false;
        }
        set((state) => {
          const next = { ...state.cmsItemsMap };
          delete next[itemId];
          writeCachedCmsItems(next);
          return { cmsItemsMap: next, cmsBusy: false };
        });
        return true;
      } catch (error) {
        set({
          cmsBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to restore item.',
        });
        return false;
      }
    },

    swapCmsItemOrder: async (a, b) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to reorder content.' });
        return false;
      }
      if (!isValidCmsDocId(a.id) || !isValidCmsDocId(b.id)) return false;

      set({ cmsBusy: true, errorMessage: null });
      const nextOrderA =
        b.sortOrder === a.sortOrder ? a.sortOrder + 5 : b.sortOrder;
      const nextOrderB = a.sortOrder;

      const payloadA = sanitizeCmsItemPayload({ ...a, sortOrder: nextOrderA });
      const payloadB = sanitizeCmsItemPayload({ ...b, sortOrder: nextOrderB });

      try {
        const res = await fetch('/api/cms/reorder', {
          method: 'POST',
          headers: authHeaders(token),
          body: JSON.stringify({
            items: [
              { id: a.id, ...payloadA },
              { id: b.id, ...payloadB },
            ],
          }),
        });
        if (!res.ok) {
          const data = await parseJsonSafe<{ error?: string }>(res);
          set({
            cmsBusy: false,
            errorMessage: data?.error ?? 'Failed to reorder items.',
          });
          return false;
        }

        set((state) => {
          const nextMap = {
            ...state.cmsItemsMap,
            [a.id]: {
              ...payloadA,
              id: a.id,
              isBuiltIn: a.isBuiltIn,
              isOverridden: true,
            },
            [b.id]: {
              ...payloadB,
              id: b.id,
              isBuiltIn: b.isBuiltIn,
              isOverridden: true,
            },
          };
          writeCachedCmsItems(nextMap);
          return { cmsItemsMap: nextMap, cmsBusy: false };
        });
        return true;
      } catch (error) {
        set({
          cmsBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to reorder items.',
        });
        return false;
      }
    },

    resetAllCmsItems: async () => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to reset content.' });
        return false;
      }
      set({ cmsBusy: true, errorMessage: null });
      try {
        const res = await fetch('/api/cms/reset', {
          method: 'POST',
          headers: authHeaders(token),
        });
        if (!res.ok) {
          const data = await parseJsonSafe<{ error?: string }>(res);
          set({
            cmsBusy: false,
            errorMessage: data?.error ?? 'Failed to reset CMS content.',
          });
          return false;
        }
        writeCachedCmsItems({});
        set({ cmsItemsMap: {}, cmsBusy: false });
        return true;
      } catch (error) {
        set({
          cmsBusy: false,
          errorMessage:
            error instanceof Error
              ? error.message
              : 'Failed to reset CMS content.',
        });
        return false;
      }
    },

    importFullBackup: async (backup) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({ errorMessage: 'Admin sign-in required to import backup.' });
        return false;
      }
      set({ saveBusy: true, cmsBusy: true, errorMessage: null });
      try {
        const res = await fetch('/api/backup/import', {
          method: 'POST',
          headers: authHeaders(token),
          body: JSON.stringify(backup),
        });
        const data = await parseJsonSafe<{
          settings?: Record<string, unknown> | null;
          cmsItems?: Record<string, Record<string, unknown>>;
          updatedAt?: string;
          error?: string;
        }>(res);
        if (!res.ok) {
          set({
            saveBusy: false,
            cmsBusy: false,
            errorMessage: data?.error ?? 'Failed to import backup.',
          });
          return false;
        }

        const nextSettings = data?.settings
          ? sanitizeSiteSettings(data.settings)
          : get().settings;
        const nextCmsMap = { ...get().cmsItemsMap };
        if (data?.cmsItems) {
          for (const [id, raw] of Object.entries(data.cmsItems)) {
            nextCmsMap[id] = normalizeCmsRecord(id, raw);
          }
        }
        if (data?.settings) writeCachedSettings(nextSettings);
        writeCachedCmsItems(nextCmsMap);
        set({
          settings: nextSettings,
          hasRemoteOverrides:
            Boolean(data?.settings) || get().hasRemoteOverrides,
          cmsItemsMap: nextCmsMap,
          lastSavedAt: data?.updatedAt ?? new Date().toISOString(),
          saveBusy: false,
          cmsBusy: false,
        });
        return true;
      } catch (error) {
        set({
          saveBusy: false,
          cmsBusy: false,
          errorMessage:
            error instanceof Error ? error.message : 'Failed to import backup.',
        });
        return false;
      }
    },
  };
}
