import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CmsItemRecord } from '../../../cms/cmsTypes';
import { usePortfolioI18n } from '../../../i18n/translations';
import { useBlogStore } from '../../../store/useBlogStore';
import { useContactMessagesStore } from '../../../store/useContactMessagesStore';
import { useGuestbookStore } from '../../../store/useGuestbookStore';
import { useShopStore } from '../../../store/useShopStore';
import {
  DEFAULT_SITE_SETTINGS,
  describeSettingsChanges,
  sanitizeSiteSettings,
  useSiteSettingsStore,
  type SiteSettings,
} from '../../../store/useSiteSettingsStore';
import { getActiveSpaceEngine } from '../../../three/engine/engineBridge';
import { useBodyScrollLock } from '../../../utils/scrollLock';
import { applySiteAppearanceToRoot } from '../../../utils/siteAppearance';
import { useAccessibleDialog } from '../../../utils/useAccessibleDialog';
import { searchAdminSettings } from '../adminSearchCatalog';
import {
  buildAdminTabGroups,
  IMMEDIATE_PERSIST_KEYS,
  roundToTwo,
  SETTINGS_TABS_SET,
  TAB_SETTINGS_KEYS,
  type AdminTab,
  type SliderFieldKey,
} from './adminTabConfig';

export function useAdminPanelController() {
  const { language, isRtl, data } = usePortfolioI18n();
  const isFa = language === 'fa';

  useBodyScrollLock(true);

  const settings = useSiteSettingsStore((s) => s.settings);
  const cmsItemsMap = useSiteSettingsStore((s) => s.cmsItemsMap);
  const hasRemoteOverrides = useSiteSettingsStore((s) => s.hasRemoteOverrides);
  const lastSavedAt = useSiteSettingsStore((s) => s.lastSavedAt);
  const authReady = useSiteSettingsStore((s) => s.authReady);
  const authChecking = useSiteSettingsStore((s) => s.authChecking);
  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const authMethod = useSiteSettingsStore((s) => s.authMethod);
  const adminIdentity = useSiteSettingsStore((s) => s.adminIdentity);
  const adminUsername = useSiteSettingsStore((s) => s.adminUsername);
  const needsSetup = useSiteSettingsStore((s) => s.needsSetup);
  const envOverrideActive = useSiteSettingsStore((s) => s.envOverrideActive);
  const authBusy = useSiteSettingsStore((s) => s.authBusy);
  const authNotice = useSiteSettingsStore((s) => s.authNotice);
  const saveBusy = useSiteSettingsStore((s) => s.saveBusy);
  const cmsBusy = useSiteSettingsStore((s) => s.cmsBusy);
  const errorMessage = useSiteSettingsStore((s) => s.errorMessage);
  const lastAdjustments = useSiteSettingsStore((s) => s.lastAdjustments);

  const closeAdminModal = useSiteSettingsStore((s) => s.closeAdminModal);
  const clearError = useSiteSettingsStore((s) => s.clearError);
  const clearAuthNotice = useSiteSettingsStore((s) => s.clearAuthNotice);
  const setupManualAdmin = useSiteSettingsStore((s) => s.setupManualAdmin);
  const updateManualCredentials = useSiteSettingsStore((s) => s.updateManualCredentials);
  const signOutAdmin = useSiteSettingsStore((s) => s.signOutAdmin);
  const saveSettings = useSiteSettingsStore((s) => s.saveSettings);
  const resetSettingsToDefaults = useSiteSettingsStore((s) => s.resetSettingsToDefaults);
  const resetAllCmsItems = useSiteSettingsStore((s) => s.resetAllCmsItems);
  const importFullBackup = useSiteSettingsStore((s) => s.importFullBackup);

  const [tab, setTab] = useState<AdminTab>('profile');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [dismissedAdjustmentsSig, setDismissedAdjustmentsSig] = useState<string | null>(null);
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [confirmResetCms, setConfirmResetCms] = useState(false);

  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const sidebarTabsRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const settingsSearchResults = useMemo(
    () => searchAdminSettings(settingsSearch, 8),
    [settingsSearch]
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showSavedNotice = (message: string, durationMs = 2600) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setSavedNotice(message);
    noticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(null);
      noticeTimerRef.current = null;
    }, durationMs);
  };

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    setMobileNavOpen(false);
    setConfirmResetSettings(false);
    setConfirmResetCms(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  };

  // Badge counts & admin collection preloading
  const shopOrders = useShopStore((s) => s.orders);
  const loadShopOrders = useShopStore((s) => s.loadOrders);
  const adminReviews = useShopStore((s) => s.adminReviews);
  const loadAdminReviews = useShopStore((s) => s.loadAdminReviews);
  const guestbookAdminEntries = useGuestbookStore((s) => s.adminEntries);
  const loadGuestbookAdmin = useGuestbookStore((s) => s.loadAdminEntries);
  const unreadMessagesCount = useContactMessagesStore((s) => s.unreadCount);
  const loadContactMessages = useContactMessagesStore((s) => s.loadMessages);
  const blogAdminComments = useBlogStore((s) => s.adminComments);
  const loadBlogAdminComments = useBlogStore((s) => s.loadAdminComments);

  const pendingOrdersCount = shopOrders.filter(
    (o) => o.status === 'pending' || o.paymentStatus === 'submitted'
  ).length;
  const pendingReviewsCount = adminReviews.filter((r) => r.status === 'pending').length;
  const pendingGuestbookCount = guestbookAdminEntries.filter((e) => e.status === 'pending').length;
  const pendingBlogCommentsCount = blogAdminComments.filter((c) => c.status === 'pending').length;

  const loadedCollectionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isAdmin) {
      loadedCollectionsRef.current.clear();
      return;
    }
    const loaded = loadedCollectionsRef.current;
    const ensure = (key: string, fn: () => unknown) => {
      if (loaded.has(key)) return;
      loaded.add(key);
      void fn();
    };
    if (
      tab === 'shop_orders' ||
      tab === 'shop_analytics' ||
      tab === 'shop_customers' ||
      tab === 'shop_alerts'
    ) {
      ensure('orders', () => loadShopOrders());
    }
    if (tab === 'shop_products' || tab === 'shop_alerts') {
      ensure('reviews', () => loadAdminReviews());
    }
    if (tab === 'guestbook') {
      ensure('guestbook', () => loadGuestbookAdmin(sessionToken));
    }
    if (tab === 'messages') {
      ensure('messages', () => loadContactMessages(sessionToken));
    }
    if (tab === 'blog') {
      ensure('blogComments', () => loadBlogAdminComments('all'));
    }
  }, [
    isAdmin,
    tab,
    loadShopOrders,
    loadAdminReviews,
    loadGuestbookAdmin,
    loadContactMessages,
    loadBlogAdminComments,
    sessionToken,
  ]);

  const hasUnsavedRef = useRef(false);
  const confirmCloseOpenRef = useRef(false);
  const draftRef = useRef<SiteSettings>(settings);
  const saveRef = useRef<() => Promise<boolean>>(() => Promise.resolve(false));

  const prevSettingsRef = useRef<SiteSettings>(settings);
  useEffect(() => {
    const prevSaved = prevSettingsRef.current;
    prevSettingsRef.current = settings;
    setDraft((prevDraft) => {
      const nextDraft = { ...prevDraft };
      (Object.keys(settings) as Array<keyof SiteSettings>).forEach((k) => {
        if (JSON.stringify(prevDraft[k]) === JSON.stringify(prevSaved[k])) {
          (nextDraft as Record<string, unknown>)[k] = settings[k];
        }
      });
      return nextDraft;
    });
  }, [settings]);

  const applyAppearancePreview = (candidate: SiteSettings) => {
    if (typeof document === 'undefined') return;
    applySiteAppearanceToRoot(document.documentElement, candidate);
  };

  const applyEngineState = (candidate: SiteSettings) => {
    const engine = getActiveSpaceEngine();
    if (!engine) return;
    engine.setPcbBackgroundIntensity(candidate.pcbBackgroundIntensity);
    engine.setStarfieldOpacity(candidate.starfieldOpacity);
    engine.setAutoOrbitSpeed(candidate.autoOrbitSpeed);
    engine.setGlowIntensity(candidate.glowIntensity);
    engine.setPlanetOrbitSpeed(candidate.planetOrbitSpeed);
    engine.setSceneExposure(candidate.sceneExposure);
    engine.setFogDensityScale(candidate.fogDensityScale);
    engine.setSpaceBgColor(candidate.spaceBgColor);
    engine.setStarDensityScale(candidate.starDensityScale);
    engine.setCameraFov(candidate.cameraFov);
    engine.setEnableWheelSectorNav(candidate.enableWheelSectorNav);
    engine.setPreferredQualityTier(candidate.preferredQualityTier);
  };

  const restoreSavedPreview = () => {
    applyEngineState(settings);
    applyAppearancePreview(settings);
  };

  const requestCloseRef = useRef<() => void>(() => undefined);
  const handleClose = () => {
    setConfirmCloseOpen(false);
    restoreSavedPreview();
    closeAdminModal();
  };

  const requestClose = () => {
    if (!hasUnsavedRef.current) {
      handleClose();
      return;
    }
    setConfirmCloseOpen(true);
  };
  requestCloseRef.current = requestClose;
  confirmCloseOpenRef.current = confirmCloseOpen;

  const signInDialogRef = useAccessibleDialog(!isAdmin, handleClose);
  const adminDialogRef = useAccessibleDialog(isAdmin, () => {
    if (confirmCloseOpenRef.current) {
      setConfirmCloseOpen(false);
      return;
    }
    requestCloseRef.current();
  });
  const confirmCloseDialogRef = useAccessibleDialog(confirmCloseOpen, () =>
    setConfirmCloseOpen(false)
  );

  const isSettingsTab = SETTINGS_TABS_SET.has(tab);

  const hasUnsavedChanges = useMemo(
    () =>
      (Object.keys(DEFAULT_SITE_SETTINGS) as Array<keyof SiteSettings>).some(
        (key) => JSON.stringify(draft[key]) !== JSON.stringify(settings[key])
      ),
    [draft, settings]
  );

  hasUnsavedRef.current = hasUnsavedChanges;
  draftRef.current = draft;

  const tabHasDirtyChanges = useCallback(
    (tabId: AdminTab): boolean => {
      const keys = TAB_SETTINGS_KEYS[tabId];
      if (!keys || keys.length === 0) return false;
      return keys.some((key) => JSON.stringify(draft[key]) !== JSON.stringify(settings[key]));
    },
    [draft, settings]
  );

  const draftChanges = useMemo(
    () =>
      describeSettingsChanges(
        draft as unknown as Record<string, unknown>,
        sanitizeSiteSettings(draft as unknown as Record<string, unknown>) as unknown as Record<
          string,
          unknown
        >
      ),
    [draft]
  );

  const adjustmentsSignature = useMemo(() => JSON.stringify(lastAdjustments), [lastAdjustments]);
  const showAdjustmentsBanner =
    lastAdjustments.length > 0 && dismissedAdjustmentsSig !== adjustmentsSignature;

  const { tabGroups, activeTabMeta, activeGroupMeta } = useMemo(
    () =>
      buildAdminTabGroups(isFa, tab, {
        unreadMessagesCount,
        pendingGuestbookCount,
        pendingBlogCommentsCount,
        pendingReviewsCount,
        pendingOrdersCount,
      }),
    [
      isFa,
      tab,
      unreadMessagesCount,
      pendingGuestbookCount,
      pendingBlogCommentsCount,
      pendingReviewsCount,
      pendingOrdersCount,
    ]
  );

  const applyEnginePreview = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    const nextCandidate = { ...draftRef.current, [key]: value } as SiteSettings;
    if (
      key === 'accentColor' ||
      key === 'secondaryAccentColor' ||
      key === 'surfacePreset' ||
      key === 'fontPresetFa' ||
      key === 'fontPresetEn' ||
      key === 'fontScale' ||
      key === 'borderRadiusStyle' ||
      key === 'glassBlurStrength' ||
      key === 'enableLiquidButtonWave'
    ) {
      applyAppearancePreview(nextCandidate);
    }
    const engine = getActiveSpaceEngine();
    if (!engine) return;
    if (key === 'pcbBackgroundIntensity' && typeof value === 'number') {
      engine.setPcbBackgroundIntensity(value);
    } else if (key === 'starfieldOpacity' && typeof value === 'number') {
      engine.setStarfieldOpacity(value);
    } else if (key === 'autoOrbitSpeed' && typeof value === 'number') {
      engine.setAutoOrbitSpeed(value);
    } else if (key === 'glowIntensity' && typeof value === 'number') {
      engine.setGlowIntensity(value);
    } else if (key === 'planetOrbitSpeed' && typeof value === 'number') {
      engine.setPlanetOrbitSpeed(value);
    } else if (key === 'sceneExposure' && typeof value === 'number') {
      engine.setSceneExposure(value);
    } else if (key === 'fogDensityScale' && typeof value === 'number') {
      engine.setFogDensityScale(value);
    } else if (key === 'spaceBgColor' && typeof value === 'string') {
      engine.setSpaceBgColor(value);
    } else if (key === 'starDensityScale' && typeof value === 'number') {
      engine.setStarDensityScale(value);
    } else if (key === 'cameraFov' && typeof value === 'number') {
      engine.setCameraFov(value);
    } else if (key === 'enableWheelSectorNav' && typeof value === 'boolean') {
      engine.setEnableWheelSectorNav(value);
    } else if (key === 'preferredQualityTier' && typeof value === 'string') {
      engine.setPreferredQualityTier(value as SiteSettings['preferredQualityTier']);
    }
  };

  const persistSingleSetting = <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K],
    customNotice?: string
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    applyEnginePreview(key, value);
    void saveSettings({ ...settings, [key]: value }).then((ok) => {
      if (!ok) return;
      showSavedNotice(
        customNotice ??
          (isFa ? 'تغییر بلافاصله اعمال و ذخیره شد.' : 'Setting updated and saved live.'),
        2500
      );
    });
  };

  const applySettingsBatch = (patch: Partial<SiteSettings>, label: string) => {
    const nextDraft = { ...draftRef.current, ...patch };
    const nextSaved = { ...settings, ...patch };
    setDraft(nextDraft);
    applyAppearancePreview(nextDraft);
    applyEngineState(nextDraft);
    void saveSettings(nextSaved).then((ok) => {
      if (!ok) return;
      showSavedNotice(
        isFa ? `«${label}» اعمال و ذخیره شد.` : `"${label}" applied and saved.`,
        2800
      );
    });
  };

  const resetActiveTabToDefaults = () => {
    const keys = TAB_SETTINGS_KEYS[tab];
    if (!keys || keys.length === 0) return;
    const patch: Partial<SiteSettings> = {};
    for (const k of keys) {
      (patch as Record<string, unknown>)[k] = DEFAULT_SITE_SETTINGS[k];
    }
    applySettingsBatch(
      patch,
      isFa ? `بازنشانی ${activeTabMeta.label}` : `Reset ${activeTabMeta.label}`
    );
  };

  const updateField = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    if (IMMEDIATE_PERSIST_KEYS.has(key)) {
      persistSingleSetting(key, value);
      return;
    }
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(null);
    applyEnginePreview(key, value);
  };

  const persistSliderOnRelease = (
    key: SliderFieldKey,
    value: number,
    labelFa: string,
    labelEn: string
  ) => {
    const clean = roundToTwo(value);
    if (Math.abs((settings[key] as number) - clean) < 0.001) return;
    persistSingleSetting(
      key,
      clean as SiteSettings[SliderFieldKey],
      isFa ? `${labelFa} ذخیره شد.` : `${labelEn} saved.`
    );
  };

  const stepSlider = (
    key: SliderFieldKey,
    delta: number,
    min: number,
    max: number,
    labelFa: string,
    labelEn: string
  ) => {
    const current = draft[key] as number;
    const next = roundToTwo(Math.min(max, Math.max(min, current + delta)));
    persistSingleSetting(
      key,
      next as SiteSettings[SliderFieldKey],
      isFa ? `${labelFa} ذخیره شد.` : `${labelEn} saved.`
    );
  };

  const resetSlider = (key: SliderFieldKey, labelFa: string, labelEn: string) => {
    const def = DEFAULT_SITE_SETTINGS[key];
    persistSingleSetting(
      key,
      def as SiteSettings[SliderFieldKey],
      isFa ? `${labelFa} به پیش‌فرض برگردانده شد.` : `${labelEn} reset to default.`
    );
  };

  const handleSaveSettings = async () => {
    const ok = await saveSettings(draft);
    if (ok) {
      showSavedNotice(
        isFa ? 'تنظیمات با موفقیت در دیتابیس ذخیره شد.' : 'Site settings saved live.',
        3000
      );
    }
    return ok;
  };
  saveRef.current = handleSaveSettings;

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleExportBackup = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      settings,
      cmsItems: Object.values(cmsItemsMap),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSavedNotice(isFa ? 'فایل بکاپ دانلود شد.' : 'JSON backup downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        settings?: Partial<SiteSettings>;
        cmsItems?: CmsItemRecord[];
      };
      const ok = await importFullBackup(parsed);
      if (ok) {
        setSavedNotice(
          isFa ? 'بکاپ با موفقیت بازیابی و اعمال شد.' : 'Backup imported and applied live.'
        );
      }
    } catch {
      useSiteSettingsStore.setState({
        errorMessage: isFa ? 'فایل JSON نامعتبر است.' : 'Invalid JSON backup file.',
      });
    }
  };

  return {
    isFa,
    isRtl,
    data,
    settings,
    cmsItemsMap,
    hasRemoteOverrides,
    lastSavedAt,
    authReady,
    authChecking,
    isAdmin,
    authMethod,
    adminIdentity,
    adminUsername,
    needsSetup,
    envOverrideActive,
    authBusy,
    authNotice,
    saveBusy,
    cmsBusy,
    errorMessage,
    lastAdjustments,
    clearError,
    clearAuthNotice,
    setupManualAdmin,
    updateManualCredentials,
    signOutAdmin,
    resetSettingsToDefaults,
    resetAllCmsItems,
    tab,
    selectTab,
    settingsSearch,
    setSettingsSearch,
    settingsSearchResults,
    mobileNavOpen,
    setMobileNavOpen,
    confirmCloseOpen,
    setConfirmCloseOpen,
    draft,
    setDraft,
    savedNotice,
    setSavedNotice,
    confirmResetSettings,
    setConfirmResetSettings,
    confirmResetCms,
    setConfirmResetCms,
    mainScrollRef,
    sidebarTabsRef,
    signInDialogRef,
    adminDialogRef,
    confirmCloseDialogRef,
    isSettingsTab,
    hasUnsavedChanges,
    tabHasDirtyChanges,
    draftChanges,
    showAdjustmentsBanner,
    dismissAdjustmentsBanner: () => setDismissedAdjustmentsSig(adjustmentsSignature),
    tabGroups,
    activeTabMeta,
    activeGroupMeta,
    updateField,
    persistSingleSetting,
    applySettingsBatch,
    resetActiveTabToDefaults,
    persistSliderOnRelease,
    stepSlider,
    resetSlider,
    handleSaveSettings,
    saveAndClose: () => {
      void saveRef.current().then((ok) => {
        if (ok) handleClose();
      });
    },
    discardDraft: () => {
      setDraft(settings);
      setSavedNotice(null);
      restoreSavedPreview();
    },
    handleClose,
    requestClose,
    handleExportBackup,
    handleImportFile,
  };
}
