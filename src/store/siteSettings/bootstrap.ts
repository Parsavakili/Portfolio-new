import type { StoreApi } from 'zustand';
import type { CmsItemRecord } from '../../cms/cmsTypes';
import { isTransientNetworkError } from '../../utils/networkErrors';
import { DEFAULT_SITE_SETTINGS } from './defaults';
import { sanitizeSiteSettings } from './sanitizeAiSettings';
import {
  normalizeCmsRecord,
  parseJsonSafe,
  writeCachedCmsItems,
  writeCachedSettings,
} from './storage';
import type { SiteSettingsState } from './types';

export type BootstrapConsumer = (products: unknown[]) => void;

let initialized = false;
let bootstrapShopConsumer: BootstrapConsumer | null = null;
let bootstrapPromise: Promise<boolean> | null = null;

export function registerBootstrapShopConsumer(fn: BootstrapConsumer): void {
  bootstrapShopConsumer = fn;
}

export function getBootstrapPromise(): Promise<boolean> | null {
  return bootstrapPromise;
}

export async function fetchPublicBootstrap(
  store: StoreApi<SiteSettingsState>
): Promise<boolean> {
  try {
    const res = await fetch('/api/bootstrap', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await parseJsonSafe<{
      settings?: {
        exists: boolean;
        settings: Record<string, unknown> | null;
        updatedAt: string | null;
      };
      cmsItems?: Record<string, Record<string, unknown>>;
      products?: unknown[];
    }>(res);
    if (!data) return false;

    if (data.settings) {
      if (data.settings.exists && data.settings.settings) {
        const sanitized = sanitizeSiteSettings(data.settings.settings);
        writeCachedSettings(sanitized);
        store.setState({
          settings: sanitized,
          hasRemoteOverrides: true,
          settingsLoaded: true,
          lastSavedAt: data.settings.updatedAt,
        });
      } else {
        writeCachedSettings(null);
        store.setState({
          settings: DEFAULT_SITE_SETTINGS,
          hasRemoteOverrides: false,
          settingsLoaded: true,
          lastSavedAt: null,
        });
      }
    } else {
      store.setState({ settingsLoaded: true });
    }

    if (data.cmsItems && typeof data.cmsItems === 'object') {
      const nextMap: Record<string, CmsItemRecord> = {};
      for (const [id, raw] of Object.entries(data.cmsItems)) {
        nextMap[id] = normalizeCmsRecord(id, raw);
      }
      writeCachedCmsItems(nextMap);
      store.setState({ cmsItemsMap: nextMap, cmsLoaded: true });
    } else {
      store.setState({ cmsLoaded: true });
    }

    if (Array.isArray(data.products) && bootstrapShopConsumer) {
      bootstrapShopConsumer(data.products);
    }

    return true;
  } catch (error) {
    if (!isTransientNetworkError(error)) {
      console.warn('Could not load bootstrap data:', error);
    }
    return false;
  }
}

export function createInitSiteSettingsSync(
  store: StoreApi<SiteSettingsState>
): () => void {
  return function initSiteSettingsSync(): void {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;

    const state = store.getState();
    const params = new URLSearchParams(window.location.search);
    const wantsAdmin =
      params.get('admin') === '1' || window.location.hash === '#admin';
    if (wantsAdmin) {
      state.openAdminModal();
    }

    // Single combined request for settings + CMS + shop catalog
    bootstrapPromise = fetchPublicBootstrap(store).then((ok) => {
      if (!ok) {
        void store.getState().loadSettings();
        void store.getState().loadCmsItems(false);
      }
      return ok;
    });

    // Skip /api/auth/status on initial boot for regular visitors (no stored session);
    // openAdminModal() checks auth status automatically whenever the admin opens the panel.
    if (state.sessionToken && !wantsAdmin) {
      void state.fetchAuthStatus();
    }

    window.addEventListener('online', () => {
      const current = store.getState();
      void fetchPublicBootstrap(store).then((ok) => {
        if (!ok) {
          void current.loadSettings();
          void current.loadCmsItems(current.isAdmin);
        }
      });
      if (current.sessionToken || current.adminModalOpen) {
        void current.fetchAuthStatus();
      }
    });
  };
}
