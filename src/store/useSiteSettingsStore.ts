import { create } from 'zustand';
import { createAuthActions } from './siteSettings/authActions';
import {
  createInitSiteSettingsSync,
  getBootstrapPromise,
  registerBootstrapShopConsumer,
} from './siteSettings/bootstrap';
import {
  DEFAULT_PROJECT_CATEGORIES,
  DEFAULT_SITE_SETTINGS,
  PROJECT_CATEGORY_MAX,
  SITE_SETTINGS_LIMITS,
} from './siteSettings/defaults';
import {
  clampProjectCategories,
  clampSectionOrder,
  describeSettingsChanges,
} from './siteSettings/normalizationHelpers';
import { sanitizeSiteSettings } from './siteSettings/sanitizeAiSettings';
import { createSettingsCmsActions } from './siteSettings/settingsCmsActions';
import {
  readCachedCmsItems,
  readCachedSettings,
  readSessionToken,
} from './siteSettings/storage';
import {
  SECTION_ORDER_IDS,
  type AdminAuthMethod,
  type AiRoutingMode,
  type ProjectCategorySetting,
  type SectionOrderId,
  type SiteSettings,
  type SiteSettingsState,
  type StorageBackend,
  type StorageIssue,
} from './siteSettings/types';

export {
  DEFAULT_PROJECT_CATEGORIES,
  DEFAULT_SITE_SETTINGS,
  PROJECT_CATEGORY_MAX,
  SECTION_ORDER_IDS,
  SITE_SETTINGS_LIMITS,
  clampProjectCategories,
  clampSectionOrder,
  describeSettingsChanges,
  getBootstrapPromise,
  registerBootstrapShopConsumer,
  sanitizeSiteSettings,
};

export type {
  AdminAuthMethod,
  AiRoutingMode,
  ProjectCategorySetting,
  SectionOrderId,
  SiteSettings,
  StorageBackend,
  StorageIssue,
};

const initialCachedSettings = readCachedSettings();
const initialCachedCms = readCachedCmsItems();
const initialSessionToken = readSessionToken();

export const useSiteSettingsStore = create<SiteSettingsState>((set, get) => ({
  settings: initialCachedSettings ?? DEFAULT_SITE_SETTINGS,
  hasRemoteOverrides: Boolean(initialCachedSettings),
  settingsLoaded: false,
  lastSavedAt: null,
  lastAdjustments: [],

  cmsItemsMap: initialCachedCms,
  cmsLoaded: false,
  cmsBusy: false,

  adminModalOpen: false,
  sessionToken: initialSessionToken,
  authReady: false,
  authChecking: true,
  apiUnavailable: false,
  needsSetup: false,
  envOverrideActive: false,
  storageEphemeral: false,
  storageBackend: 'json-tmp',
  storageIssue: null,
  isAdmin: false,
  authMethod: null,
  adminIdentity: null,
  adminUsername: null,
  authBusy: false,
  authNotice: null,
  lockoutUntilMs: null,
  saveBusy: false,
  errorMessage: null,

  openAdminModal: () => {
    const alreadyAuthenticated = get().isAdmin && Boolean(get().sessionToken);
    set({
      adminModalOpen: true,
      errorMessage: null,
      authNotice: null,
      ...(alreadyAuthenticated ? {} : { authChecking: true }),
    });
    void get().fetchAuthStatus();
    void get().loadSettings();
    void get().loadCmsItems(get().isAdmin);
  },
  closeAdminModal: () =>
    set({ adminModalOpen: false, errorMessage: null, authNotice: null }),
  clearError: () => set({ errorMessage: null }),
  clearAuthNotice: () => set({ authNotice: null }),
  clearLockoutIfExpired: () => {
    const until = get().lockoutUntilMs;
    if (until && until <= Date.now()) {
      set({ lockoutUntilMs: null });
    }
  },

  ...createAuthActions(set, get),
  ...createSettingsCmsActions(set, get),
}));

export const initSiteSettingsSync =
  createInitSiteSettingsSync(useSiteSettingsStore);
