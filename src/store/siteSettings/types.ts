import type { StoreApi } from 'zustand';
import type { BlogThemeId } from '../../blog/blogThemes';
import type { CmsItemRecord } from '../../cms/cmsTypes';

export type AdminAuthMethod = 'manual' | 'google';
export type AiRoutingMode = 'smart-split' | 'vercel-only' | 'render-first';

export interface ProjectCategorySetting {
  name: string;
  labelEn: string;
  labelFa: string;
}

/** Section ids allowed in `sectionOrder` (unknown ids are dropped). */
export const SECTION_ORDER_IDS = [
  'projects',
  'experience',
  'workshops',
  'skillsEdu',
  'certifications',
  'testimonials',
  'customSections',
  'contact',
] as const;

export type SectionOrderId = (typeof SECTION_ORDER_IDS)[number];

export type StorageIssue =
  | 'no-credentials'
  | 'sdk-missing'
  | 'unreachable'
  | 'invalid-key';

export type StorageBackend =
  | 'firestore'
  | 'sqlite'
  | 'json-file'
  | 'json-tmp';

export interface AuthStatusResponse {
  needsSetup: boolean;
  envOverrideActive: boolean;
  authenticated: boolean;
  method: AdminAuthMethod | null;
  identity: string | null;
  username: string | null;
  /** Rehydrated or sliding-refreshed in-memory Bearer token from the signed HttpOnly cookie. */
  token?: string;
  /** True when the admin account is stored on a throwaway serverless /tmp. */
  storageEphemeral?: boolean;
  /** Which backend is really persisting data right now. */
  storageBackend?: StorageBackend;
  /** Why the durable backend is not active, so the fix is obvious. */
  storageIssue?: StorageIssue | null;
}

export interface SiteSettings {
  nameEn: string;
  nameFa: string;
  shortMark: string;
  headlineEn: string;
  headlineFa: string;
  summaryEn: string;
  summaryFa: string;
  locationEn: string;
  locationFa: string;
  profileImageUrl: string;
  announcementEn: string;
  announcementFa: string;
  showAnnouncement: boolean;
  announcementTone: 'emerald' | 'cyan' | 'amber' | 'rose';
  announcementLinkUrl: string;
  heroTaglineEn: string;
  heroTaglineFa: string;
  heroPrimaryCtaEn: string;
  heroPrimaryCtaFa: string;
  heroSecondaryCtaEn: string;
  heroSecondaryCtaFa: string;
  availabilityStatus: 'available' | 'busy' | 'hidden';
  availabilityLabelEn: string;
  availabilityLabelFa: string;
  showHeroPortrait: boolean;
  showHeroSignature: boolean;
  showHeroKpis: boolean;
  showHeroSocials: boolean;
  showHeroCtaButtons: boolean;
  showHeroLocationPill: boolean;
  portraitCaptionLeftEn: string;
  portraitCaptionLeftFa: string;
  portraitCaptionRight: string;
  footerCopyrightEn: string;
  footerCopyrightFa: string;
  // Navigation & Footer controls
  stickyNavbar: boolean;
  showNavBrand: boolean;
  showNavLangToggle: boolean;
  showNavThemeToggle: boolean;
  showNavViewSwitch: boolean;
  showNavCvButton: boolean;
  showFooterSocials: boolean;
  showFooterContact: boolean;
  showFooterBackToTop: boolean;
  showLoadingScreen: boolean;
  // Contact, Socials & Forms
  email: string;
  phone: string;
  phoneDisplay: string;
  telegram: string;
  telegramDisplay: string;
  instagram: string;
  instagramDisplay: string;
  linkedin: string;
  github: string;
  githubDisplay: string;
  website: string;
  cvUrl: string;
  whatsappUrl: string;
  youtubeUrl: string;
  xUrl: string;
  showEmail: boolean;
  showPhone: boolean;
  showTelegram: boolean;
  showInstagram: boolean;
  showLinkedin: boolean;
  showGithub: boolean;
  showWebsite: boolean;
  showCvDownload: boolean;
  enableContactForm: boolean;
  contactShowBudgetTimeline: boolean;
  contactDefaultInquiryType:
    | 'project'
    | 'collaboration'
    | 'consultation'
    | 'support'
    | 'general';
  contactFormTitleEn: string;
  contactFormTitleFa: string;
  contactSuccessMsgEn: string;
  contactSuccessMsgFa: string;
  guestbookAllowPublicLink: boolean;
  guestbookTitleEn: string;
  guestbookTitleFa: string;
  guestbookIntroEn: string;
  guestbookIntroFa: string;
  // Defaults, Theme, Typography & Effects
  defaultLanguage: 'en' | 'fa';
  defaultViewMode: 'space' | 'classic';
  defaultTheme: 'dark' | 'light';
  accentColor: string;
  secondaryAccentColor: string;
  surfacePreset:
    | 'cyber-slate'
    | 'midnight-obsidian'
    | 'deep-emerald'
    | 'carbon-neutral';
  blogTheme: BlogThemeId;
  fontPresetFa: 'tech-iranian' | 'modern-clean' | 'editorial-classic';
  fontPresetEn: 'tech-grotesk' | 'clean-sans' | 'mono-lab';
  fontScale: number;
  borderRadiusStyle: 'sharp' | 'balanced' | 'pill';
  glassBlurStrength: number;
  enableLiquidButtonWave: boolean;
  liquidWaveIntensity: number;
  enableLiquidGlassMode: boolean;
  enableCardTilt: boolean;
  showScrollCircuitRail: boolean;
  showAmbientOrbs: boolean;
  enable2dBgScene: boolean;
  enableScrollReveal: boolean;
  // 3D Solar System Engine & HUD controls
  pcbBackgroundIntensity: number;
  starfieldOpacity: number;
  autoOrbitSpeed: number;
  glowIntensity: number;
  planetOrbitSpeed: number;
  sceneExposure: number;
  fogDensityScale: number;
  spaceBgColor: string;
  starDensityScale: number;
  cameraFov: number;
  enableWheelSectorNav: boolean;
  showTargetingReticle: boolean;
  show3dStepper: boolean;
  hudDefaultPanelOpen: boolean;
  preferredQualityTier: 'auto' | 'high' | 'medium' | 'low';
  showOnboardingGuide: boolean;
  // Section Visibility & Layout
  showProjects: boolean;
  showShop: boolean;
  showExperience: boolean;
  showWorkshops: boolean;
  showSkillsEdu: boolean;
  showCertifications: boolean;
  showTestimonials: boolean;
  showGuestbook: boolean;
  showContact: boolean;
  showCustomSections: boolean;
  hiddenProjectIds: string[];
  /** Homepage/section ordering for the 2D and 3D section views. */
  sectionOrder: string[];
  projectsGridColumns: 2 | 3;
  showProjectCategoryFilter: boolean;
  showProjectTechStack: boolean;
  showProjectHighlights: boolean;
  projectsDefaultCategory: string;
  /** Store shipping fees — the server recalculates the final order total from these. */
  shippingPostToman: number;
  shippingExpressToman: number;
  shippingPostUsd: number;
  shippingExpressUsd: number;
  freeShippingThresholdToman: number;
  freeShippingThresholdUsd: number;
  /** Storefront behavior & display controls. */
  shopDefaultCurrency: 'TOMAN' | 'USD';
  shopAllowCurrencySwitch: boolean;
  shopShowFeaturedSpotlight: boolean;
  shopShowGuaranteesStrip: boolean;
  shopShowSearchAndSort: boolean;
  shopShowOutOfStock: boolean;
  shopGridColumns: 2 | 3;
  shopTitleEn: string;
  shopTitleFa: string;
  shopSubtitleEn: string;
  shopSubtitleFa: string;
  shopEnableExpressShipping: boolean;
  shopEnableReviews: boolean;
  shopAutoApproveReviews: boolean;
  /** Copy shown to customers on the checkout / payment instructions step. */
  shopPaymentInstructionsEn: string;
  shopPaymentInstructionsFa: string;
  /** SEO / document metadata & Maintenance mode. */
  metaTitleEn: string;
  metaTitleFa: string;
  metaDescriptionEn: string;
  metaDescriptionFa: string;
  metaKeywordsEn: string;
  metaKeywordsFa: string;
  ogImageUrl: string;
  robotsNoIndex: boolean;
  maintenanceMode: boolean;
  maintenanceTitleEn: string;
  maintenanceTitleFa: string;
  maintenanceMessageEn: string;
  maintenanceMessageFa: string;
  /** Filename used for the CV download link. */
  cvFilename: string;
  /**
   * Editable project categories. `name` is the stored value used by projects,
   * the two labels are what visitors see.
   */
  projectCategories: ProjectCategorySetting[];
  /** Optional per-section reorder copy for categories (comma separated). */
  shopCardNumber: string;
  shopCardHolder: string;
  shopBankName: string;
  shopIban: string;
  shopPaymentLink: string;
  shopSupportWhatsapp: string;
  /** Admin-configurable Gemini AI Assistant controls & custom instructions. */
  aiEnabled: boolean;
  aiShowInSolarSystem: boolean;
  aiPromptOptimizerEnabled: boolean;
  aiIncludeLiveBlogContext: boolean;
  aiIncludeLiveProjectsContext: boolean;
  aiIncludeLiveShopContext: boolean;
  aiAllowScientificQuestions: boolean;
  aiRoutingMode: AiRoutingMode;
  aiModel:
    | 'smart-orchestrator'
    | 'symphony-orchestrator'
    | 'autonomous-agent'
    | 'academic-writer'
    | 'gemini-3.5-flash'
    | 'gemini-3.5-flash-lite'
    | 'gemini-4-hydrogen'
    | 'gemini-4-neon'
    | 'nvidia/nemotron-3-ultra-550b-a55b'
    | 'nvidia/nemotron-3.5-super-vl-120b-a12b'
    | 'nvidia/nemotron-3.5-lightning-30b-a3b'
    | 'nvidia/nemotron-3.5-bolt-e4b'
    | 'moonshotai/kimi-k3.1-pro'
    | 'minimaxai/minimax-m3.1-flash'
    | 'z-ai/glm-5.3-flash'
    | 'perplexity-ai/pplx-decider-v1.3'
    | 'nvidia/nemotron-3.5-decision-8b'
    | 'kumo-tabular'
    | 'kumo-relational';
  aiThinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  aiAssistantNameFa: string;
  aiAssistantNameEn: string;
  aiWelcomeMessageFa: string;
  aiWelcomeMessageEn: string;
  aiPlaceholderFa: string;
  aiPlaceholderEn: string;
  aiPersonaTone: 'scientific-mentor' | 'friendly-guide' | 'concise-engineer';
  aiReplyLanguage: 'auto' | 'fa' | 'en';
  aiResponseDetail: 'concise' | 'balanced' | 'detailed';
  aiSystemInstructionsFa: string;
  aiSystemInstructionsEn: string;
  aiScientificScopeFa: string;
  aiScientificScopeEn: string;
  aiSiteOwnerContextFa: string;
  aiSiteOwnerContextEn: string;
  aiKnowledgeBase: string;
  aiBlockedTopics: string;
  aiQuickPromptsFa: string;
  aiQuickPromptsEn: string;
  aiMaxPromptLength: number;
  aiMaxHistoryTurns: number;
  aiRateLimitPer5Min: number;
  aiShowFloatingLauncher: boolean;
  aiShowInNavbar: boolean;
  aiShowInBlogArticles: boolean;
  aiWidgetPosition: 'auto' | 'left' | 'right';
  aiAccentColor: string;
  aiShowStarterPrompts: boolean;
  aiShowIntentBadge: boolean;
  aiOrbitSpeedMultiplier: number;
  aiSolarStationTitleFa: string;
}

export interface SiteSettingsState {
  settings: SiteSettings;
  hasRemoteOverrides: boolean;
  settingsLoaded: boolean;
  lastSavedAt: string | null;
  // Fields the server had to normalise during the last save (never silently).
  lastAdjustments: Array<{ field: string; note: string }>;

  cmsItemsMap: Record<string, CmsItemRecord>;
  cmsLoaded: boolean;
  cmsBusy: boolean;

  adminModalOpen: boolean;
  // In-memory Bearer token only (never persisted in localStorage/sessionStorage)
  sessionToken: string | null;
  authReady: boolean;
  authChecking: boolean;
  apiUnavailable: boolean;
  needsSetup: boolean;
  envOverrideActive: boolean;
  storageEphemeral: boolean;
  storageBackend: StorageBackend;
  storageIssue: StorageIssue | null;
  isAdmin: boolean;
  authMethod: AdminAuthMethod | null;
  adminIdentity: string | null;
  adminUsername: string | null;
  authBusy: boolean;
  authNotice: string | null;
  lockoutUntilMs: number | null;
  saveBusy: boolean;
  errorMessage: string | null;

  openAdminModal: () => void;
  closeAdminModal: () => void;
  clearError: () => void;
  clearAuthNotice: () => void;
  clearLockoutIfExpired: () => void;

  fetchAuthStatus: () => Promise<void>;
  loadSettings: () => Promise<void>;
  loadCmsItems: (asAdmin?: boolean) => Promise<void>;

  setupManualAdmin: (
    username: string,
    password: string,
    isFa?: boolean
  ) => Promise<boolean>;
  signInManual: (
    username: string,
    password: string,
    isFa?: boolean,
    rememberMe?: boolean
  ) => Promise<boolean>;
  signInWithGoogle: (isFa?: boolean) => Promise<boolean>;
  updateManualCredentials: (
    currentPassword: string,
    newUsername: string,
    newPassword: string,
    isFa?: boolean
  ) => Promise<boolean>;
  signOutAdmin: () => Promise<void>;

  saveSettings: (next: SiteSettings) => Promise<boolean>;
  resetSettingsToDefaults: () => Promise<boolean>;
  applyRemoteSettings: (
    raw: Record<string, unknown> | null,
    updatedAt?: string | null
  ) => void;

  saveCmsItem: (item: CmsItemRecord) => Promise<boolean>;
  deleteCmsItem: (item: CmsItemRecord) => Promise<boolean>;
  restoreCmsItem: (itemId: string) => Promise<boolean>;
  swapCmsItemOrder: (a: CmsItemRecord, b: CmsItemRecord) => Promise<boolean>;
  resetAllCmsItems: () => Promise<boolean>;
  importFullBackup: (backup: {
    settings?: Partial<SiteSettings>;
    cmsItems?: CmsItemRecord[];
  }) => Promise<boolean>;
}

export type SiteSettingsSet = StoreApi<SiteSettingsState>['setState'];
export type SiteSettingsGet = StoreApi<SiteSettingsState>['getState'];
