import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Check,
  ChevronDown,
  Compass,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  GraduationCap,
  Inbox,
  KeyRound,
  Layers,
  MessagesSquare,
  Link2,
  LogOut,
  Orbit,
  Package,
  ReceiptText,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Store,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { CmsItemKind, CmsItemRecord } from '../cms/cmsTypes';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import {
  DEFAULT_SITE_SETTINGS,
  SECTION_ORDER_IDS,
  describeSettingsChanges,
  sanitizeSiteSettings,
  SITE_SETTINGS_LIMITS,
  useSiteSettingsStore,
  type ProjectCategorySetting,
  type SectionOrderId,
  type SiteSettings,
} from '../store/useSiteSettingsStore';
import { getActiveSpaceEngine } from '../three/engine/engineBridge';
import {
  evaluatePasswordStrength,
  isValidUsername,
} from '../utils/passwordPolicy';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';
import { applySiteAppearanceToRoot } from '../utils/siteAppearance';
import { AdminAuthGate } from './AdminAuthGate';
import { CmsCollectionManager } from './CmsCollectionManager';
import { LiquidSliderIndicator } from './LiquidSliderIndicator';
import { OrdersAdminManager } from './OrdersAdminManager';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { ShopAdminManager } from './ShopAdminManager';
import { ShopAnalyticsCouponsManager } from './ShopAnalyticsCouponsManager';
import { ShopCustomersAdminManager } from './ShopCustomersAdminManager';
import { StoreAlertsPaymentManager } from './StoreAlertsPaymentManager';
import { GuestbookAdminManager } from './GuestbookAdminManager';
import { ContactMessagesAdminManager } from './ContactMessagesAdminManager';
import { BlogAdminManager } from './BlogAdminManager';
import { useGuestbookStore } from '../store/useGuestbookStore';
import { useContactMessagesStore } from '../store/useContactMessagesStore';
import { useBlogStore } from '../store/useBlogStore';
import {
  searchAdminSettings,
  type AdminTabId,
} from './admin/adminSearchCatalog';
import {
  AdminHeroExtendedControls,
  AdminNavigationControls,
} from './admin/AdminHeroNavControls';
import { AdminDesignControls } from './admin/AdminDesignControls';
import { AdminScene3DControls } from './admin/AdminScene3DControls';
import { AdminContactFormsControls } from './admin/AdminContactFormsControls';
import {
  AdminProjectsLayoutControls,
  AdminShopBehaviorControls,
} from './admin/AdminProjectsStoreControls';
import { AdminSeoMaintenanceControls } from './admin/AdminSeoMaintenanceControls';
import { AdminAiAssistantControls } from './admin/AdminAiAssistantControls';
import { AiAdminDashboard } from './admin/modules/AiAdminDashboard';

type AdminTab = AdminTabId;

const INPUT_CLASS =
  'lg-input w-full px-3 py-2 text-base text-slate-100 placeholder:text-slate-400/75 sm:text-xs';

const TAB_SETTINGS_KEYS: Partial<Record<AdminTab, Array<keyof SiteSettings>>> = {
  profile: [
    'nameEn',
    'nameFa',
    'shortMark',
    'profileImageUrl',
    'headlineEn',
    'headlineFa',
    'summaryEn',
    'summaryFa',
    'locationEn',
    'locationFa',
    'announcementEn',
    'announcementFa',
    'showAnnouncement',
    'announcementTone',
    'announcementLinkUrl',
    'heroTaglineEn',
    'heroTaglineFa',
    'heroPrimaryCtaEn',
    'heroPrimaryCtaFa',
    'heroSecondaryCtaEn',
    'heroSecondaryCtaFa',
    'availabilityStatus',
    'availabilityLabelEn',
    'availabilityLabelFa',
    'showHeroPortrait',
    'showHeroSignature',
    'showHeroKpis',
    'showHeroSocials',
    'showHeroCtaButtons',
    'showHeroLocationPill',
    'portraitCaptionLeftEn',
    'portraitCaptionLeftFa',
    'portraitCaptionRight',
    'footerCopyrightEn',
    'footerCopyrightFa',
  ],
  navigation: [
    'stickyNavbar',
    'showNavBrand',
    'showNavLangToggle',
    'showNavThemeToggle',
    'showNavViewSwitch',
    'showNavCvButton',
    'showFooterSocials',
    'showFooterContact',
    'showFooterBackToTop',
    'showLoadingScreen',
  ],
  contact: [
    'email',
    'cvUrl',
    'phone',
    'phoneDisplay',
    'telegram',
    'telegramDisplay',
    'instagram',
    'instagramDisplay',
    'linkedin',
    'website',
    'github',
    'githubDisplay',
    'whatsappUrl',
    'youtubeUrl',
    'xUrl',
    'showEmail',
    'showPhone',
    'showTelegram',
    'showInstagram',
    'showLinkedin',
    'showGithub',
    'showWebsite',
    'showCvDownload',
    'enableContactForm',
    'contactShowBudgetTimeline',
    'contactDefaultInquiryType',
    'contactFormTitleEn',
    'contactFormTitleFa',
    'contactSuccessMsgEn',
    'contactSuccessMsgFa',
    'guestbookAllowPublicLink',
    'guestbookTitleEn',
    'guestbookTitleFa',
    'guestbookIntroEn',
    'guestbookIntroFa',
  ],
  appearance: [
    'defaultLanguage',
    'defaultViewMode',
    'defaultTheme',
    'accentColor',
    'secondaryAccentColor',
    'surfacePreset',
    'fontPresetFa',
    'fontPresetEn',
    'fontScale',
    'borderRadiusStyle',
    'glassBlurStrength',
    'enableLiquidButtonWave',
    'liquidWaveIntensity',
    'enableCardTilt',
    'showScrollCircuitRail',
    'showAmbientOrbs',
    'enable2dBgScene',
    'enableScrollReveal',
  ],
  scene3d: [
    'pcbBackgroundIntensity',
    'starfieldOpacity',
    'autoOrbitSpeed',
    'glowIntensity',
    'planetOrbitSpeed',
    'sceneExposure',
    'fogDensityScale',
    'spaceBgColor',
    'starDensityScale',
    'cameraFov',
    'enableWheelSectorNav',
    'showTargetingReticle',
    'show3dStepper',
    'hudDefaultPanelOpen',
    'preferredQualityTier',
    'showOnboardingGuide',
  ],
  sections: [
    'showProjects',
    'showShop',
    'showExperience',
    'showWorkshops',
    'showSkillsEdu',
    'showCertifications',
    'showTestimonials',
    'showGuestbook',
    'showContact',
    'showCustomSections',
    'sectionOrder',
    'hiddenProjectIds',
    'projectsGridColumns',
    'showProjectCategoryFilter',
    'showProjectTechStack',
    'showProjectHighlights',
    'projectsDefaultCategory',
  ],
  shop_behavior: [
    'shopDefaultCurrency',
    'shopAllowCurrencySwitch',
    'shopShowFeaturedSpotlight',
    'shopShowGuaranteesStrip',
    'shopShowSearchAndSort',
    'shopShowOutOfStock',
    'shopGridColumns',
    'shopTitleEn',
    'shopTitleFa',
    'shopSubtitleEn',
    'shopSubtitleFa',
    'shopEnableExpressShipping',
    'shopEnableReviews',
    'shopAutoApproveReviews',
  ],
  seo: [
    'metaTitleEn',
    'metaTitleFa',
    'metaDescriptionEn',
    'metaDescriptionFa',
    'metaKeywordsEn',
    'metaKeywordsFa',
    'ogImageUrl',
    'robotsNoIndex',
    'maintenanceMode',
    'maintenanceTitleEn',
    'maintenanceTitleFa',
    'maintenanceMessageEn',
    'maintenanceMessageFa',
    'cvUrl',
    'cvFilename',
    'shopPaymentInstructionsEn',
    'shopPaymentInstructionsFa',
  ],
  cms_projects: ['projectCategories'],
  ai_assistant: [
    'aiEnabled',
    'aiShowInSolarSystem',
    'aiShowFloatingLauncher',
    'aiShowInNavbar',
    'aiShowInBlogArticles',
    'aiShowStarterPrompts',
    'aiShowIntentBadge',
    'aiWidgetPosition',
    'aiAccentColor',
    'aiOrbitSpeedMultiplier',
    'aiSolarStationTitleFa',
    'aiModel',
    'aiThinkingLevel',
    'aiRateLimitPer5Min',
    'aiMaxPromptLength',
    'aiMaxHistoryTurns',
    'aiAssistantNameEn',
    'aiAssistantNameFa',
    'aiWelcomeMessageEn',
    'aiWelcomeMessageFa',
    'aiPlaceholderEn',
    'aiPlaceholderFa',
    'aiPersonaTone',
    'aiReplyLanguage',
    'aiResponseDetail',
    'aiPromptOptimizerEnabled',
    'aiAllowScientificQuestions',
    'aiIncludeLiveBlogContext',
    'aiIncludeLiveProjectsContext',
    'aiIncludeLiveShopContext',
    'aiSystemInstructionsEn',
    'aiSystemInstructionsFa',
    'aiScientificScopeEn',
    'aiScientificScopeFa',
    'aiSiteOwnerContextEn',
    'aiSiteOwnerContextFa',
    'aiBlockedTopics',
    'aiKnowledgeBase',
    'aiQuickPromptsEn',
    'aiQuickPromptsFa',
  ],
};

const IMMEDIATE_PERSIST_KEYS = new Set<keyof SiteSettings>([
  'showProjects',
  'showShop',
  'showExperience',
  'showWorkshops',
  'showSkillsEdu',
  'showCertifications',
  'showTestimonials',
  'showGuestbook',
  'showContact',
  'showCustomSections',
  'showOnboardingGuide',
  'showAnnouncement',
  'announcementTone',
  'availabilityStatus',
  'showHeroPortrait',
  'showHeroSignature',
  'showHeroKpis',
  'showHeroSocials',
  'showHeroCtaButtons',
  'showHeroLocationPill',
  'stickyNavbar',
  'showNavBrand',
  'showNavLangToggle',
  'showNavThemeToggle',
  'showNavViewSwitch',
  'showNavCvButton',
  'showFooterSocials',
  'showFooterContact',
  'showFooterBackToTop',
  'showLoadingScreen',
  'showEmail',
  'showPhone',
  'showTelegram',
  'showInstagram',
  'showLinkedin',
  'showGithub',
  'showWebsite',
  'showCvDownload',
  'enableContactForm',
  'contactShowBudgetTimeline',
  'contactDefaultInquiryType',
  'guestbookAllowPublicLink',
  'defaultLanguage',
  'defaultViewMode',
  'defaultTheme',
  'surfacePreset',
  'fontPresetFa',
  'fontPresetEn',
  'borderRadiusStyle',
  'enableLiquidButtonWave',
  'enableCardTilt',
  'showScrollCircuitRail',
  'showAmbientOrbs',
  'enable2dBgScene',
  'enableScrollReveal',
  'enableWheelSectorNav',
  'showTargetingReticle',
  'show3dStepper',
  'hudDefaultPanelOpen',
  'preferredQualityTier',
  'projectsGridColumns',
  'showProjectCategoryFilter',
  'showProjectTechStack',
  'showProjectHighlights',
  'projectsDefaultCategory',
  'shopDefaultCurrency',
  'shopAllowCurrencySwitch',
  'shopShowFeaturedSpotlight',
  'shopShowGuaranteesStrip',
  'shopShowSearchAndSort',
  'shopShowOutOfStock',
  'shopGridColumns',
  'shopEnableExpressShipping',
  'shopEnableReviews',
  'shopAutoApproveReviews',
  'robotsNoIndex',
  'maintenanceMode',
  'aiEnabled',
  'aiShowInSolarSystem',
  'aiShowFloatingLauncher',
  'aiShowInNavbar',
  'aiShowInBlogArticles',
  'aiShowStarterPrompts',
  'aiShowIntentBadge',
  'aiWidgetPosition',
  'aiAccentColor',
  'aiOrbitSpeedMultiplier',
  'aiModel',
  'aiThinkingLevel',
  'aiRateLimitPer5Min',
  'aiMaxPromptLength',
  'aiMaxHistoryTurns',
  'aiPromptOptimizerEnabled',
  'aiAllowScientificQuestions',
  'aiIncludeLiveBlogContext',
  'aiIncludeLiveProjectsContext',
  'aiIncludeLiveShopContext',
  'aiPersonaTone',
  'aiReplyLanguage',
  'aiResponseDetail',
]);

type SliderFieldKey =
  | 'pcbBackgroundIntensity'
  | 'starfieldOpacity'
  | 'autoOrbitSpeed'
  | 'glowIntensity'
  | 'fontScale'
  | 'glassBlurStrength'
  | 'liquidWaveIntensity'
  | 'planetOrbitSpeed'
  | 'sceneExposure'
  | 'fogDensityScale'
  | 'starDensityScale'
  | 'cameraFov';

function roundToTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

export const AdminPanelModal: React.FC = () => {
  const { language, isRtl, data } = usePortfolioI18n();
  const isFa = language === 'fa';

  useBodyScrollLock(true);

  const settings = useSiteSettingsStore((s) => s.settings);
  const cmsItemsMap = useSiteSettingsStore((s) => s.cmsItemsMap);
  const hasRemoteOverrides = useSiteSettingsStore((s) => s.hasRemoteOverrides);
  const lastSavedAt = useSiteSettingsStore((s) => s.lastSavedAt);
  const authReady = useSiteSettingsStore((s) => s.authReady);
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

  const closeAdminModal = useSiteSettingsStore((s) => s.closeAdminModal);
  const clearError = useSiteSettingsStore((s) => s.clearError);
  const clearAuthNotice = useSiteSettingsStore((s) => s.clearAuthNotice);
  const setupManualAdmin = useSiteSettingsStore((s) => s.setupManualAdmin);
  const updateManualCredentials = useSiteSettingsStore(
    (s) => s.updateManualCredentials
  );
  const signOutAdmin = useSiteSettingsStore((s) => s.signOutAdmin);
  const saveSettings = useSiteSettingsStore((s) => s.saveSettings);
  const lastAdjustments = useSiteSettingsStore((s) => s.lastAdjustments);
  const resetSettingsToDefaults = useSiteSettingsStore(
    (s) => s.resetSettingsToDefaults
  );
  const resetAllCmsItems = useSiteSettingsStore((s) => s.resetAllCmsItems);
  const importFullBackup = useSiteSettingsStore((s) => s.importFullBackup);

  const [tab, setTab] = useState<AdminTab>('profile');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [dismissedAdjustmentsSig, setDismissedAdjustmentsSig] = useState<string | null>(
    null
  );
  const [projectHideSearch, setProjectHideSearch] = useState('');
  const [credSubKind, setCredSubKind] = useState<CmsItemKind>('workshop');
  const [skillsSubKind, setSkillsSubKind] = useState<CmsItemKind>('skillGroup');
  const [kpiSubKind, setKpiSubKind] = useState<CmsItemKind>('kpi');

  const settingsSearchResults = useMemo(
    () => searchAdminSettings(settingsSearch, 8),
    [settingsSearch]
  );

  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [confirmResetCms, setConfirmResetCms] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const sidebarTabsRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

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

  // Account Security tab local form state
  const [secCurrentPassword, setSecCurrentPassword] = useState('');
  const [secUsername, setSecUsername] = useState(adminUsername ?? '');
  const [secNewPassword, setSecNewPassword] = useState('');
  const [secConfirmPassword, setSecConfirmPassword] = useState('');
  const [secShowPasswords, setSecShowPasswords] = useState(false);

  const shopOrders = useShopStore((s) => s.orders);
  const loadShopOrders = useShopStore((s) => s.loadOrders);
  const adminReviews = useShopStore((s) => s.adminReviews);
  const loadAdminReviews = useShopStore((s) => s.loadAdminReviews);
  const pendingOrdersCount = shopOrders.filter(
    (o) => o.status === 'pending' || o.paymentStatus === 'submitted'
  ).length;
  const pendingReviewsCount = adminReviews.filter(
    (r) => r.status === 'pending'
  ).length;

  // Guestbook moderation badge
  const guestbookAdminEntries = useGuestbookStore((s) => s.adminEntries);
  const loadGuestbookAdmin = useGuestbookStore((s) => s.loadAdminEntries);
  const pendingGuestbookCount = guestbookAdminEntries.filter(
    (e) => e.status === 'pending'
  ).length;

  // Contact / Project Inquiry inbox badge
  const unreadMessagesCount = useContactMessagesStore((s) => s.unreadCount);
  const loadContactMessages = useContactMessagesStore((s) => s.loadMessages);

  // Blog discussions moderation badge
  const blogAdminComments = useBlogStore((s) => s.adminComments);
  const loadBlogAdminComments = useBlogStore((s) => s.loadAdminComments);
  const pendingBlogCommentsCount = blogAdminComments.filter(
    (c) => c.status === 'pending'
  ).length;

  useEffect(() => {
    if (isAdmin) {
      void loadShopOrders();
      void loadAdminReviews();
      void loadGuestbookAdmin(sessionToken);
      void loadContactMessages(sessionToken);
      void loadBlogAdminComments('all');
    }
  }, [
    isAdmin,
    loadShopOrders,
    loadAdminReviews,
    loadGuestbookAdmin,
    loadContactMessages,
    loadBlogAdminComments,
    sessionToken,
  ]);

  useEffect(() => {
    setSecUsername(adminUsername ?? '');
  }, [adminUsername]);

  const handleSecuritySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    clearAuthNotice();
    setSavedNotice(null);

    if (needsSetup) {
      if (!isValidUsername(secUsername)) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر مجاز باشد.'
            : 'Username must be 3–32 valid characters.',
        });
        return;
      }
      if (!evaluatePasswordStrength(secNewPassword, secUsername).isValid) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور باید تمام شرایط رمز قوی را رعایت کند.'
            : 'Password must satisfy all strong password requirements.',
        });
        return;
      }
      if (secNewPassword !== secConfirmPassword) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور و تکرار آن یکسان نیستند.'
            : 'Password and confirmation do not match.',
        });
        return;
      }
      const ok = await setupManualAdmin(secUsername, secNewPassword, isFa);
      if (ok) {
        setSecNewPassword('');
        setSecConfirmPassword('');
      }
      return;
    }

    if (secNewPassword) {
      if (!evaluatePasswordStrength(secNewPassword, secUsername).isValid) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور جدید باید تمام شرایط رمز قوی را رعایت کند.'
            : 'New password must satisfy all strong password requirements.',
        });
        return;
      }
      if (secNewPassword !== secConfirmPassword) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور جدید و تکرار آن یکسان نیستند.'
            : 'New password and confirmation do not match.',
        });
        return;
      }
    }

    const ok = await updateManualCredentials(
      secCurrentPassword,
      secUsername,
      secNewPassword,
      isFa
    );
    if (ok) {
      setSecCurrentPassword('');
      setSecNewPassword('');
      setSecConfirmPassword('');
    }
  };

  // Latest values needed by the close guard / beforeunload handler below.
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

  // Restore saved 3D uniforms & accent preview if user closes modal without saving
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
  const confirmCloseDialogRef = useAccessibleDialog(
    confirmCloseOpen,
    () => setConfirmCloseOpen(false)
  );

  const isSettingsTab =
    tab === 'profile' ||
    tab === 'navigation' ||
    tab === 'contact' ||
    tab === 'appearance' ||
    tab === 'scene3d' ||
    tab === 'sections' ||
    tab === 'shop_behavior' ||
    tab === 'seo' ||
    tab === 'ai_assistant';

  const hasUnsavedChanges = useMemo(
    () =>
      (Object.keys(DEFAULT_SITE_SETTINGS) as Array<keyof SiteSettings>).some(
        (key) => JSON.stringify(draft[key]) !== JSON.stringify(settings[key])
      ),
    [draft, settings]
  );

  hasUnsavedRef.current = hasUnsavedChanges;
  draftRef.current = draft;

  const tabHasDirtyChanges = (tabId: AdminTab): boolean => {
    const keys = TAB_SETTINGS_KEYS[tabId];
    if (!keys || keys.length === 0) return false;
    return keys.some(
      (key) => JSON.stringify(draft[key]) !== JSON.stringify(settings[key])
    );
  };

  // Live preflight: compare the admin's draft against the exact sanitized payload
  // so warnings only show when a field will actually be normalized or clamped.
  const draftChanges = useMemo(
    () =>
      describeSettingsChanges(
        draft as unknown as Record<string, unknown>,
        sanitizeSiteSettings(
          draft as unknown as Record<string, unknown>
        ) as unknown as Record<string, unknown>
      ),
    [draft]
  );

  const adjustmentsSignature = useMemo(
    () => JSON.stringify(lastAdjustments),
    [lastAdjustments]
  );
  const showAdjustmentsBanner =
    lastAdjustments.length > 0 &&
    dismissedAdjustmentsSig !== adjustmentsSignature;

  const applyEnginePreview = <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K]
  ) => {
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
    // Persist ONLY this immediate key on top of current saved settings so
    // unfinished edits on unrelated tabs are never accidentally committed.
    void saveSettings({ ...settings, [key]: value }).then((ok) => {
      if (!ok) return;
      showSavedNotice(
        customNotice ??
          (isFa
            ? 'تغییر بلافاصله اعمال و ذخیره شد.'
            : 'Setting updated and saved live.'),
        2500
      );
    });
  };

  const applySettingsBatch = (
    patch: Partial<SiteSettings>,
    label: string
  ) => {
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

  const updateField = <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K]
  ) => {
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

  const resetSlider = (
    key: SliderFieldKey,
    labelFa: string,
    labelEn: string
  ) => {
    const def = DEFAULT_SITE_SETTINGS[key];
    persistSingleSetting(
      key,
      def as SiteSettings[SliderFieldKey],
      isFa
        ? `${labelFa} به پیش‌فرض برگردانده شد.`
        : `${labelEn} reset to default.`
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

  // A browser reload / tab close with an unsaved draft is the other way edits
  // used to disappear without a trace.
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
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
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
          isFa
            ? 'بکاپ با موفقیت بازیابی و اعمال شد.'
            : 'Backup imported and applied live.'
        );
      }
    } catch {
      useSiteSettingsStore.setState({
        errorMessage: isFa
          ? 'فایل JSON نامعتبر است.'
          : 'Invalid JSON backup file.',
      });
    }
  };

  const settingsTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'profile',
      label: isFa ? 'پروفایل و صفحه اول' : 'Profile & Hero',
      icon: <UserIcon className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'navigation',
      label: isFa ? 'ناوبری و فوتر' : 'Navigation & Footer',
      icon: <Compass className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'contact',
      label: isFa ? 'تماس، شبکه‌ها و فرم‌ها' : 'Contact & Forms',
      icon: <Link2 className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'appearance',
      label: isFa ? 'ظاهر، فونت و افکت‌ها' : 'Theme, Fonts & FX',
      icon: <Sliders className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'scene3d',
      label: isFa ? 'منظومه سه‌بعدی و HUD' : '3D Solar System & HUD',
      icon: <Orbit className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'sections',
      label: isFa ? 'بخش‌ها و چیدمان' : 'Sections & Layout',
      icon: <Eye className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'seo',
      label: isFa ? 'سئو، رزومه و تعمیرات' : 'SEO, CV & Maintenance',
      icon: <Globe className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'ai_assistant',
      label: isFa ? 'دستیار هوش مصنوعی (Gemini)' : 'AI Assistant (Gemini)',
      icon: <Bot className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'security',
      label: isFa ? 'امنیت و ورود' : 'Account Security',
      icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'backup',
      label: isFa ? 'بکاپ و بازنشانی' : 'Backup & Reset',
      icon: <Database className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const cmsTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'cms_projects',
      label: isFa ? 'پروژه‌ها' : 'Projects',
      icon: <FolderKanban className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cms_experience',
      label: isFa ? 'سوابق کاری' : 'Experience',
      icon: <Briefcase className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cms_credentials',
      label: isFa ? 'کارگاه و مدارک' : 'Workshops & Certs',
      icon: <Award className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cms_skills_edu',
      label: isFa ? 'مهارت، تحصیل، زبان' : 'Skills, Edu & Langs',
      icon: <GraduationCap className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cms_kpis_reviews',
      label: isFa ? 'آمارها و توصیه‌نامه' : 'KPIs & Reviews',
      icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'cms_custom',
      label: isFa ? 'بخش‌های سفارشی' : 'Custom Sections',
      icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'messages',
      label: isFa ? 'صندوق پیام‌ها' : 'Messages Inbox',
      icon: <Inbox className="h-3.5 w-3.5 shrink-0" />,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    {
      id: 'guestbook',
      label: isFa ? 'دفتر مهمان‌ها' : 'Guestbook',
      icon: <MessagesSquare className="h-3.5 w-3.5 shrink-0" />,
      badge: pendingGuestbookCount > 0 ? pendingGuestbookCount : undefined,
    },
    {
      id: 'blog',
      label: isFa ? 'وبلاگ و گفت‌وگو' : 'Blog & Discussions',
      icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />,
      badge: pendingBlogCommentsCount > 0 ? pendingBlogCommentsCount : undefined,
    },
  ];

  const storeTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'shop_analytics',
      label: isFa ? 'آمار فروش و کد تخفیف' : 'Analytics & Coupons',
      icon: <BarChart3 className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'shop_products',
      label: isFa ? 'محصولات و نظرات فروشگاه' : 'Store Products & Reviews',
      icon: <Package className="h-3.5 w-3.5 shrink-0" />,
      badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
    },
    {
      id: 'shop_orders',
      label: isFa ? 'سفارش‌های مشتریان' : 'Customer Orders',
      icon: <ReceiptText className="h-3.5 w-3.5 shrink-0" />,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    {
      id: 'shop_customers',
      label: isFa ? 'مشتریان فروشگاه' : 'Store Customers',
      icon: <Users className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'shop_behavior',
      label: isFa ? 'تنظیمات نمایش فروشگاه' : 'Storefront Display',
      icon: <Store className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'shop_alerts',
      label: isFa ? 'پرداخت و اطلاع‌رسانی' : 'Payment & Alerts',
      icon: <CreditCard className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const aiStudioTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'ai_studio',
      label: isFa ? 'استودیو هوش مصنوعی پارسا' : "Parsa's AI Studio",
      icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const tabGroups = [
    {
      id: 'settings' as const,
      title: isFa ? 'تنظیمات سایت' : 'SITE SETTINGS',
      accent: 'cyan' as const,
      items: settingsTabs,
    },
    {
      id: 'cms' as const,
      title: isFa ? 'مدیریت محتوا' : 'CONTENT MANAGER',
      accent: 'emerald' as const,
      items: cmsTabs,
    },
    {
      id: 'store' as const,
      title: isFa ? 'فروشگاه و سفارش‌ها' : 'STOREFRONT & ORDERS',
      accent: 'amber' as const,
      items: storeTabs,
    },
    {
      id: 'ai_studio' as const,
      title: isFa ? 'استودیو هوش مصنوعی' : 'AI STUDIO',
      accent: 'cyan' as const,
      items: aiStudioTabs,
    },
  ];

  const activeTabMeta =
    [...settingsTabs, ...cmsTabs, ...storeTabs, ...aiStudioTabs].find((item) => item.id === tab) ??
    settingsTabs[0];
  const activeGroupMeta =
    tabGroups.find((g) => g.items.some((i) => i.id === tab)) ?? tabGroups[0];

  const sectionOrderMeta: Record<
    SectionOrderId,
    { en: string; fa: string }
  > = {
    projects: { en: 'Projects Showcase', fa: 'پروژه‌ها' },
    experience: { en: 'Work Experience & TA', fa: 'سوابق کاری و تدریس' },
    workshops: { en: 'Workshops & Teaching', fa: 'کارگاه‌های آموزشی' },
    skillsEdu: { en: 'Skills, Education & Languages', fa: 'مهارت، تحصیل و زبان' },
    certifications: { en: 'Certifications & Honors', fa: 'مدارک و گواهینامه‌ها' },
    testimonials: { en: 'Recommendations / Reviews', fa: 'توصیه‌نامه‌ها' },
    customSections: { en: 'Custom Sections', fa: 'بخش‌های سفارشی' },
    contact: { en: 'Contact Channels', fa: 'تماس با من' },
  };

  /** Moves a section one step up/down in the saved display order. */
  const moveSection = (id: string, direction: -1 | 1) => {
    const order = [...draft.sectionOrder];
    const idx = order.indexOf(id);
    if (idx < 0) return;
    const target = idx + direction;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    updateField(
      'sectionOrder',
      order.filter((x) => (SECTION_ORDER_IDS as readonly string[]).includes(x))
    );
  };

  /** Patches one row of the editable project-category list. */
  const updateProjectCategory = (
    index: number,
    patch: Partial<ProjectCategorySetting>
  ) => {
    updateField(
      'projectCategories',
      draft.projectCategories.map((cat, i) =>
        i === index ? { ...cat, ...patch } : cat
      )
    );
  };

  /** Adds/removes a project id from the visitor-hidden list (max 20, as enforced server-side). */
  const toggleProjectHidden = (projectId: string, hidden: boolean) => {
    const current = draft.hiddenProjectIds.filter((x) => x !== projectId);
    const next = hidden
      ? [...current, projectId].slice(0, SITE_SETTINGS_LIMITS.hiddenProjectIdsMax)
      : current;
    updateField('hiddenProjectIds', next);
  };

  // Projects the admin can toggle between visible and visitor-hidden.
  const projectHideCandidates: Array<{
    id: string;
    titleEn: string;
    titleFa: string;
  }> = data.projects.map((p) => ({
    id: p.id,
    titleEn: p.title,
    titleFa: p.title,
  }));

  const filteredHideProjects = useMemo(() => {
    const q = projectHideSearch.trim().toLowerCase();
    if (!q) return projectHideCandidates;
    return projectHideCandidates.filter(
      (p) =>
        p.titleEn.toLowerCase().includes(q) ||
        p.titleFa.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [projectHideCandidates, projectHideSearch]);

  const isSectionVisibleById = (id: SectionOrderId): boolean => {
    switch (id) {
      case 'projects':
        return draft.showProjects;
      case 'experience':
        return draft.showExperience;
      case 'workshops':
        return draft.showWorkshops;
      case 'skillsEdu':
        return draft.showSkillsEdu;
      case 'certifications':
        return draft.showCertifications;
      case 'testimonials':
        return draft.showTestimonials;
      case 'customSections':
        return draft.showCustomSections;
      case 'contact':
        return draft.showContact;
      default:
        return true;
    }
  };

  const sectionToggleRows: Array<{
    key: keyof SiteSettings;
    en: string;
    fa: string;
  }> = [
    { key: 'showProjects', en: 'Projects Showcase', fa: 'بخش پروژه‌ها' },
    { key: 'showShop', en: 'Hardware & Projects Store', fa: 'فروشگاه سخت‌افزار و محصولات' },
    { key: 'showExperience', en: 'Work Experience & TA', fa: 'سوابق کاری و تدریس' },
    { key: 'showWorkshops', en: 'Workshops & Teaching', fa: 'کارگاه‌های آموزشی' },
    { key: 'showSkillsEdu', en: 'Skills, Education & Languages', fa: 'مهارت‌ها، تحصیلات و زبان‌ها' },
    { key: 'showCertifications', en: 'Certifications & Honors', fa: 'مدارک و گواهینامه‌ها' },
    { key: 'showTestimonials', en: 'Recommendations / Reviews', fa: 'توصیه‌نامه‌ها' },
    { key: 'showGuestbook', en: 'Guestbook / Anonymous Messages', fa: 'دفتر مهمان‌ها / پیام‌های ناشناس' },
    { key: 'showCustomSections', en: 'Custom Sections', fa: 'بخش‌های سفارشی ادمین' },
    { key: 'showContact', en: 'Contact Channels', fa: 'بخش تماس با من' },
  ];

  if (!isAdmin) {
    return (
      <div
        ref={signInDialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={isFa ? 'ورود' : 'Sign In'}
        data-allow-scroll="true"
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={handleClose}
        className="pwa-modal-safe-y fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 px-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="lg-panel-readable relative w-full max-w-md overflow-hidden rounded-3xl text-slate-100"
        >
          <button
            type="button"
            onClick={handleClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="lg-item absolute end-3.5 top-3.5 z-10 inline-flex h-8 w-8 items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>

          {errorMessage && (
            <div className="flex items-center justify-between gap-3 border-b border-rose-500/35 bg-rose-500/10 px-4 py-2.5 pe-14 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="text-rose-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!authReady ? (
            <div className="flex items-center justify-center p-12 text-xs text-slate-400">
              {isFa ? 'در حال بررسی...' : 'Loading...'}
            </div>
          ) : (
            <AdminAuthGate isFa={isFa} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={adminDialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'پنل مدیریت' : 'Admin Console'}
      data-allow-scroll="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={requestClose}
      className="pwa-modal-safe-y fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain bg-black/75 px-2 backdrop-blur-sm sm:px-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-panel-readable relative flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl text-slate-100 sm:h-[92dvh]"
      >
        {/* Top SaaS Breadcrumb & Session Bar */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-white/[0.03] px-3 py-2.5 sm:gap-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5 text-xs sm:gap-2">
            <span className="shrink-0 font-mono text-[11px] font-bold tracking-wide text-cyan-300">
              {isFa ? 'پنل مدیریت' : 'ADMIN CONSOLE'}
            </span>
            <span className="text-white/30" aria-hidden="true">
              /
            </span>
            <span className="hidden truncate text-slate-300/80 sm:inline">
              {activeGroupMeta.title}
            </span>
            <span className="hidden text-white/30 sm:inline" aria-hidden="true">
              /
            </span>
            <span className="truncate font-semibold text-white">
              {activeTabMeta.label}
            </span>
            {hasUnsavedChanges && (
              <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 md:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {isFa ? 'ذخیره‌نشده' : 'Unsaved'}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {adminIdentity && (
              <div className="lg-tile flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] sm:px-3">
                <span dir="ltr" className="hidden max-w-[140px] truncate font-mono text-slate-200 sm:inline">
                  {adminIdentity}
                </span>
                <span className="hidden text-white/30 sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden whitespace-nowrap text-slate-300/80 sm:inline">
                  {authMethod === 'manual'
                    ? isFa
                      ? 'ورود دستی'
                      : 'Manual'
                    : isFa
                      ? 'گوگل'
                      : 'Google'}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={signOutAdmin}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-rose-300 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{isFa ? 'خروج' : 'Sign out'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={requestClose}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="lg-item inline-flex h-9 w-9 shrink-0 items-center justify-center sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Global Error Banner */}
        {errorMessage && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={clearError}
              aria-label={isFa ? 'بستن پیام خطا' : 'Dismiss error'}
              className="text-rose-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Compact Mobile Navigation Trigger + Collapsible Drawer */}
        <div className="shrink-0 border-b border-white/12 bg-white/[0.02] px-3 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-expanded={mobileNavOpen}
            className="lg-btn flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-white"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-cyan-300">{activeTabMeta.icon}</span>
              <span className="truncate">{activeTabMeta.label}</span>
              {activeTabMeta.badge !== undefined && (
                <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
                  {activeTabMeta.badge}
                </span>
              )}
              {hasUnsavedChanges && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
              )}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-300 transition-transform ${
                mobileNavOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {mobileNavOpen && (
            <div
              data-allow-scroll="true"
              className="lg-tile mt-2 max-h-[52dvh] space-y-3 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] p-2.5"
            >
              {tabGroups.map((group) => (
                <div key={group.id}>
                  <p className="mb-1 px-2 text-[10px] font-semibold tracking-wider text-slate-400">
                    {group.title}
                  </p>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {group.items.map((item) => {
                      const active = tab === item.id;
                      const dirty = tabHasDirtyChanges(item.id);
                      const badge = 'badge' in item ? item.badge : undefined;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectTab(item.id)}
                          className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-medium transition-colors ${
                            active
                              ? 'lg-item--active font-semibold text-white'
                              : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {dirty && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-amber-400"
                                title={isFa ? 'دارای تغییر ذخیره‌نشده' : 'Has unsaved edits'}
                              />
                            )}
                            {badge !== undefined && (
                              <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
                                {badge}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Authenticated Admin Shell */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Desktop Left Sidebar Navigation */}
          <aside
            data-allow-scroll="true"
            className="hidden shrink-0 overflow-y-auto overscroll-contain border-e border-white/12 bg-white/[0.025] p-3 md:block md:w-64"
          >
            {/* Global Quick-Jump Settings Search */}
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                data-testid="admin-settings-search"
                value={settingsSearch}
                onChange={(e) => setSettingsSearch(e.target.value)}
                placeholder={
                  isFa ? 'جستجوی سریع تنظیمات...' : 'Quick search settings...'
                }
                aria-label={isFa ? 'جستجوی سریع تنظیمات' : 'Quick search settings'}
                className="lg-input w-full py-1.5 pe-7 ps-8 text-[11px] text-slate-100 placeholder:text-slate-400/75"
              />
              {settingsSearch && (
                <button
                  type="button"
                  onClick={() => setSettingsSearch('')}
                  aria-label={isFa ? 'پاک کردن' : 'Clear'}
                  className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              {settingsSearch.trim().length > 0 && (
                <div
                  data-testid="admin-search-results"
                  className="mt-1.5 space-y-1 rounded-xl border border-cyan-400/35 bg-[#040915] p-1.5 shadow-xl"
                >
                  {settingsSearchResults.length === 0 ? (
                    <p className="px-2 py-1.5 text-[11px] text-slate-400">
                      {isFa ? 'تنظیمی یافت نشد.' : 'No matching settings.'}
                    </p>
                  ) : (
                    settingsSearchResults.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        data-testid={`admin-search-result-${entry.id}`}
                        onClick={() => {
                          selectTab(entry.tab);
                          setSettingsSearch('');
                        }}
                        className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-cyan-500/15"
                      >
                        <p className="text-[11px] font-semibold text-white">
                          {isFa ? entry.labelFa : entry.labelEn}
                        </p>
                        <p className="text-[10px] text-cyan-300/80">
                          {isFa ? entry.groupFa : entry.groupEn}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div ref={sidebarTabsRef} className="lg-has-slider relative space-y-4">
              <LiquidSliderIndicator
                containerRef={sidebarTabsRef}
                activeKey={tab}
                axis="y"
                rounded="xl"
                variant="dark"
              />
              {tabGroups.map((group) => (
                <div key={group.id}>
                  <p className="relative z-[2] mb-1.5 px-2 text-[10px] font-semibold tracking-wider text-slate-500">
                    {group.title}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const active = tab === item.id;
                      const dirty = tabHasDirtyChanges(item.id);
                      const badge = 'badge' in item ? item.badge : undefined;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-liquid-active={active ? 'true' : undefined}
                          data-testid={`admin-tab-${item.id}`}
                          onClick={() => selectTab(item.id)}
                          className={`relative z-[2] flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-medium transition-colors ${
                            active
                              ? 'lg-item--slid-active font-semibold text-white'
                              : 'text-slate-200/85 hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {dirty && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-amber-400"
                                title={isFa ? 'دارای تغییر ذخیره‌نشده' : 'Has unsaved edits'}
                              />
                            )}
                            {badge !== undefined && (
                              <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
                                {badge}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Main Content Canvas */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              ref={mainScrollRef}
              data-allow-scroll="true"
              className="flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] p-4 sm:p-6"
            >
              {savedNotice && (
                <div
                  role="status"
                  className="mb-4 flex items-center justify-between gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
                >
                  <span className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>{savedNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSavedNotice(null)}
                    aria-label={isFa ? 'بستن پیام' : 'Dismiss notice'}
                    className="text-emerald-300/70 hover:text-emerald-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {draftChanges.length > 0 && (
                <div className="mb-4 border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                  <p className="mb-1 font-semibold">
                    {isFa
                      ? 'این مقادیر هنگام ذخیره برای معتبر ماندن تنظیم می‌شوند:'
                      : 'These values will be normalized when you save:'}
                  </p>
                  <ul className="space-y-0.5">
                    {draftChanges.slice(0, 6).map((adj) => (
                      <li key={adj.field} className="font-mono text-[11px]">
                        {adj.field}: {adj.note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {showAdjustmentsBanner && (
                <div className="mb-4 flex items-start justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <div>
                    <p className="mb-1 font-semibold">
                      {isFa
                        ? 'این مقادیر برای معتبر ماندن تنظیمات اصلاح شدند:'
                        : 'These values were adjusted so the settings stay valid:'}
                    </p>
                    <ul className="space-y-0.5">
                      {lastAdjustments.map((adj) => (
                        <li key={adj.field} className="font-mono text-[11px]">
                          {adj.field}: {adj.note}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedAdjustmentsSig(adjustmentsSignature)}
                    aria-label={isFa ? 'بستن هشدار' : 'Dismiss notice'}
                    className="shrink-0 text-amber-300/80 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

                {/* ============ TAB 1: PROFILE & BRANDING ============ */}
                {tab === 'profile' && (
                  <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'نام (انگلیسی)' : 'Full Name (EN)'}
                        </label>
                        <input
                          aria-label={isFa ? 'نام به انگلیسی' : 'Full name in English'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.nameEn.max}
                          value={draft.nameEn}
                          onChange={(e) => updateField('nameEn', e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'نام (فارسی)' : 'Full Name (FA)'}
                        </label>
                        <input
                          aria-label={isFa ? 'نام به فارسی' : 'Full name in Persian'}
                          type="text"
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.nameFa.max}
                          value={draft.nameFa}
                          onChange={(e) => updateField('nameFa', e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'نشان کوتاه لوگو (مثلاً PV)' : 'Brand Mark (e.g. PV)'}
                        </label>
                        <input
                          aria-label={isFa ? 'نشان کوتاه برند' : 'Short brand mark'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.shortMark.max}
                          value={draft.shortMark}
                          onChange={(e) =>
                            updateField('shortMark', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک عکس پروفایل' : 'Profile Portrait Image URL'}
                      </label>
                      <div className="flex items-center gap-2.5">
                        <input
                          aria-label={isFa ? 'نشانی تصویر پروفایل' : 'Profile portrait image URL'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.profileImageUrl.max}
                          value={draft.profileImageUrl}
                          onChange={(e) =>
                            updateField('profileImageUrl', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                        {draft.profileImageUrl.trim() && (
                          <img
                            src={draft.profileImageUrl}
                            alt=""
                            className="h-9 w-9 shrink-0 border border-slate-700 object-cover"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'عنوان تخصصی (انگلیسی)' : 'Headline (EN)'}
                        </label>
                        <input
                          aria-label={isFa ? 'عنوان تخصصی به انگلیسی' : 'Professional headline in English'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.headlineEn.max}
                          value={draft.headlineEn}
                          onChange={(e) =>
                            updateField('headlineEn', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'عنوان تخصصی (فارسی)' : 'Headline (FA)'}
                        </label>
                        <input
                          aria-label={isFa ? 'عنوان تخصصی به فارسی' : 'Professional headline in Persian'}
                          type="text"
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.headlineFa.max}
                          value={draft.headlineFa}
                          onChange={(e) =>
                            updateField('headlineFa', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="block text-xs font-medium text-slate-300">
                            {isFa ? 'بیوگرافی (انگلیسی)' : 'Summary / Bio (EN)'}
                          </label>
                          <span className="font-mono text-[10px] tabular-nums text-slate-500">
                            {draft.summaryEn.length}/{SITE_SETTINGS_LIMITS.summaryEn.max}
                          </span>
                        </div>
                        <textarea
                          aria-label={isFa ? 'زندگی‌نامه یا خلاصه به انگلیسی' : 'Biography or summary in English'}
                          rows={4}
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.summaryEn.max}
                          value={draft.summaryEn}
                          onChange={(e) =>
                            updateField('summaryEn', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="block text-xs font-medium text-slate-300">
                            {isFa ? 'بیوگرافی (فارسی)' : 'Summary / Bio (FA)'}
                          </label>
                          <span className="font-mono text-[10px] tabular-nums text-slate-500">
                            {draft.summaryFa.length}/{SITE_SETTINGS_LIMITS.summaryFa.max}
                          </span>
                        </div>
                        <textarea
                          aria-label={isFa ? 'زندگی‌نامه یا خلاصه به فارسی' : 'Biography or summary in Persian'}
                          rows={4}
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.summaryFa.max}
                          value={draft.summaryFa}
                          onChange={(e) =>
                            updateField('summaryFa', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'موقعیت مکانی (انگلیسی)' : 'Location (EN)'}
                        </label>
                        <input
                          aria-label={isFa ? 'موقعیت مکانی به انگلیسی' : 'Location in English'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.locationEn.max}
                          value={draft.locationEn}
                          onChange={(e) =>
                            updateField('locationEn', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'موقعیت مکانی (فارسی)' : 'Location (FA)'}
                        </label>
                        <input
                          aria-label={isFa ? 'موقعیت مکانی به فارسی' : 'Location in Persian'}
                          type="text"
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.locationFa.max}
                          value={draft.locationFa}
                          onChange={(e) =>
                            updateField('locationFa', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    {/* Announcement Banner */}
                    <div className="border-t border-slate-800 pt-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-white">
                          {isFa
                            ? 'نمایش نوار اعلان (Announcement Banner)'
                            : 'Show Announcement Banner'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={draft.showAnnouncement}
                          onClick={() =>
                            updateField('showAnnouncement', !draft.showAnnouncement)
                          }
                          className="inline-flex items-center gap-2 text-xs"
                        >
                          <span
                            className={`text-[11px] font-medium ${
                              draft.showAnnouncement
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {draft.showAnnouncement
                              ? isFa
                                ? 'فعال'
                                : 'On'
                              : isFa
                                ? 'مخفی'
                                : 'Off'}
                          </span>
                          <span
                            dir="ltr"
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                              draft.showAnnouncement
                                ? 'border-emerald-400/60 bg-emerald-500/25'
                                : 'border-slate-700 bg-slate-800'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                                draft.showAnnouncement
                                  ? 'translate-x-4 bg-emerald-400'
                                  : 'translate-x-0.5 bg-slate-400'
                              }`}
                            />
                          </span>
                        </button>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <input
                          aria-label={isFa ? 'متن نوار اعلان به انگلیسی' : 'Announcement banner text in English'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.announcementEn.max}
                          value={draft.announcementEn}
                          onChange={(e) =>
                            updateField('announcementEn', e.target.value)
                          }
                          placeholder="Announcement (English)"
                          className={INPUT_CLASS}
                        />
                        <input
                          aria-label={isFa ? 'متن نوار اعلان به فارسی' : 'Announcement banner text in Persian'}
                          type="text"
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.announcementFa.max}
                          value={draft.announcementFa}
                          onChange={(e) =>
                            updateField('announcementFa', e.target.value)
                          }
                          placeholder="متن نوار اعلان (فارسی)"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    {/* Footer Copyright */}
                    <div className="border-t border-slate-800 pt-4">
                      <p className="mb-2 text-xs font-semibold text-white">
                        {isFa ? 'متن کپی‌رایت فوتر' : 'Footer Copyright Text'}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          aria-label={isFa ? 'متن حق نشر پابرگ به انگلیسی' : 'Footer copyright text in English'}
                          type="text"
                          dir="ltr"
                          maxLength={SITE_SETTINGS_LIMITS.footerCopyrightEn.max}
                          value={draft.footerCopyrightEn}
                          onChange={(e) =>
                            updateField('footerCopyrightEn', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                        <input
                          aria-label={isFa ? 'متن حق نشر پابرگ به فارسی' : 'Footer copyright text in Persian'}
                          type="text"
                          dir="rtl"
                          maxLength={SITE_SETTINGS_LIMITS.footerCopyrightFa.max}
                          value={draft.footerCopyrightFa}
                          onChange={(e) =>
                            updateField('footerCopyrightFa', e.target.value)
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <AdminHeroExtendedControls
                      draft={draft}
                      updateField={updateField}
                      isFa={isFa}
                    />
                  </div>
                )}

                {/* ============ TAB: NAVIGATION & FOOTER ============ */}
                {tab === 'navigation' && (
                  <AdminNavigationControls
                    draft={draft}
                    updateField={updateField}
                    isFa={isFa}
                  />
                )}

                {/* ============ TAB 2: CONTACT & LINKS ============ */}
                {tab === 'contact' && (
                  <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'ایمیل مستقیم' : 'Email Address'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی ایمیل' : 'Email address'}
                        type="email"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.email.max}
                        value={draft.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک فایل رزومه (PDF)' : 'Resume PDF URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی فایل رزومه' : 'Resume file URL'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.cvUrl.max}
                        value={draft.cvUrl}
                        onChange={(e) => updateField('cvUrl', e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'شماره تماس (فرمت tel:)' : 'Phone (tel: URI)'}
                      </label>
                      <input
                        aria-label={isFa ? 'شماره تماس' : 'Phone number'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.phone.max}
                        value={draft.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'نمایش شماره تماس' : 'Phone Display'}
                      </label>
                      <input
                        aria-label={isFa ? 'متن نمایشی شماره تماس' : 'Phone display text'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.phoneDisplay.max}
                        value={draft.phoneDisplay}
                        onChange={(e) =>
                          updateField('phoneDisplay', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک تلگرام' : 'Telegram URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی تلگرام' : 'Telegram URL'}
                        type="url"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.telegram.max}
                        value={draft.telegram}
                        onChange={(e) =>
                          updateField('telegram', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'آیدی نمایشی تلگرام' : 'Telegram Handle'}
                      </label>
                      <input
                        aria-label={isFa ? 'نام نمایشی تلگرام' : 'Telegram handle'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.telegramDisplay.max}
                        value={draft.telegramDisplay}
                        onChange={(e) =>
                          updateField('telegramDisplay', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک اینستاگرام' : 'Instagram URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی اینستاگرام' : 'Instagram URL'}
                        type="url"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.instagram.max}
                        value={draft.instagram}
                        onChange={(e) =>
                          updateField('instagram', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'آیدی نمایشی اینستاگرام' : 'Instagram Handle'}
                      </label>
                      <input
                        aria-label={isFa ? 'نام نمایشی اینستاگرام' : 'Instagram handle'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.instagramDisplay.max}
                        value={draft.instagramDisplay}
                        onChange={(e) =>
                          updateField('instagramDisplay', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک لینکدین' : 'LinkedIn URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی لینکدین' : 'LinkedIn URL'}
                        type="url"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.linkedin.max}
                        value={draft.linkedin}
                        onChange={(e) =>
                          updateField('linkedin', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'وب‌سایت شخصی' : 'Website URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی وب‌سایت شخصی' : 'Personal website URL'}
                        type="url"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.website.max}
                        value={draft.website}
                        onChange={(e) => updateField('website', e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'لینک گیت‌هاب' : 'GitHub URL'}
                      </label>
                      <input
                        aria-label={isFa ? 'نشانی گیت‌هاب' : 'GitHub URL'}
                        type="url"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.github.max}
                        value={draft.github}
                        onChange={(e) => updateField('github', e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {isFa ? 'متن نمایشی گیت‌هاب' : 'GitHub Display'}
                      </label>
                      <input
                        aria-label={isFa ? 'متن نمایشی گیت‌هاب' : 'GitHub display text'}
                        type="text"
                        dir="ltr"
                        maxLength={SITE_SETTINGS_LIMITS.githubDisplay.max}
                        value={draft.githubDisplay}
                        onChange={(e) =>
                          updateField('githubDisplay', e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <AdminContactFormsControls
                    draft={draft}
                    updateField={updateField}
                    isFa={isFa}
                  />
                  </div>
                )}

                {/* ============ TAB 3: APPEARANCE & 3D SCENE ============ */}
                {tab === 'appearance' && (
                  <div className="space-y-5">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'زبان پیش‌فرض بازدیدکنندگان' : 'Default Language'}
                        </label>
                        <select
                          aria-label={isFa ? 'زبان پیش‌فرض بازدیدکنندگان' : 'Default visitor language'}
                          value={draft.defaultLanguage}
                          onChange={(e) =>
                            updateField(
                              'defaultLanguage',
                              e.target.value as 'en' | 'fa'
                            )
                          }
                          className="lg-select w-full py-2 text-sm"
                        >
                          <option value="en">English (EN)</option>
                          <option value="fa">فارسی (FA)</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'نمای پیش‌فرض ورود' : 'Default View Mode'}
                        </label>
                        <select
                          aria-label={isFa ? 'نمای پیش‌فرض سایت' : 'Default site view'}
                          value={draft.defaultViewMode}
                          onChange={(e) =>
                            updateField(
                              'defaultViewMode',
                              e.target.value as 'space' | 'classic'
                            )
                          }
                          className="lg-select w-full py-2 text-sm"
                        >
                          <option value="space">
                            {isFa ? 'نمای سه‌بعدی (3D PCB)' : '3D Interactive PCB'}
                          </option>
                          <option value="classic">
                            {isFa ? 'نمای ساده (2D)' : 'Classic 2D View'}
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-300">
                          {isFa ? 'تم پیش‌فرض نمای ساده' : 'Default 2D Theme'}
                        </label>
                        <select
                          aria-label={isFa ? 'پوسته پیش‌فرض نمای دوبعدی' : 'Default 2D theme'}
                          value={draft.defaultTheme}
                          onChange={(e) =>
                            updateField(
                              'defaultTheme',
                              e.target.value as 'dark' | 'light'
                            )
                          }
                          className="lg-select w-full py-2 text-sm"
                        >
                          <option value="dark">{isFa ? 'تیره (Dark)' : 'Dark'}</option>
                          <option value="light">{isFa ? 'روشن (Light)' : 'Light'}</option>
                        </select>
                      </div>
                    </div>

                    <AdminDesignControls
                      draft={draft}
                      updateField={updateField}
                      persistSingleSetting={persistSingleSetting}
                      onApplyDesignPreset={applySettingsBatch}
                      onCommitSlider={persistSliderOnRelease}
                      onStepSlider={stepSlider}
                      onResetSlider={resetSlider}
                      isFa={isFa}
                    />
                  </div>
                )}

                {/* ============ TAB 3B: 3D SOLAR SYSTEM ENGINE & HUD ============ */}
                {tab === 'scene3d' && (
                  <AdminScene3DControls
                    draft={draft}
                    updateField={updateField}
                    persistSingleSetting={persistSingleSetting}
                    onApplyPreset={applySettingsBatch}
                    onCommitSlider={persistSliderOnRelease}
                    onStepSlider={stepSlider}
                    onResetSlider={resetSlider}
                    isFa={isFa}
                  />
                )}

                {/* ============ TAB 4: SECTION VISIBILITY & PROJECTS LAYOUT ============ */}
                {tab === 'sections' && (
                  <div className="space-y-5">
                    <AdminProjectsLayoutControls
                      draft={draft}
                      updateField={updateField}
                      onApplyPreset={applySettingsBatch}
                      isFa={isFa}
                    />
                    <div>
                      <p className="mb-2 text-xs text-slate-400">
                        {isFa
                          ? 'با تغییر هر کلید، نمایش آن بخش در نمای سه‌بعدی و دوبعدی فوراً اعمال و ذخیره می‌شود.'
                          : 'Toggle any section on or off across both 3D Space HUD and Classic 2D View (saved immediately).'}
                      </p>
                      <div className="divide-y divide-slate-800/80 border border-slate-800 bg-[#050914]">
                        {sectionToggleRows.map((row) => {
                          const enabled = Boolean(draft[row.key]);
                          return (
                            <div
                              key={row.key}
                              className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[#081022]"
                            >
                              <span className="font-medium text-slate-200">
                                {isFa ? row.fa : row.en}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                onClick={() =>
                                  updateField(
                                    row.key,
                                    !enabled as SiteSettings[typeof row.key]
                                  )
                                }
                                className="inline-flex shrink-0 items-center gap-2.5"
                              >
                                <span
                                  className={`text-[11px] font-medium ${
                                    enabled ? 'text-emerald-400' : 'text-slate-500'
                                  }`}
                                >
                                  {enabled
                                    ? isFa
                                      ? 'نمایش'
                                      : 'Visible'
                                    : isFa
                                      ? 'مخفی'
                                      : 'Hidden'}
                                </span>
                                <span
                                  dir="ltr"
                                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                                    enabled
                                      ? 'border-emerald-400/60 bg-emerald-500/25'
                                      : 'border-slate-700 bg-slate-800'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                                      enabled
                                        ? 'translate-x-4 bg-emerald-400'
                                        : 'translate-x-0.5 bg-slate-400'
                                    }`}
                                  />
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* ---------- Section display order ---------- */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {isFa ? 'ترتیب نمایش بخش‌ها' : 'Section Display Order'}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                            {isFa
                              ? 'ترتیب بخش‌ها در نمای دو‌بعدی و مسیر سفر سه‌بعدی. پس از جابه‌جایی، دکمه ذخیره را بزنید.'
                              : 'Applies to both the 2D layout and the 3D journey order. Click Save Settings below after reordering.'}
                          </p>
                        </div>
                        {JSON.stringify(draft.sectionOrder) !==
                          JSON.stringify(DEFAULT_SITE_SETTINGS.sectionOrder) && (
                          <button
                            type="button"
                            onClick={() =>
                              updateField('sectionOrder', [
                                ...DEFAULT_SITE_SETTINGS.sectionOrder,
                              ])
                            }
                            className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#050914] px-2.5 text-[11px] text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{isFa ? 'ترتیب پیش‌فرض' : 'Reset Order'}</span>
                          </button>
                        )}
                      </div>

                      <div className="mt-2 divide-y divide-slate-800/80 border border-slate-800 bg-[#050914]">
                        {draft.sectionOrder.map((id, idx) => {
                          const meta = sectionOrderMeta[id as SectionOrderId];
                          if (!meta) return null;
                          const sectionVisible = isSectionVisibleById(
                            id as SectionOrderId
                          );
                          return (
                            <div
                              key={id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  dir="ltr"
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center border border-slate-800 bg-[#090F1E] font-mono text-[10px] font-semibold tabular-nums text-cyan-400"
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="truncate font-medium text-slate-200">
                                  {isFa ? meta.fa : meta.en}
                                </span>
                                <span
                                  className={`shrink-0 border px-1.5 py-0.5 text-[10px] ${
                                    sectionVisible
                                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                      : 'border-slate-700 bg-slate-800/70 text-slate-500'
                                  }`}
                                >
                                  {sectionVisible
                                    ? isFa
                                      ? 'فعال'
                                      : 'Visible'
                                    : isFa
                                      ? 'مخفی'
                                      : 'Hidden'}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={isFa ? 'انتقال به بالا' : 'Move up'}
                                  disabled={idx === 0}
                                  onClick={() => moveSection(id, -1)}
                                  className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-30"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={isFa ? 'انتقال به پایین' : 'Move down'}
                                  disabled={idx === draft.sectionOrder.length - 1}
                                  onClick={() => moveSection(id, 1)}
                                  className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-30"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* ---------- Hide individual projects ---------- */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {isFa ? 'پنهان‌کردن پروژه‌های خاص' : 'Hide Specific Projects'}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                            {isFa
                              ? 'پروژه در پنل ادمین باقی می‌ماند ولی از دید بازدیدکننده مخفی می‌شود.'
                              : 'Keeps projects in your CMS while hiding them from public visitors.'}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          {isFa
                            ? `${draft.hiddenProjectIds.length} مخفی از ${projectHideCandidates.length}`
                            : `${draft.hiddenProjectIds.length} / ${projectHideCandidates.length} hidden`}
                        </span>
                      </div>

                      {projectHideCandidates.length > 4 && (
                        <div className="relative mt-2">
                          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                          <input
                            aria-label={isFa ? 'جستجو برای پنهان‌کردن پروژه' : 'Search projects to hide'}
                            type="search"
                            value={projectHideSearch}
                            onChange={(e) => setProjectHideSearch(e.target.value)}
                            placeholder={
                              isFa ? 'جستجوی پروژه...' : 'Filter projects...'
                            }
                            className="w-full border border-slate-800 bg-[#050914] py-1.5 pe-3 ps-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                          />
                        </div>
                      )}

                      <div
                        data-allow-scroll="true"
                        className="mt-2 max-h-60 divide-y divide-slate-800/80 overflow-y-auto overscroll-contain border border-slate-800 bg-[#050914]"
                      >
                        {filteredHideProjects.map((proj) => {
                          const hidden = draft.hiddenProjectIds.includes(proj.id);
                          return (
                            <div
                              key={proj.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-[#081022]"
                            >
                              <span className="min-w-0 truncate text-slate-200">
                                {isFa ? proj.titleFa || proj.titleEn : proj.titleEn}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={hidden}
                                onClick={() => toggleProjectHidden(proj.id, !hidden)}
                                className="inline-flex shrink-0 items-center gap-2"
                              >
                                <span
                                  className={`text-[11px] font-medium ${
                                    hidden ? 'text-rose-400' : 'text-slate-400'
                                  }`}
                                >
                                  {hidden
                                    ? isFa
                                      ? 'مخفی از بازدیدکننده'
                                      : 'Hidden'
                                    : isFa
                                      ? 'در معرض نمایش'
                                      : 'Public'}
                                </span>
                                <span
                                  dir="ltr"
                                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                                    hidden
                                      ? 'border-rose-400/60 bg-rose-500/25'
                                      : 'border-slate-700 bg-slate-800'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                                      hidden
                                        ? 'translate-x-4 bg-rose-400'
                                        : 'translate-x-0.5 bg-slate-400'
                                    }`}
                                  />
                                </span>
                              </button>
                            </div>
                          );
                        })}
                        {filteredHideProjects.length === 0 && (
                          <div className="px-4 py-6 text-center text-xs text-slate-500">
                            {isFa
                              ? 'پروژه‌ای مطابق جستجو پیدا نشد.'
                              : 'No matching projects found.'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ============ TAB: SEO, DOCUMENT TITLE, CV & MAINTENANCE ============ */}
                {tab === 'seo' && (
                  <div className="space-y-5">
                    <AdminSeoMaintenanceControls
                      draft={draft}
                      updateField={updateField}
                      isFa={isFa}
                    />
                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <p className="text-xs font-semibold text-white">
                        {isFa ? 'عنوان و توضیحات سئو' : 'SEO Title & Description'}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {isFa
                          ? 'این مقادیر در تب مرورگر و پیش‌نمایش گوگل/شبکه‌های اجتماعی استفاده می‌شوند.'
                          : 'Used for the browser tab title and search/social previews.'}
                      </p>
                      <div className="mt-3 space-y-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'عنوان (انگلیسی)' : 'Title (English)'}
                          </label>
                          <input
                            aria-label={isFa ? 'عنوان سئوی انگلیسی' : 'SEO title in English'}
                            type="text"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.metaTitleEn.max}
                            value={draft.metaTitleEn}
                            onChange={(e) => updateField('metaTitleEn', e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'عنوان (فارسی)' : 'Title (Persian)'}
                          </label>
                          <input
                            aria-label={isFa ? 'عنوان سئوی فارسی' : 'SEO title in Persian'}
                            type="text"
                            dir="rtl"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.metaTitleFa.max}
                            value={draft.metaTitleFa}
                            onChange={(e) => updateField('metaTitleFa', e.target.value)}
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="block text-[11px] font-medium text-slate-300">
                              {isFa ? 'توضیحات متا (انگلیسی)' : 'Meta description (English)'}
                            </label>
                            <span className="font-mono text-[10px] tabular-nums text-slate-500">
                              {draft.metaDescriptionEn.length}/{SITE_SETTINGS_LIMITS.metaDescriptionEn.max}
                            </span>
                          </div>
                          <textarea
                            aria-label={isFa ? 'توضیحات متای انگلیسی' : 'Meta description in English'}
                            rows={3}
                            dir="ltr"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.metaDescriptionEn.max}
                            value={draft.metaDescriptionEn}
                            onChange={(e) =>
                              updateField('metaDescriptionEn', e.target.value)
                            }
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="block text-[11px] font-medium text-slate-300">
                              {isFa ? 'توضیحات متا (فارسی)' : 'Meta description (Persian)'}
                            </label>
                            <span className="font-mono text-[10px] tabular-nums text-slate-500">
                              {draft.metaDescriptionFa.length}/{SITE_SETTINGS_LIMITS.metaDescriptionFa.max}
                            </span>
                          </div>
                          <textarea
                            aria-label={isFa ? 'توضیحات متای فارسی' : 'Meta description in Persian'}
                            rows={3}
                            dir="rtl"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.metaDescriptionFa.max}
                            value={draft.metaDescriptionFa}
                            onChange={(e) =>
                              updateField('metaDescriptionFa', e.target.value)
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <p className="text-xs font-semibold text-white">
                        {isFa ? 'فایل رزومه (CV)' : 'CV Download'}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {isFa
                          ? 'آدرس فایل و نامی که هنگام دانلود پیشنهاد می‌شود.'
                          : 'File URL and the filename suggested on download.'}
                      </p>
                      <div className="mt-3 space-y-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'آدرس فایل رزومه' : 'CV file URL'}
                          </label>
                          <input
                            aria-label={isFa ? 'آدرس فایل رزومه برای دانلود' : 'Resume download file URL'}
                            type="text"
                            dir="ltr"
                            placeholder="/Parsa_Vakili_Resume.pdf"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.cvUrl.max}
                            value={draft.cvUrl}
                            onChange={(e) => updateField('cvUrl', e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'نام فایل هنگام دانلود' : 'Download filename'}
                          </label>
                          <input
                            aria-label={isFa ? 'نام فایل برای دانلود رزومه' : 'Resume download filename'}
                            type="text"
                            dir="ltr"
                            className={INPUT_CLASS}
                            maxLength={SITE_SETTINGS_LIMITS.cvFilename.max}
                            value={draft.cvFilename}
                            onChange={(e) => updateField('cvFilename', e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <p className="text-xs font-semibold text-white">
                        {isFa
                          ? 'متن راهنمای پرداخت در صفحه سفارش'
                          : 'Payment instructions shown to customers'}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {isFa
                          ? 'اگر خالی باشد، متن پیش‌فرض نمایش داده می‌شود.'
                          : 'Leave empty to keep the built-in default text.'}
                      </p>
                      <div className="mt-3 space-y-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'متن (انگلیسی)' : 'Instructions (English)'}
                          </label>
                          <textarea
                            aria-label={isFa ? 'دستورالعمل پرداخت به انگلیسی' : 'Payment instructions in English'}
                            rows={3}
                            className={INPUT_CLASS}
                            maxLength={800}
                            value={draft.shopPaymentInstructionsEn}
                            onChange={(e) =>
                              updateField('shopPaymentInstructionsEn', e.target.value)
                            }
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-300">
                            {isFa ? 'متن (فارسی)' : 'Instructions (Persian)'}
                          </label>
                          <textarea
                            aria-label={isFa ? 'دستورالعمل پرداخت به فارسی' : 'Payment instructions in Persian'}
                            rows={3}
                            dir="rtl"
                            className={INPUT_CLASS}
                            maxLength={800}
                            value={draft.shopPaymentInstructionsFa}
                            onChange={(e) =>
                              updateField('shopPaymentInstructionsFa', e.target.value)
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ============ TAB: AI ASSISTANT (GEMINI 3.5) ============ */}
                {tab === 'ai_assistant' && (
                  <AdminAiAssistantControls
                    draft={draft}
                    updateField={updateField}
                    toggleImmediate={(key, next, labelFa, labelEn) =>
                      persistSingleSetting(
                        key,
                        next as SiteSettings[typeof key],
                        isFa ? `${labelFa} ذخیره شد.` : `${labelEn} saved.`
                      )
                    }
                    persistSingleSetting={persistSingleSetting}
                    isFa={isFa}
                  />
                )}

                {tab === 'ai_studio' && <AiAdminDashboard isRtl={isFa} />}

                {/* ============ TAB 5: ACCOUNT SECURITY & CREDENTIALS ============ */}
                {tab === 'security' && (
                  <div className="space-y-5">
                    {authNotice && (
                      <div className="flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{authNotice}</span>
                      </div>
                    )}

                    {/* Active Session Summary */}
                    <div className="grid gap-3 border border-slate-800 bg-[#050914] p-4 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {isFa ? 'حساب فعال' : 'Active Identity'}
                        </p>
                        <p dir="ltr" className="mt-1 font-mono text-xs text-white">
                          {adminIdentity ?? '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {isFa ? 'روش ورود فعلی' : 'Sign-In Method'}
                        </p>
                        <p className="mt-1 text-xs font-medium text-cyan-500">
                          {authMethod === 'manual'
                            ? isFa
                              ? 'نام کاربری و رمز عبور قوی'
                              : 'Strong Username & Password'
                            : isFa
                              ? 'حساب گوگل (OAuth)'
                              : 'Google Sign-In (OAuth)'}
                        </p>
                      </div>
                    </div>

                    {/* Manage Manual Strong Login Credentials */}
                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <h3 className="text-xs font-bold text-white">
                        {needsSetup
                          ? isFa
                            ? 'ایجاد نام کاربری و رمز عبور قوی برای ورود دستی'
                            : 'Set Up Manual Strong Login Credentials'
                          : isFa
                            ? 'تغییر نام کاربری یا رمز عبور ورود دستی'
                            : 'Change Manual Login Username or Password'}
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {isFa
                          ? 'ورود دستی مستقیماً روی سرور برنامه با رمزنگاری scrypt و محافظت در برابر حملات Brute-Force کار می‌کند و هیچ نیازی به فایربیس یا VPN ندارد.'
                          : 'Manual login runs directly on your backend server with salted scrypt hashing and brute-force lockout protection—no Google/Firebase access required.'}
                      </p>

                      {envOverrideActive ? (
                        <div className="mt-4 border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                          {isFa
                            ? 'متغیرهای محیطی ADMIN_USERNAME و ADMIN_PASSWORD روی سرور فعال هستند و اولویت دارند. برای تغییر نام کاربری یا رمز عبور، آن‌ها را از بخش Secrets سرور ویرایش کنید.'
                            : 'Server environment variables ADMIN_USERNAME and ADMIN_PASSWORD are active and override database credentials. Update them in your server Secrets panel.'}
                        </div>
                      ) : (
                        <form
                          onSubmit={handleSecuritySubmit}
                          className="mt-4 space-y-3"
                        >
                          {!needsSetup && (
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                                {isFa
                                  ? 'رمز عبور فعلی (برای تأیید هویت)'
                                  : 'Current Password (required)'}
                              </label>
                              <div className="relative">
                                <input
                                  aria-label={isFa ? 'رمز عبور فعلی برای تأیید هویت' : 'Current password for identity verification'}
                                  type={secShowPasswords ? 'text' : 'password'}
                                  dir="ltr"
                                  required
                                  autoComplete="current-password"
                                  value={secCurrentPassword}
                                  onChange={(e) =>
                                    setSecCurrentPassword(e.target.value)
                                  }
                                  placeholder="••••••••••••"
                                  className={`${INPUT_CLASS} pe-9`}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSecShowPasswords((p) => !p)
                                  }
                                  aria-label="Toggle password visibility"
                                  className="absolute inset-y-0 end-0 flex items-center px-2.5 text-slate-400 hover:text-white"
                                >
                                  {secShowPasswords ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-300">
                              {isFa
                                ? 'نام کاربری ورود دستی (۳ تا ۳۲ کاراکتر)'
                                : 'Manual Login Username (3–32 chars)'}
                            </label>
                            <input
                              aria-label={isFa ? 'نام کاربری ورود دستی' : 'Manual login username'}
                              type="text"
                              dir="ltr"
                              required
                              minLength={3}
                              maxLength={32}
                              autoComplete="username"
                              value={secUsername}
                              onChange={(e) => setSecUsername(e.target.value)}
                              placeholder={isFa ? 'نام کاربری' : 'Enter username'}
                              className={INPUT_CLASS}
                            />
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                                {needsSetup
                                  ? isFa
                                    ? 'رمز عبور قوی'
                                    : 'Strong Password'
                                  : isFa
                                    ? 'رمز عبور جدید (اختیاری)'
                                    : 'New Strong Password (optional)'}
                              </label>
                              <input
                                aria-label={isFa ? 'رمز عبور جدید' : 'New password'}
                                type={secShowPasswords ? 'text' : 'password'}
                                dir="ltr"
                                required={needsSetup}
                                minLength={secNewPassword ? 12 : undefined}
                                autoComplete="new-password"
                                value={secNewPassword}
                                onChange={(e) =>
                                  setSecNewPassword(e.target.value)
                                }
                                placeholder="••••••••••••"
                                className={INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                                {isFa
                                  ? 'تکرار رمز عبور جدید'
                                  : 'Confirm New Password'}
                              </label>
                              <input
                                aria-label={isFa ? 'تکرار رمز عبور جدید' : 'Confirm new password'}
                                type={secShowPasswords ? 'text' : 'password'}
                                dir="ltr"
                                required={Boolean(secNewPassword) || needsSetup}
                                autoComplete="new-password"
                                value={secConfirmPassword}
                                onChange={(e) =>
                                  setSecConfirmPassword(e.target.value)
                                }
                                placeholder="••••••••••••"
                                className={INPUT_CLASS}
                              />
                            </div>
                          </div>

                          {(secNewPassword.length > 0 || needsSetup) && (
                            <PasswordStrengthMeter
                              password={secNewPassword}
                              username={secUsername}
                              isFa={isFa}
                            />
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-slate-500">
                              {isFa
                                ? 'پس از ذخیره، تمام نشست‌های قدیمی به‌طور خودکار باطل می‌شوند.'
                                : 'Saving automatically revokes all previous sessions.'}
                            </span>
                            <button
                              type="submit"
                              disabled={authBusy}
                              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-45"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>
                                {authBusy
                                  ? isFa
                                    ? 'در حال ذخیره...'
                                    : 'Saving...'
                                  : needsSetup
                                    ? isFa
                                      ? 'فعال‌سازی ورود دستی'
                                      : 'Enable Manual Login'
                                    : isFa
                                      ? 'ذخیره تغییرات امنیتی'
                                      : 'Update Credentials'}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {/* ============ TAB 6: BACKUP & RESET ============ */}
                {tab === 'backup' && (
                  <div className="space-y-5">
                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <h3 className="text-xs font-bold text-white">
                        {isFa
                          ? 'پشتیبان‌گیری و بازیابی کامل (JSON)'
                          : 'Full Export & Import Backup (JSON)'}
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {isFa
                          ? 'تمام تنظیمات سایت و تمام محتوای اضافه‌شده یا ویرایش‌شده (پروژه‌ها، سوابق، بخش‌های سفارشی و...) را در یک فایل JSON دانلود یا بازیابی کنید.'
                          : 'Export all Site Settings and every CMS override/custom item as a single JSON file, or restore a previous backup anytime.'}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleExportBackup}
                          className="inline-flex h-8 items-center gap-1.5 border border-cyan-500/50 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-500 hover:bg-cyan-500/20"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {isFa ? 'دانلود بکاپ کامل JSON' : 'Export JSON Backup'}
                        </button>
                        <button
                          type="button"
                          disabled={saveBusy || cmsBusy}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-8 items-center gap-1.5 border border-slate-700 bg-[#090F1E] px-3 text-xs font-semibold text-slate-200 hover:border-[#10B981] hover:text-[#10B981] disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {isFa ? 'بازیابی از فایل JSON' : 'Import JSON Backup'}
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="application/json"
                          onChange={handleImportFile}
                          className="hidden"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 border border-rose-500/30 bg-rose-500/5 p-4">
                      <h3 className="text-xs font-bold text-rose-300">
                        {isFa ? 'بازنشانی به حالت پیش‌فرض' : 'Reset to Factory Defaults'}
                      </h3>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/20 pt-3">
                        <span className="text-xs text-slate-300">
                          {isFa
                            ? 'بازنشانی تنظیمات کلی سایت (پروفایل، لینک‌ها، ظاهر)'
                            : 'Reset Site Settings (Profile, Links, Theme)'}
                        </span>
                        {confirmResetSettings ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={saveBusy}
                              onClick={async () => {
                                const ok = await resetSettingsToDefaults();
                                setConfirmResetSettings(false);
                                if (ok) {
                                  setDraft(DEFAULT_SITE_SETTINGS);
                                  setSavedNotice(
                                    isFa
                                      ? 'تنظیمات سایت به حالت پیش‌فرض برگشت.'
                                      : 'Site settings reset to defaults.'
                                  );
                                }
                              }}
                              className="h-7 border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-semibold text-rose-100"
                            >
                              {isFa ? 'تأیید بازنشانی' : 'Confirm Reset'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetSettings(false)}
                              className="h-7 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300"
                            >
                              {isFa ? 'انصراف' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!hasRemoteOverrides || saveBusy}
                            onClick={() => setConfirmResetSettings(true)}
                            className="inline-flex h-8 items-center gap-1.5 border border-rose-500/50 bg-[#090F1E] px-3 text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {isFa ? 'بازنشانی تنظیمات' : 'Reset Settings'}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/20 pt-3">
                        <span className="text-xs text-slate-300">
                          {isFa
                            ? `بازنشانی کل محتوای CMS (${Object.keys(cmsItemsMap).length} تغییر ذخیره‌شده)`
                            : `Reset all CMS Content (${Object.keys(cmsItemsMap).length} saved items/overrides)`}
                        </span>
                        {confirmResetCms ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={cmsBusy}
                              onClick={async () => {
                                const ok = await resetAllCmsItems();
                                setConfirmResetCms(false);
                                if (ok) {
                                  setSavedNotice(
                                    isFa
                                      ? 'تمام تغییرات محتوا به پیش‌فرض بازنشانی شد.'
                                      : 'All CMS items reset to built-in defaults.'
                                  );
                                }
                              }}
                              className="h-7 border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-semibold text-rose-100"
                            >
                              {isFa ? 'تأیید پاک‌سازی' : 'Confirm Clear All'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetCms(false)}
                              className="h-7 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300"
                            >
                              {isFa ? 'انصراف' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              Object.keys(cmsItemsMap).length === 0 || cmsBusy
                            }
                            onClick={() => setConfirmResetCms(true)}
                            className="inline-flex h-8 items-center gap-1.5 border border-rose-500/50 bg-[#090F1E] px-3 text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {isFa ? 'بازنشانی کل محتوا' : 'Reset All Content'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ============ CMS TABS (FULL ADD / EDIT / DELETE / REORDER) ============ */}
                {tab === 'cms_projects' && (
                  <div className="space-y-5">
                    {/* ---------- Editable project categories ---------- */}
                    <div className="border border-slate-800 bg-[#050914] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {isFa ? 'دسته‌بندی پروژه‌ها' : 'Project Categories'}
                          </p>
                          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-slate-400">
                            {isFa
                              ? 'نام دسته در فیلترها و روی کارت پروژه‌ها نمایش داده می‌شود. توجه: «کلید» همان مقداری است که پروژه‌ها با آن دسته‌بندی می‌شوند؛ اگر کلید را عوض کنی، پروژه‌های قبلی دیگر در آن دسته دیده نمی‌شوند.'
                              : 'The labels are shown in the filter and on project cards. The "key" is the stored value projects are grouped by — renaming a key moves existing projects out of that category.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateField('projectCategories', [
                              ...draft.projectCategories,
                              {
                                name: isFa ? 'دسته جدید' : 'New Category',
                                labelEn: 'New Category',
                                labelFa: 'دسته جدید',
                              },
                            ])
                          }
                          disabled={draft.projectCategories.length >= 12}
                          className="inline-flex h-7 items-center gap-1 border border-slate-700 px-2.5 text-[11px] text-slate-200 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-40"
                        >
                          <span aria-hidden="true">+</span>{' '}
                          {isFa ? 'افزودن دسته' : 'Add category'}
                        </button>
                      </div>

                      <div className="mt-3 space-y-2">
                        {draft.projectCategories.length > 0 && (
                          <div className="hidden gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:grid sm:grid-cols-[1fr_1fr_1fr_36px]">
                            <span>{isFa ? 'کلید سیستمی (Key)' : 'Category Key'}</span>
                            <span>{isFa ? 'عنوان انگلیسی' : 'English Label'}</span>
                            <span>{isFa ? 'عنوان فارسی' : 'Persian Label'}</span>
                            <span className="sr-only">{isFa ? 'حذف' : 'Remove'}</span>
                          </div>
                        )}
                        {draft.projectCategories.map((cat, idx) => (
                          <div
                            key={`${cat.name}-${idx}`}
                            className="grid gap-2 border border-slate-800 bg-[#03070f] p-2.5 sm:grid-cols-[1fr_1fr_1fr_auto]"
                          >
                            <input
                              type="text"
                              dir="ltr"
                              aria-label="category key"
                              placeholder={isFa ? 'کلید' : 'Key'}
                              className={`${INPUT_CLASS} font-mono text-[11px]`}
                              value={cat.name}
                              maxLength={48}
                              onChange={(e) =>
                                updateProjectCategory(idx, { name: e.target.value })
                              }
                            />
                            <input
                              type="text"
                              dir="ltr"
                              aria-label="English label"
                              placeholder="English Label"
                              className={INPUT_CLASS}
                              value={cat.labelEn}
                              maxLength={60}
                              onChange={(e) =>
                                updateProjectCategory(idx, { labelEn: e.target.value })
                              }
                            />
                            <input
                              type="text"
                              dir="rtl"
                              aria-label="Persian label"
                              placeholder="عنوان فارسی"
                              className={INPUT_CLASS}
                              value={cat.labelFa}
                              maxLength={60}
                              onChange={(e) =>
                                updateProjectCategory(idx, { labelFa: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateField(
                                  'projectCategories',
                                  draft.projectCategories.filter((_, i) => i !== idx)
                                )
                              }
                              className="inline-flex h-9 w-9 items-center justify-center border border-slate-700 text-xs text-rose-300 hover:border-rose-500 hover:text-rose-200"
                              aria-label={isFa ? 'حذف دسته' : 'Remove category'}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {draft.projectCategories.length === 0 && (
                          <p className="text-[11px] text-amber-300">
                            {isFa
                              ? 'بدون دسته، سه دسته‌ی پیش‌فرض استفاده می‌شود.'
                              : 'With no categories saved, the three built-in ones are used.'}
                          </p>
                        )}
                      </div>
                    </div>

                    <CmsCollectionManager kind="project" isFa={isFa} />
                  </div>
                )}

                {tab === 'cms_experience' && (
                  <CmsCollectionManager kind="experience" isFa={isFa} />
                )}

                {tab === 'cms_credentials' && (
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      {(
                        [
                          { id: 'workshop', en: 'Workshops', fa: 'کارگاه‌ها' },
                          { id: 'certification', en: 'Certifications', fa: 'مدارک و گواهینامه‌ها' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setCredSubKind(sub.id)}
                          className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            credSubKind === sub.id
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                              : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
                          }`}
                        >
                          {isFa ? sub.fa : sub.en}
                        </button>
                      ))}
                    </div>
                    <CmsCollectionManager kind={credSubKind} isFa={isFa} />
                  </div>
                )}

                {tab === 'cms_skills_edu' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'skillGroup', en: 'Skill Groups', fa: 'گروه‌های مهارتی' },
                          { id: 'education', en: 'Education', fa: 'تحصیلات' },
                          { id: 'language', en: 'Languages', fa: 'زبان‌ها' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setSkillsSubKind(sub.id)}
                          className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            skillsSubKind === sub.id
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                              : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
                          }`}
                        >
                          {isFa ? sub.fa : sub.en}
                        </button>
                      ))}
                    </div>
                    <CmsCollectionManager kind={skillsSubKind} isFa={isFa} />
                  </div>
                )}

                {tab === 'cms_kpis_reviews' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'kpi', en: 'Hero KPIs', fa: 'آمارهای شاخص (KPI)' },
                          { id: 'testimonial', en: 'Recommendations', fa: 'توصیه‌نامه‌ها' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setKpiSubKind(sub.id)}
                          className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            kpiSubKind === sub.id
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                              : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
                          }`}
                        >
                          {isFa ? sub.fa : sub.en}
                        </button>
                      ))}
                    </div>
                    <CmsCollectionManager kind={kpiSubKind} isFa={isFa} />
                  </div>
                )}

                {tab === 'cms_custom' && (
                  <CmsCollectionManager kind="customSection" isFa={isFa} />
                )}

                {tab === 'messages' && (
                  <ContactMessagesAdminManager isFa={isFa} />
                )}

                {tab === 'guestbook' && (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-400">
                      {isFa
                        ? 'پیام‌های ناشناس که منتظر تأیید هستند. فقط پیام‌های تأییدشده در سایت دیده می‌شوند و می‌توانی به هرکدام پاسخ عمومی بدهی.'
                        : 'Anonymous messages awaiting review. Only approved messages are visible on the site, and you can attach a public reply to any of them.'}
                    </p>
                    <GuestbookAdminManager isFa={isFa} />
                  </div>
                )}

                {tab === 'blog' && <BlogAdminManager isFa={isFa} />}

                {tab === 'shop_analytics' && (
                  <ShopAnalyticsCouponsManager isFa={isFa} />
                )}
                {tab === 'shop_products' && <ShopAdminManager isFa={isFa} />}
                {tab === 'shop_orders' && <OrdersAdminManager isFa={isFa} />}
                {tab === 'shop_customers' && (
                  <ShopCustomersAdminManager isFa={isFa} />
                )}
                {tab === 'shop_behavior' && (
                  <AdminShopBehaviorControls
                    draft={draft}
                    updateField={updateField}
                    isFa={isFa}
                  />
                )}
                {tab === 'shop_alerts' && (
                  <StoreAlertsPaymentManager isFa={isFa} />
                )}
              </div>

              {/* Sticky Footer for Site Settings Tabs (or whenever unsaved draft changes exist) */}
              {(isSettingsTab || hasUnsavedChanges) && (
                <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/12 bg-white/[0.03] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3">
                  <div className="text-[11px] text-slate-300/85">
                    {hasUnsavedChanges
                      ? isFa
                        ? 'تغییرات ذخیره‌نشده دارید.'
                        : 'You have unsaved changes.'
                      : lastSavedAt
                        ? isFa
                          ? 'آخرین ذخیره هماهنگ است.'
                          : 'All settings synced with database.'
                        : isFa
                          ? 'در حال استفاده از تنظیمات پیش‌فرض.'
                          : 'Using default settings.'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {TAB_SETTINGS_KEYS[tab] && (
                      <button
                        type="button"
                        data-testid="admin-reset-tab"
                        disabled={saveBusy}
                        onClick={resetActiveTabToDefaults}
                        className="lg-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs text-slate-300 hover:text-white sm:h-8"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>
                          {isFa ? 'بازنشانی این تب' : 'Reset Tab'}
                        </span>
                      </button>
                    )}
                    {hasUnsavedChanges && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(settings);
                          setSavedNotice(null);
                          restoreSavedPreview();
                        }}
                        className="lg-btn h-10 rounded-xl px-3 text-xs sm:h-8"
                      >
                        {isFa ? 'لغو تغییرات' : 'Discard'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saveBusy || !hasUnsavedChanges}
                      onClick={handleSaveSettings}
                      className="lg-btn--prominent inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold sm:h-8"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saveBusy
                        ? isFa
                          ? 'در حال ذخیره...'
                          : 'Saving...'
                        : isFa
                          ? 'ذخیره تنظیمات سایت'
                          : 'Save Site Settings'}
                    </button>
                  </div>
                </footer>
              )}
            </div>
        </div>

        {/* In-App Unsaved Changes Close Confirmation Overlay */}
        {confirmCloseOpen && (
          <div
            ref={confirmCloseDialogRef}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-label={isFa ? 'تغییرات ذخیره‌نشده' : 'Unsaved Changes'}
            onClick={() => setConfirmCloseOpen(false)}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="lg-panel-readable w-full max-w-md rounded-2xl p-5 text-slate-100"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isFa
                      ? 'تغییرات ذخیره‌نشده دارید'
                      : 'You have unsaved changes'}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-200/90">
                    {isFa
                      ? 'قبل از بستن پنل مدیریت، تغییرات ویرایش‌شده را ذخیره کنید یا بدون ذخیره ببندید.'
                      : 'Choose whether to save your pending edits before closing the admin console or discard them.'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCloseOpen(false)}
                  className="lg-btn h-8 rounded-xl px-3 text-xs font-medium"
                >
                  {isFa ? 'ادامه ویرایش' : 'Keep Editing'}
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="lg-btn h-8 rounded-xl px-3 text-xs font-semibold text-rose-300 ring-1 ring-rose-400/40"
                >
                  {isFa ? 'بستن بدون ذخیره' : 'Discard & Close'}
                </button>
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() => {
                    void saveRef.current().then((ok) => {
                      if (ok) handleClose();
                    });
                  }}
                  className="lg-btn--prominent inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {saveBusy
                      ? isFa
                        ? 'در حال ذخیره...'
                        : 'Saving...'
                      : isFa
                        ? 'ذخیره و بستن'
                        : 'Save & Close'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
