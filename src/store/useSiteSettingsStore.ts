import { create } from 'zustand';
import {
  BLOG_THEME_IDS,
  DEFAULT_BLOG_THEME,
  type BlogThemeId,
} from '../blog/blogThemes';
import {
  isValidCmsDocId,
  sanitizeCmsItemPayload,
  type CmsItemKind,
  type CmsItemRecord,
} from '../cms/cmsTypes';
import { PROFILE } from '../data/portfolio';
import { isTransientNetworkError } from '../utils/networkErrors';
import { sanitizeSafeHref, sanitizeSafeImageSrc } from '../utils/safeUrl';

const SETTINGS_CACHE_KEY = 'pv-site-settings-cache-v3';
const CMS_CACHE_KEY = 'pv-cms-items-cache-v3';

export type AdminAuthMethod = 'manual' | 'google';

function readCachedSettings(): SiteSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return sanitizeSiteSettings(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    return null;
  }
}

function writeCachedSettings(settings: SiteSettings | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (settings) {
      window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
    } else {
      window.localStorage.removeItem(SETTINGS_CACHE_KEY);
    }
  } catch {
    // Ignore storage quota / iframe restrictions
  }
}

// Admin Bearer tokens MUST stay strictly in JS/Zustand memory (never written
// to localStorage or sessionStorage). Purge any legacy storage entry on boot.
const LEGACY_SESSION_TOKEN_KEY = 'pv-admin-session-token-v1';

function readSessionToken(): string | null {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage?.removeItem(LEGACY_SESSION_TOKEN_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
  return null;
}

function writeSessionToken(_token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(LEGACY_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

function readCachedCmsItems(): Record<string, CmsItemRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CMS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CmsItemRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedCmsItems(map: Record<string, CmsItemRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CMS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / iframe restrictions
  }
}

/**
 * Compares the draft the admin submitted with what will actually be stored and
 * explains every difference, so a clamped/renamed value is never silent.
 */
export function describeSettingsChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Array<{ field: string; note: string }> {
  const notes: Array<{ field: string; note: string }> = [];
  for (const key of Object.keys(after)) {
    if (!(key in before)) continue;
    const was = before[key];
    const now = after[key];
    if (JSON.stringify(was) === JSON.stringify(now)) continue;
    if (key === 'sectionOrder') {
      notes.push({
        field: key,
        note: 'Missing sections were appended so the order stays complete.',
      });
    } else if (key === 'defaultViewMode') {
      notes.push({
        field: key,
        note: 'Allowed values are "space" (3D) or "classic" (2D).',
      });
    } else if (typeof was === 'string' && typeof now === 'string') {
      const note =
        was.trim() === '' || now.trim() === ''
          ? `Stored as "${now.slice(0, 60)}".`
          : `Stored as "${now.slice(0, 60)}" (was "${was.slice(0, 40)}").`;
      notes.push({ field: key, note });
    } else {
      notes.push({
        field: key,
        note: `Adjusted to fit the allowed range/format: ${JSON.stringify(now).slice(0, 60)}.`,
      });
    }
  }
  return notes.slice(0, 20);
}

export const SITE_SETTINGS_LIMITS = {
  nameEn: { min: 1, max: 120 },
  nameFa: { min: 1, max: 120 },
  shortMark: { min: 1, max: 8 },
  headlineEn: { min: 1, max: 240 },
  headlineFa: { min: 1, max: 240 },
  summaryEn: { min: 1, max: 1600 },
  summaryFa: { min: 1, max: 1600 },
  locationEn: { min: 0, max: 120 },
  locationFa: { min: 0, max: 120 },
  profileImageUrl: { min: 0, max: 200000 },
  announcementEn: { min: 0, max: 240 },
  announcementFa: { min: 0, max: 240 },
  footerCopyrightEn: { min: 0, max: 200 },
  footerCopyrightFa: { min: 0, max: 200 },
  email: { min: 0, max: 160 },
  phone: { min: 0, max: 40 },
  phoneDisplay: { min: 0, max: 40 },
  telegram: { min: 0, max: 240 },
  telegramDisplay: { min: 0, max: 80 },
  instagram: { min: 0, max: 240 },
  instagramDisplay: { min: 0, max: 80 },
  linkedin: { min: 0, max: 240 },
  github: { min: 0, max: 240 },
  githubDisplay: { min: 0, max: 120 },
  website: { min: 0, max: 240 },
  cvUrl: { min: 0, max: 2000 },
  pcbBackgroundIntensity: { min: 0.1, max: 1.5 },
  starfieldOpacity: { min: 0.1, max: 1.5 },
  autoOrbitSpeed: { min: 0.0, max: 2.0 },
  glowIntensity: { min: 0.0, max: 1.5 },
  shippingPostToman: { min: 0, max: 5_000_000 },
  shippingExpressToman: { min: 0, max: 5_000_000 },
  shippingPostUsd: { min: 0, max: 500 },
  shippingExpressUsd: { min: 0, max: 500 },
  freeShippingThresholdToman: { min: 0, max: 500_000_000 },
  freeShippingThresholdUsd: { min: 0, max: 100_000 },
  hiddenProjectIdsMax: 20,
  shopCardNumber: { min: 0, max: 32 },
  shopCardHolder: { min: 0, max: 100 },
  shopBankName: { min: 0, max: 80 },
  shopIban: { min: 0, max: 40 },
  shopPaymentLink: { min: 0, max: 400 },
  shopSupportWhatsapp: { min: 0, max: 40 },
  shopPaymentInstructionsEn: { min: 0, max: 800 },
  shopPaymentInstructionsFa: { min: 0, max: 800 },
  metaTitleEn: { min: 0, max: 120 },
  metaTitleFa: { min: 0, max: 120 },
  metaDescriptionEn: { min: 0, max: 320 },
  metaDescriptionFa: { min: 0, max: 320 },
  cvFilename: { min: 0, max: 120 },
  // Hero & Brand extended limits
  heroTaglineEn: { min: 0, max: 160 },
  heroTaglineFa: { min: 0, max: 160 },
  heroPrimaryCtaEn: { min: 0, max: 60 },
  heroPrimaryCtaFa: { min: 0, max: 60 },
  heroSecondaryCtaEn: { min: 0, max: 60 },
  heroSecondaryCtaFa: { min: 0, max: 60 },
  availabilityLabelEn: { min: 0, max: 80 },
  availabilityLabelFa: { min: 0, max: 80 },
  announcementLinkUrl: { min: 0, max: 400 },
  portraitCaptionLeftEn: { min: 0, max: 80 },
  portraitCaptionLeftFa: { min: 0, max: 80 },
  portraitCaptionRight: { min: 0, max: 40 },
  // Extra socials & Contact / Guestbook copy limits
  whatsappUrl: { min: 0, max: 240 },
  youtubeUrl: { min: 0, max: 240 },
  xUrl: { min: 0, max: 240 },
  contactFormTitleEn: { min: 0, max: 120 },
  contactFormTitleFa: { min: 0, max: 120 },
  contactSuccessMsgEn: { min: 0, max: 320 },
  contactSuccessMsgFa: { min: 0, max: 320 },
  guestbookTitleEn: { min: 0, max: 120 },
  guestbookTitleFa: { min: 0, max: 120 },
  guestbookIntroEn: { min: 0, max: 320 },
  guestbookIntroFa: { min: 0, max: 320 },
  // Appearance & 3D engine numeric limits
  fontScale: { min: 0.9, max: 1.15 },
  glassBlurStrength: { min: 0.0, max: 1.6 },
  liquidWaveIntensity: { min: 0.4, max: 1.6 },
  planetOrbitSpeed: { min: 0.0, max: 2.5 },
  sceneExposure: { min: 0.6, max: 1.8 },
  fogDensityScale: { min: 0.0, max: 2.0 },
  starDensityScale: { min: 0.25, max: 1.5 },
  cameraFov: { min: 38, max: 72 },
  // Storefront copy overrides
  shopTitleEn: { min: 0, max: 120 },
  shopTitleFa: { min: 0, max: 120 },
  shopSubtitleEn: { min: 0, max: 320 },
  shopSubtitleFa: { min: 0, max: 320 },
  // SEO & Maintenance limits
  metaKeywordsEn: { min: 0, max: 320 },
  metaKeywordsFa: { min: 0, max: 320 },
  ogImageUrl: { min: 0, max: 500 },
  maintenanceTitleEn: { min: 0, max: 120 },
  maintenanceTitleFa: { min: 0, max: 120 },
  maintenanceMessageEn: { min: 0, max: 400 },
  maintenanceMessageFa: { min: 0, max: 400 },
  // AI Assistant limits
  aiAssistantNameFa: { min: 1, max: 80 },
  aiAssistantNameEn: { min: 1, max: 80 },
  aiWelcomeMessageFa: { min: 0, max: 600 },
  aiWelcomeMessageEn: { min: 0, max: 600 },
  aiPlaceholderFa: { min: 0, max: 120 },
  aiPlaceholderEn: { min: 0, max: 120 },
  aiSystemInstructionsFa: { min: 0, max: 2400 },
  aiSystemInstructionsEn: { min: 0, max: 2400 },
  aiScientificScopeFa: { min: 0, max: 1600 },
  aiScientificScopeEn: { min: 0, max: 1600 },
  aiSiteOwnerContextFa: { min: 0, max: 1600 },
  aiSiteOwnerContextEn: { min: 0, max: 1600 },
  aiKnowledgeBase: { min: 0, max: 4000 },
  aiBlockedTopics: { min: 0, max: 1200 },
  aiQuickPromptsFa: { min: 0, max: 800 },
  aiQuickPromptsEn: { min: 0, max: 800 },
  aiMaxPromptLength: { min: 200, max: 3000 },
  aiMaxHistoryTurns: { min: 0, max: 10 },
  aiRateLimitPer5Min: { min: 3, max: 60 },
  aiOrbitSpeedMultiplier: { min: 0.0, max: 2.5 },
  aiSolarStationTitleFa: { min: 0, max: 40 },
} as const;

export interface ProjectCategorySetting {
  name: string;
  labelEn: string;
  labelFa: string;
}

/** The three built-in categories, with the labels the site shipped with. */
export const DEFAULT_PROJECT_CATEGORIES: ProjectCategorySetting[] = [
  {
    name: 'Hardware & Automotive',
    labelEn: 'Hardware & Automotive',
    labelFa: 'سخت‌افزار و خودرو',
  },
  {
    name: 'Embedded & Robotics',
    labelEn: 'Embedded & Robotics',
    labelFa: 'نهفته و رباتیک',
  },
  {
    name: 'Software & AI',
    labelEn: 'Software & AI',
    labelFa: 'نرم‌افزار و هوش مصنوعی',
  },
];

export const PROJECT_CATEGORY_MAX = 12;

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
  aiModel:
    | 'smart-orchestrator'
    | 'symphony-orchestrator'
    | 'autonomous-agent'
    | 'academic-writer'
    | 'gemini-2.5-flash'
    | 'gemini-2.5-flash-lite'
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

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  nameEn: PROFILE.name,
  nameFa: 'پارسا وکیلی',
  shortMark: PROFILE.shortMark,
  headlineEn: PROFILE.headline,
  headlineFa:
    'توسعه‌دهنده سیستم‌های نهفته و سخت‌افزار | الکترونیک خودرو (CAN / STM32) • طراحی PCB (آلتیوم) • برنامه‌نویسی Bare-Metal C/C++',
  summaryEn: PROFILE.bio,
  summaryFa:
    'دانشجوی کارشناسی مهندسی برق (گرایش الکترونیک) در دانشگاه علم و صنعت ایران و مهندس سابق تحقیق و توسعه سیستم‌های مالتی‌مدیای خودرو در شرکت کروز هستم. در طراحی و راه‌اندازی کامل سیستم‌های سخت‌افزاری و نهفته—از شماتیک، بردهای PCB دولایه و چندلایه با استاندارد DFM و مدارهای حفاظتی صنعتی تا فریم‌ور Bare-Metal روی ARM/STM32، عیب‌یابی شبکه CAN و ابزارهای نرم‌افزاری آفلاین—فعالیت می‌کنم.',
  locationEn: PROFILE.location,
  locationFa: 'تهران، ایران',
  profileImageUrl: PROFILE.profileImage.src,
  announcementEn: 'Available for Embedded Systems & Automotive Hardware R&D',
  announcementFa: 'آماده همکاری در پروژه‌های سیستم‌های نهفته و الکترونیک خودرو',
  showAnnouncement: false,
  announcementTone: 'emerald',
  announcementLinkUrl: '',
  heroTaglineEn: 'Precision in design, reliability in hardware',
  heroTaglineFa: 'دقت در طراحی، پایداری در اجرا',
  heroPrimaryCtaEn: '',
  heroPrimaryCtaFa: '',
  heroSecondaryCtaEn: '',
  heroSecondaryCtaFa: '',
  availabilityStatus: 'hidden',
  availabilityLabelEn: 'Available for R&D & Embedded Projects',
  availabilityLabelFa: 'آماده پذیرش پروژه و همکاری فنی',
  showHeroPortrait: true,
  showHeroSignature: true,
  showHeroKpis: true,
  showHeroSocials: true,
  showHeroCtaButtons: true,
  showHeroLocationPill: true,
  portraitCaptionLeftEn: '',
  portraitCaptionLeftFa: '',
  portraitCaptionRight: '',
  footerCopyrightEn: '© 2026 Parsa Vakili',
  footerCopyrightFa: '© ۲۰۲۶ پارسا وکیلی',
  stickyNavbar: true,
  showNavBrand: true,
  showNavLangToggle: true,
  showNavThemeToggle: true,
  showNavViewSwitch: true,
  showNavCvButton: true,
  showFooterSocials: true,
  showFooterContact: true,
  showFooterBackToTop: true,
  showLoadingScreen: true,
  email: PROFILE.email,
  phone: PROFILE.phone,
  phoneDisplay: PROFILE.phoneDisplay,
  telegram: PROFILE.telegram,
  telegramDisplay: PROFILE.telegramDisplay,
  instagram: PROFILE.instagram,
  instagramDisplay: PROFILE.instagramDisplay,
  linkedin: PROFILE.linkedin,
  github: PROFILE.github,
  githubDisplay: PROFILE.githubDisplay,
  website: PROFILE.website,
  cvUrl: PROFILE.cvUrl,
  whatsappUrl: '',
  youtubeUrl: '',
  xUrl: '',
  showEmail: true,
  showPhone: true,
  showTelegram: true,
  showInstagram: true,
  showLinkedin: true,
  showGithub: true,
  showWebsite: true,
  showCvDownload: true,
  enableContactForm: true,
  contactShowBudgetTimeline: true,
  contactDefaultInquiryType: 'project',
  contactFormTitleEn: '',
  contactFormTitleFa: '',
  contactSuccessMsgEn: '',
  contactSuccessMsgFa: '',
  guestbookAllowPublicLink: true,
  guestbookTitleEn: '',
  guestbookTitleFa: '',
  guestbookIntroEn: '',
  guestbookIntroFa: '',
  defaultLanguage: 'en',
  defaultViewMode: 'space',
  defaultTheme: 'dark',
  accentColor: '#00E5FF',
  secondaryAccentColor: '#10B981',
  surfacePreset: 'cyber-slate',
  blogTheme: DEFAULT_BLOG_THEME,
  fontPresetFa: 'tech-iranian',
  fontPresetEn: 'tech-grotesk',
  fontScale: 1.0,
  borderRadiusStyle: 'balanced',
  glassBlurStrength: 1.0,
  enableLiquidButtonWave: true,
  liquidWaveIntensity: 1.0,
  enableLiquidGlassMode: true,
  enableCardTilt: true,
  showScrollCircuitRail: true,
  showAmbientOrbs: true,
  enable2dBgScene: true,
  enableScrollReveal: true,
  pcbBackgroundIntensity: 1.0,
  starfieldOpacity: 1.0,
  autoOrbitSpeed: 1.0,
  glowIntensity: 0.8,
  planetOrbitSpeed: 1.0,
  sceneExposure: 1.15,
  fogDensityScale: 1.0,
  spaceBgColor: '#03110E',
  starDensityScale: 1.0,
  cameraFov: 54,
  enableWheelSectorNav: true,
  showTargetingReticle: true,
  show3dStepper: true,
  hudDefaultPanelOpen: true,
  preferredQualityTier: 'auto',
  showOnboardingGuide: true,
  showProjects: true,
  showShop: true,
  showExperience: true,
  showWorkshops: true,
  showSkillsEdu: true,
  showCertifications: true,
  showTestimonials: true,
  showGuestbook: true,
  showContact: true,
  showCustomSections: true,
  hiddenProjectIds: [],
  sectionOrder: ['projects', 'experience', 'workshops', 'skillsEdu', 'certifications', 'testimonials', 'customSections', 'contact'],
  projectsGridColumns: 2,
  showProjectCategoryFilter: true,
  showProjectTechStack: true,
  showProjectHighlights: true,
  projectsDefaultCategory: 'All',
  shippingPostToman: 95_000,
  shippingExpressToman: 185_000,
  shippingPostUsd: 4,
  shippingExpressUsd: 9,
  freeShippingThresholdToman: 3_500_000,
  freeShippingThresholdUsd: 60,
  shopDefaultCurrency: 'TOMAN',
  shopAllowCurrencySwitch: true,
  shopShowFeaturedSpotlight: true,
  shopShowGuaranteesStrip: true,
  shopShowSearchAndSort: true,
  shopShowOutOfStock: true,
  shopGridColumns: 3,
  shopTitleEn: '',
  shopTitleFa: '',
  shopSubtitleEn: '',
  shopSubtitleFa: '',
  shopEnableExpressShipping: true,
  shopEnableReviews: true,
  shopAutoApproveReviews: true,
  shopPaymentInstructionsEn: '',
  shopPaymentInstructionsFa: '',
  metaTitleEn: 'Parsa Vakili — Embedded Systems & Automotive Hardware Engineer',
  metaTitleFa: 'پارسا وکیلی — مهندس سیستم‌های نهفته و الکترونیک خودرو',
  metaDescriptionEn:
    'Portfolio of Parsa Vakili, Electrical Engineering student at IUST specializing in Embedded Systems, Automotive Electronics (CAN/STM32), Altium PCB Design, and Bare-Metal C/C++.',
  metaDescriptionFa:
    'نمونه‌کارهای پارسا وکیلی، دانشجوی مهندسی برق دانشگاه علم و صنعت ایران، متخصص سیستم‌های نهفته، الکترونیک خودرو (CAN/STM32) و طراحی PCB با آلتیوم.',
  metaKeywordsEn: 'Embedded Systems, STM32, Automotive CAN, Altium PCB, Firmware, Hardware Engineer',
  metaKeywordsFa: 'سیستم‌های نهفته, STM32, الکترونیک خودرو, طراحی PCB, آلتیوم, پارسا وکیلی',
  ogImageUrl: '',
  robotsNoIndex: false,
  maintenanceMode: false,
  maintenanceTitleEn: 'Scheduled Maintenance',
  maintenanceTitleFa: 'در حال به‌روزرسانی سایت',
  maintenanceMessageEn: 'We are upgrading hardware showcase data and will be back online shortly.',
  maintenanceMessageFa: 'در حال اعمال تغییرات فنی و به‌روزرسانی بخش‌های سایت هستیم. به‌زودی برمی‌گردیم.',
  cvFilename: PROFILE.cvFilename,
  projectCategories: DEFAULT_PROJECT_CATEGORIES,
  shopCardNumber: '',
  shopCardHolder: 'پارسا وکیلی',
  shopBankName: '',
  shopIban: '',
  shopPaymentLink: '',
  shopSupportWhatsapp: '',
  aiEnabled: true,
  aiShowInSolarSystem: true,
  aiPromptOptimizerEnabled: true,
  aiIncludeLiveBlogContext: true,
  aiIncludeLiveProjectsContext: true,
  aiIncludeLiveShopContext: true,
  aiAllowScientificQuestions: true,
  aiModel: 'gemini-2.5-flash',
  aiThinkingLevel: 'minimal',
  aiAssistantNameFa: 'دستیار هوشمند پارسا',
  aiAssistantNameEn: "Parsa's AI Assistant",
  aiWelcomeMessageFa:
    'سلام! من دستیار هوشمند این وب‌سایت هستم. می‌تونی از من درباره مفاهیم علمی و مهندسی، مقالات وبلاگ، یا پروژه‌ها و تجربیات پارسا وکیلی بپرسی.',
  aiWelcomeMessageEn:
    "Hi! I'm Parsa's AI Assistant. Ask me about science & engineering concepts, blog articles, or Parsa Vakili's hardware and embedded systems work.",
  aiPlaceholderFa: 'سوالت رو درباره علم، مقالات یا پارسا بنویس...',
  aiPlaceholderEn: 'Ask about science, blog articles, or Parsa...',
  aiPersonaTone: 'scientific-mentor',
  aiReplyLanguage: 'auto',
  aiResponseDetail: 'balanced',
  aiSystemInstructionsFa:
    'پاسخ‌ها باید دقیق، محترمانه، ساختاریافته و علمی باشند. اگر سوال درباره سایت، پارسا وکیلی یا مقالات وبلاگ است، فقط بر اساس داده‌های واقعی همین سایت و بخش اطلاعات پایه پاسخ بده و هرگز مشخصات فنی، لینک یا قیمت خیالی نساز. اگر اطلاعاتی در متن موجود نیست، صادقانه بگو.',
  aiSystemInstructionsEn:
    'Be accurate, structured, helpful, and intellectually honest. When answering about the website, Parsa Vakili, or blog posts, stay grounded in the provided site context and never invent specs, links, prices, or biographical facts.',
  aiScientificScopeFa:
    'در سوالات علمی و مهندسی (برق، الکترونیک، سیستم‌های نهفته، فیزیک، ریاضی، برنامه‌نویسی و هوش مصنوعی) ابتدا شهود اصلی را به زبان ساده توضیح بده، سپس نکات تخصصی، فرمول یا مثال عملی مهندسی ارائه کن.',
  aiScientificScopeEn:
    'For scientific and engineering questions (electrical engineering, embedded systems, physics, math, CS, and AI), start with clear physical/conceptual intuition, then provide technical rigor and practical examples.',
  aiSiteOwnerContextFa:
    'پارسا وکیلی دانشجوی مهندسی برق (گرایش الکترونیک) در دانشگاه علم و صنعت ایران (IUST) و مهندس سابق تحقیق و توسعه سیستم‌های مالتی‌مدیای خودرو در شرکت کروز است. تخصص اصلی او طراحی مدار و برد PCB چندلایه با آلتیوم، سیستم‌های نهفته ARM/STM32، شبکه CAN خودرو، مدیریت باتری BMS، رباتیک و توسعه نرم‌افزارهای مهندسی است.',
  aiSiteOwnerContextEn:
    'Parsa Vakili is an Electrical Engineering (Electronics) student at Iran University of Science & Technology (IUST) and former Automotive Multimedia R&D Engineer at CROUSE, specializing in Altium multilayer PCB design, ARM/STM32 firmware, automotive CAN bus, BMS, robotics, and engineering tools.',
  aiKnowledgeBase: '',
  aiBlockedTopics: '',
  aiQuickPromptsFa:
    'پارسا وکیلی چه پروژه‌هایی انجام داده؟\nشبکه CAN در خودرو چطور کار می‌کنه و چرا مقاوم در برابر نویز است؟\nمقالات اخیر وبلاگ درباره چیه؟\nتفاوت BMS فعال و غیرفعال در باتری‌های لیتیومی چیه؟',
  aiQuickPromptsEn:
    'What hardware & embedded projects has Parsa built?\nHow does automotive CAN bus achieve high noise immunity?\nSummarize the recent articles on the blog.\nExplain active vs. passive lithium battery balancing (BMS).',
  aiMaxPromptLength: 1500,
  aiMaxHistoryTurns: 6,
  aiRateLimitPer5Min: 24,
  aiShowFloatingLauncher: true,
  aiShowInNavbar: true,
  aiShowInBlogArticles: true,
  aiWidgetPosition: 'auto',
  aiAccentColor: '#06B6D4',
  aiShowStarterPrompts: true,
  aiShowIntentBadge: true,
  aiOrbitSpeedMultiplier: 1.0,
  aiSolarStationTitleFa: 'AI · هوش مصنوعی',
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;


const SOCIAL_LINK_HOSTS: Record<string, string> = {
  telegram: 't.me',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com',
  github: 'github.com',
  x: 'x.com',
  youtube: 'youtube.com',
};

/**
 * Admins usually paste a handle ("@parsa", "parsa", "in/parsa") into the social
 * fields, not a full URL. Promote those to a profile URL so the value is
 * actually usable, and keep anything else verbatim so nothing typed is lost.
 */
function normalizeSocialLink(value: string, kind: string, max: number): string {
  const trimmed = value.trim().slice(0, max);
  if (!trimmed) return '';
  const lowerClean = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, '').toLowerCase();
  if (
    lowerClean.startsWith('javascript:') ||
    lowerClean.startsWith('vbscript:') ||
    lowerClean.startsWith('data:')
  ) {
    return '';
  }
  const host = SOCIAL_LINK_HOSTS[kind];
  if (host) {
    if (/^@[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed.slice(1)}`;
    if (/^[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed}`;
    if (/^(in|company)\/[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed}`;
  }
  return trimmed;
}

function clampString(
  val: unknown,
  fallback: string,
  minLen: number,
  maxLen: number
): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  const trimmed = str.slice(0, maxLen);
  if (trimmed.length < minLen) {
    return fallback.slice(0, maxLen);
  }
  return trimmed;
}

function clampBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function clampNumber(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const raw =
    typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.min(max, Math.max(min, raw)) * 100) / 100;
}

function clampHexColor(val: unknown, fallback: string): string {
  const raw = typeof val === 'string' ? val.trim() : fallback;
  return VALID_HEX_COLOR_REGEX.test(raw) ? raw.toUpperCase() : fallback;
}

function clampEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

export function sanitizeSiteSettings(
  raw: Partial<SiteSettings> | Record<string, unknown>
): SiteSettings {
  const d = DEFAULT_SITE_SETTINGS;

  const hiddenRaw = Array.isArray(raw.hiddenProjectIds)
    ? raw.hiddenProjectIds
    : d.hiddenProjectIds;
  const hiddenProjectIds = Array.from(
    new Set(
      hiddenRaw
        .filter((item): item is string => typeof item === 'string')
        .map((s) => s.trim())
        .filter((s) => VALID_ID_REGEX.test(s))
    )
  ).slice(0, SITE_SETTINGS_LIMITS.hiddenProjectIdsMax);

  const accentColor = clampHexColor(raw.accentColor, d.accentColor);
  const secondaryAccentColor = clampHexColor(
    raw.secondaryAccentColor,
    d.secondaryAccentColor
  );
  const spaceBgColor = clampHexColor(raw.spaceBgColor, d.spaceBgColor);

  const projectCategories = clampProjectCategories(
    raw.projectCategories,
    d.projectCategories
  );
  const rawDefaultCat =
    typeof raw.projectsDefaultCategory === 'string'
      ? raw.projectsDefaultCategory.trim()
      : d.projectsDefaultCategory;
  const projectsDefaultCategory =
    rawDefaultCat === 'All' ||
    projectCategories.some((c) => c.name === rawDefaultCat)
      ? rawDefaultCat
      : 'All';

  return {
    nameEn: clampString(
      raw.nameEn,
      d.nameEn,
      SITE_SETTINGS_LIMITS.nameEn.min,
      SITE_SETTINGS_LIMITS.nameEn.max
    ),
    nameFa: clampString(
      raw.nameFa,
      d.nameFa,
      SITE_SETTINGS_LIMITS.nameFa.min,
      SITE_SETTINGS_LIMITS.nameFa.max
    ),
    shortMark: clampString(
      raw.shortMark,
      d.shortMark,
      SITE_SETTINGS_LIMITS.shortMark.min,
      SITE_SETTINGS_LIMITS.shortMark.max
    ),
    headlineEn: clampString(
      raw.headlineEn,
      d.headlineEn,
      SITE_SETTINGS_LIMITS.headlineEn.min,
      SITE_SETTINGS_LIMITS.headlineEn.max
    ),
    headlineFa: clampString(
      raw.headlineFa,
      d.headlineFa,
      SITE_SETTINGS_LIMITS.headlineFa.min,
      SITE_SETTINGS_LIMITS.headlineFa.max
    ),
    summaryEn: clampString(
      raw.summaryEn,
      d.summaryEn,
      SITE_SETTINGS_LIMITS.summaryEn.min,
      SITE_SETTINGS_LIMITS.summaryEn.max
    ),
    summaryFa: clampString(
      raw.summaryFa,
      d.summaryFa,
      SITE_SETTINGS_LIMITS.summaryFa.min,
      SITE_SETTINGS_LIMITS.summaryFa.max
    ),
    locationEn: clampString(
      raw.locationEn,
      d.locationEn,
      SITE_SETTINGS_LIMITS.locationEn.min,
      SITE_SETTINGS_LIMITS.locationEn.max
    ),
    locationFa: clampString(
      raw.locationFa,
      d.locationFa,
      SITE_SETTINGS_LIMITS.locationFa.min,
      SITE_SETTINGS_LIMITS.locationFa.max
    ),
    profileImageUrl: sanitizeSafeImageSrc(
      clampString(
        raw.profileImageUrl,
        d.profileImageUrl,
        SITE_SETTINGS_LIMITS.profileImageUrl.min,
        SITE_SETTINGS_LIMITS.profileImageUrl.max
      )
    ) || d.profileImageUrl,
    announcementEn: clampString(
      raw.announcementEn,
      d.announcementEn,
      SITE_SETTINGS_LIMITS.announcementEn.min,
      SITE_SETTINGS_LIMITS.announcementEn.max
    ),
    announcementFa: clampString(
      raw.announcementFa,
      d.announcementFa,
      SITE_SETTINGS_LIMITS.announcementFa.min,
      SITE_SETTINGS_LIMITS.announcementFa.max
    ),
    showAnnouncement: clampBool(raw.showAnnouncement, d.showAnnouncement),
    announcementTone: clampEnum(
      raw.announcementTone,
      ['emerald', 'cyan', 'amber', 'rose'] as const,
      d.announcementTone
    ),
    announcementLinkUrl: sanitizeSafeHref(
      clampString(
        raw.announcementLinkUrl,
        d.announcementLinkUrl,
        SITE_SETTINGS_LIMITS.announcementLinkUrl.min,
        SITE_SETTINGS_LIMITS.announcementLinkUrl.max
      )
    ),
    heroTaglineEn: clampString(
      raw.heroTaglineEn,
      d.heroTaglineEn,
      SITE_SETTINGS_LIMITS.heroTaglineEn.min,
      SITE_SETTINGS_LIMITS.heroTaglineEn.max
    ),
    heroTaglineFa: clampString(
      raw.heroTaglineFa,
      d.heroTaglineFa,
      SITE_SETTINGS_LIMITS.heroTaglineFa.min,
      SITE_SETTINGS_LIMITS.heroTaglineFa.max
    ),
    heroPrimaryCtaEn: clampString(
      raw.heroPrimaryCtaEn,
      d.heroPrimaryCtaEn,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaEn.min,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaEn.max
    ),
    heroPrimaryCtaFa: clampString(
      raw.heroPrimaryCtaFa,
      d.heroPrimaryCtaFa,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaFa.min,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaFa.max
    ),
    heroSecondaryCtaEn: clampString(
      raw.heroSecondaryCtaEn,
      d.heroSecondaryCtaEn,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaEn.min,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaEn.max
    ),
    heroSecondaryCtaFa: clampString(
      raw.heroSecondaryCtaFa,
      d.heroSecondaryCtaFa,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaFa.min,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaFa.max
    ),
    availabilityStatus: clampEnum(
      raw.availabilityStatus,
      ['available', 'busy', 'hidden'] as const,
      d.availabilityStatus
    ),
    availabilityLabelEn: clampString(
      raw.availabilityLabelEn,
      d.availabilityLabelEn,
      SITE_SETTINGS_LIMITS.availabilityLabelEn.min,
      SITE_SETTINGS_LIMITS.availabilityLabelEn.max
    ),
    availabilityLabelFa: clampString(
      raw.availabilityLabelFa,
      d.availabilityLabelFa,
      SITE_SETTINGS_LIMITS.availabilityLabelFa.min,
      SITE_SETTINGS_LIMITS.availabilityLabelFa.max
    ),
    showHeroPortrait: clampBool(raw.showHeroPortrait, d.showHeroPortrait),
    showHeroSignature: clampBool(raw.showHeroSignature, d.showHeroSignature),
    showHeroKpis: clampBool(raw.showHeroKpis, d.showHeroKpis),
    showHeroSocials: clampBool(raw.showHeroSocials, d.showHeroSocials),
    showHeroCtaButtons: clampBool(raw.showHeroCtaButtons, d.showHeroCtaButtons),
    showHeroLocationPill: clampBool(
      raw.showHeroLocationPill,
      d.showHeroLocationPill
    ),
    portraitCaptionLeftEn: clampString(
      raw.portraitCaptionLeftEn,
      d.portraitCaptionLeftEn,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftEn.min,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftEn.max
    ),
    portraitCaptionLeftFa: clampString(
      raw.portraitCaptionLeftFa,
      d.portraitCaptionLeftFa,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftFa.min,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftFa.max
    ),
    portraitCaptionRight: clampString(
      raw.portraitCaptionRight,
      d.portraitCaptionRight,
      SITE_SETTINGS_LIMITS.portraitCaptionRight.min,
      SITE_SETTINGS_LIMITS.portraitCaptionRight.max
    ),
    footerCopyrightEn: clampString(
      raw.footerCopyrightEn,
      d.footerCopyrightEn,
      SITE_SETTINGS_LIMITS.footerCopyrightEn.min,
      SITE_SETTINGS_LIMITS.footerCopyrightEn.max
    ),
    footerCopyrightFa: clampString(
      raw.footerCopyrightFa,
      d.footerCopyrightFa,
      SITE_SETTINGS_LIMITS.footerCopyrightFa.min,
      SITE_SETTINGS_LIMITS.footerCopyrightFa.max
    ),
    stickyNavbar: clampBool(raw.stickyNavbar, d.stickyNavbar),
    showNavBrand: clampBool(raw.showNavBrand, d.showNavBrand),
    showNavLangToggle: clampBool(raw.showNavLangToggle, d.showNavLangToggle),
    showNavThemeToggle: clampBool(raw.showNavThemeToggle, d.showNavThemeToggle),
    showNavViewSwitch: clampBool(raw.showNavViewSwitch, d.showNavViewSwitch),
    showNavCvButton: clampBool(raw.showNavCvButton, d.showNavCvButton),
    showFooterSocials: clampBool(raw.showFooterSocials, d.showFooterSocials),
    showFooterContact: clampBool(raw.showFooterContact, d.showFooterContact),
    showFooterBackToTop: clampBool(
      raw.showFooterBackToTop,
      d.showFooterBackToTop
    ),
    showLoadingScreen: clampBool(raw.showLoadingScreen, d.showLoadingScreen),
    email: clampString(
      raw.email,
      d.email,
      SITE_SETTINGS_LIMITS.email.min,
      SITE_SETTINGS_LIMITS.email.max
    ),
    phone: clampString(
      raw.phone,
      d.phone,
      SITE_SETTINGS_LIMITS.phone.min,
      SITE_SETTINGS_LIMITS.phone.max
    ),
    phoneDisplay: clampString(
      raw.phoneDisplay,
      d.phoneDisplay,
      SITE_SETTINGS_LIMITS.phoneDisplay.min,
      SITE_SETTINGS_LIMITS.phoneDisplay.max
    ),
    telegram: normalizeSocialLink(
      clampString(
        raw.telegram,
        d.telegram,
        SITE_SETTINGS_LIMITS.telegram.min,
        SITE_SETTINGS_LIMITS.telegram.max
      ),
      'telegram',
      SITE_SETTINGS_LIMITS.telegram.max
    ),
    telegramDisplay: clampString(
      raw.telegramDisplay,
      d.telegramDisplay,
      SITE_SETTINGS_LIMITS.telegramDisplay.min,
      SITE_SETTINGS_LIMITS.telegramDisplay.max
    ),
    instagram: normalizeSocialLink(
      clampString(
        raw.instagram,
        d.instagram,
        SITE_SETTINGS_LIMITS.instagram.min,
        SITE_SETTINGS_LIMITS.instagram.max
      ),
      'instagram',
      SITE_SETTINGS_LIMITS.instagram.max
    ),
    instagramDisplay: clampString(
      raw.instagramDisplay,
      d.instagramDisplay,
      SITE_SETTINGS_LIMITS.instagramDisplay.min,
      SITE_SETTINGS_LIMITS.instagramDisplay.max
    ),
    linkedin: normalizeSocialLink(
      clampString(
        raw.linkedin,
        d.linkedin,
        SITE_SETTINGS_LIMITS.linkedin.min,
        SITE_SETTINGS_LIMITS.linkedin.max
      ),
      'linkedin',
      SITE_SETTINGS_LIMITS.linkedin.max
    ),
    github: normalizeSocialLink(
      clampString(
        raw.github,
        d.github,
        SITE_SETTINGS_LIMITS.github.min,
        SITE_SETTINGS_LIMITS.github.max
      ),
      'github',
      SITE_SETTINGS_LIMITS.github.max
    ),
    githubDisplay: clampString(
      raw.githubDisplay,
      d.githubDisplay,
      SITE_SETTINGS_LIMITS.githubDisplay.min,
      SITE_SETTINGS_LIMITS.githubDisplay.max
    ),
    website: sanitizeSafeHref(
      clampString(
        raw.website,
        d.website,
        SITE_SETTINGS_LIMITS.website.min,
        SITE_SETTINGS_LIMITS.website.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    cvUrl: sanitizeSafeHref(
      clampString(
        raw.cvUrl,
        d.cvUrl,
        SITE_SETTINGS_LIMITS.cvUrl.min,
        SITE_SETTINGS_LIMITS.cvUrl.max
      ),
      { allowRelative: true, allowHash: false }
    ),
    whatsappUrl: sanitizeSafeHref(
      clampString(
        raw.whatsappUrl,
        d.whatsappUrl,
        SITE_SETTINGS_LIMITS.whatsappUrl.min,
        SITE_SETTINGS_LIMITS.whatsappUrl.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    youtubeUrl: normalizeSocialLink(
      clampString(
        raw.youtubeUrl,
        d.youtubeUrl,
        SITE_SETTINGS_LIMITS.youtubeUrl.min,
        SITE_SETTINGS_LIMITS.youtubeUrl.max
      ),
      'youtube',
      SITE_SETTINGS_LIMITS.youtubeUrl.max
    ),
    xUrl: normalizeSocialLink(
      clampString(
        raw.xUrl,
        d.xUrl,
        SITE_SETTINGS_LIMITS.xUrl.min,
        SITE_SETTINGS_LIMITS.xUrl.max
      ),
      'x',
      SITE_SETTINGS_LIMITS.xUrl.max
    ),
    showEmail: clampBool(raw.showEmail, d.showEmail),
    showPhone: clampBool(raw.showPhone, d.showPhone),
    showTelegram: clampBool(raw.showTelegram, d.showTelegram),
    showInstagram: clampBool(raw.showInstagram, d.showInstagram),
    showLinkedin: clampBool(raw.showLinkedin, d.showLinkedin),
    showGithub: clampBool(raw.showGithub, d.showGithub),
    showWebsite: clampBool(raw.showWebsite, d.showWebsite),
    showCvDownload: clampBool(raw.showCvDownload, d.showCvDownload),
    enableContactForm: clampBool(raw.enableContactForm, d.enableContactForm),
    contactShowBudgetTimeline: clampBool(
      raw.contactShowBudgetTimeline,
      d.contactShowBudgetTimeline
    ),
    contactDefaultInquiryType: clampEnum(
      raw.contactDefaultInquiryType,
      ['project', 'collaboration', 'consultation', 'support', 'general'] as const,
      d.contactDefaultInquiryType
    ),
    contactFormTitleEn: clampString(
      raw.contactFormTitleEn,
      d.contactFormTitleEn,
      SITE_SETTINGS_LIMITS.contactFormTitleEn.min,
      SITE_SETTINGS_LIMITS.contactFormTitleEn.max
    ),
    contactFormTitleFa: clampString(
      raw.contactFormTitleFa,
      d.contactFormTitleFa,
      SITE_SETTINGS_LIMITS.contactFormTitleFa.min,
      SITE_SETTINGS_LIMITS.contactFormTitleFa.max
    ),
    contactSuccessMsgEn: clampString(
      raw.contactSuccessMsgEn,
      d.contactSuccessMsgEn,
      SITE_SETTINGS_LIMITS.contactSuccessMsgEn.min,
      SITE_SETTINGS_LIMITS.contactSuccessMsgEn.max
    ),
    contactSuccessMsgFa: clampString(
      raw.contactSuccessMsgFa,
      d.contactSuccessMsgFa,
      SITE_SETTINGS_LIMITS.contactSuccessMsgFa.min,
      SITE_SETTINGS_LIMITS.contactSuccessMsgFa.max
    ),
    guestbookAllowPublicLink: clampBool(
      raw.guestbookAllowPublicLink,
      d.guestbookAllowPublicLink
    ),
    guestbookTitleEn: clampString(
      raw.guestbookTitleEn,
      d.guestbookTitleEn,
      SITE_SETTINGS_LIMITS.guestbookTitleEn.min,
      SITE_SETTINGS_LIMITS.guestbookTitleEn.max
    ),
    guestbookTitleFa: clampString(
      raw.guestbookTitleFa,
      d.guestbookTitleFa,
      SITE_SETTINGS_LIMITS.guestbookTitleFa.min,
      SITE_SETTINGS_LIMITS.guestbookTitleFa.max
    ),
    guestbookIntroEn: clampString(
      raw.guestbookIntroEn,
      d.guestbookIntroEn,
      SITE_SETTINGS_LIMITS.guestbookIntroEn.min,
      SITE_SETTINGS_LIMITS.guestbookIntroEn.max
    ),
    guestbookIntroFa: clampString(
      raw.guestbookIntroFa,
      d.guestbookIntroFa,
      SITE_SETTINGS_LIMITS.guestbookIntroFa.min,
      SITE_SETTINGS_LIMITS.guestbookIntroFa.max
    ),
    defaultLanguage:
      raw.defaultLanguage === 'en' || raw.defaultLanguage === 'fa'
        ? raw.defaultLanguage
        : d.defaultLanguage,
    defaultViewMode:
      raw.defaultViewMode === 'space' || raw.defaultViewMode === '3D'
        ? 'space'
        : raw.defaultViewMode === 'classic' || raw.defaultViewMode === '2D'
          ? 'classic'
          : d.defaultViewMode,
    defaultTheme:
      raw.defaultTheme === 'dark' || raw.defaultTheme === 'light'
        ? raw.defaultTheme
        : d.defaultTheme,
    accentColor,
    secondaryAccentColor,
    surfacePreset: clampEnum(
      raw.surfacePreset,
      [
        'cyber-slate',
        'midnight-obsidian',
        'deep-emerald',
        'carbon-neutral',
      ] as const,
      d.surfacePreset
    ),
    blogTheme: clampEnum(raw.blogTheme, BLOG_THEME_IDS, d.blogTheme),
    fontPresetFa: clampEnum(
      raw.fontPresetFa,
      ['tech-iranian', 'modern-clean', 'editorial-classic'] as const,
      d.fontPresetFa
    ),
    fontPresetEn: clampEnum(
      raw.fontPresetEn,
      ['tech-grotesk', 'clean-sans', 'mono-lab'] as const,
      d.fontPresetEn
    ),
    fontScale: clampNumber(
      raw.fontScale,
      d.fontScale,
      SITE_SETTINGS_LIMITS.fontScale.min,
      SITE_SETTINGS_LIMITS.fontScale.max
    ),
    borderRadiusStyle: clampEnum(
      raw.borderRadiusStyle,
      ['sharp', 'balanced', 'pill'] as const,
      d.borderRadiusStyle
    ),
    glassBlurStrength: clampNumber(
      raw.glassBlurStrength,
      d.glassBlurStrength,
      SITE_SETTINGS_LIMITS.glassBlurStrength.min,
      SITE_SETTINGS_LIMITS.glassBlurStrength.max
    ),
    enableLiquidButtonWave: clampBool(
      raw.enableLiquidButtonWave,
      d.enableLiquidButtonWave
    ),
    liquidWaveIntensity: clampNumber(
      raw.liquidWaveIntensity,
      d.liquidWaveIntensity,
      SITE_SETTINGS_LIMITS.liquidWaveIntensity.min,
      SITE_SETTINGS_LIMITS.liquidWaveIntensity.max
    ),
    enableLiquidGlassMode: clampBool(
      raw.enableLiquidGlassMode,
      d.enableLiquidGlassMode
    ),
    enableCardTilt: clampBool(raw.enableCardTilt, d.enableCardTilt),
    showScrollCircuitRail: clampBool(
      raw.showScrollCircuitRail,
      d.showScrollCircuitRail
    ),
    showAmbientOrbs: clampBool(raw.showAmbientOrbs, d.showAmbientOrbs),
    enable2dBgScene: clampBool(raw.enable2dBgScene, d.enable2dBgScene),
    enableScrollReveal: clampBool(raw.enableScrollReveal, d.enableScrollReveal),
    pcbBackgroundIntensity: clampNumber(
      raw.pcbBackgroundIntensity,
      d.pcbBackgroundIntensity,
      SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.min,
      SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.max
    ),
    starfieldOpacity: clampNumber(
      raw.starfieldOpacity,
      d.starfieldOpacity,
      SITE_SETTINGS_LIMITS.starfieldOpacity.min,
      SITE_SETTINGS_LIMITS.starfieldOpacity.max
    ),
    autoOrbitSpeed: clampNumber(
      raw.autoOrbitSpeed,
      d.autoOrbitSpeed,
      SITE_SETTINGS_LIMITS.autoOrbitSpeed.min,
      SITE_SETTINGS_LIMITS.autoOrbitSpeed.max
    ),
    glowIntensity: clampNumber(
      raw.glowIntensity,
      d.glowIntensity,
      SITE_SETTINGS_LIMITS.glowIntensity.min,
      SITE_SETTINGS_LIMITS.glowIntensity.max
    ),
    planetOrbitSpeed: clampNumber(
      raw.planetOrbitSpeed,
      d.planetOrbitSpeed,
      SITE_SETTINGS_LIMITS.planetOrbitSpeed.min,
      SITE_SETTINGS_LIMITS.planetOrbitSpeed.max
    ),
    sceneExposure: clampNumber(
      raw.sceneExposure,
      d.sceneExposure,
      SITE_SETTINGS_LIMITS.sceneExposure.min,
      SITE_SETTINGS_LIMITS.sceneExposure.max
    ),
    fogDensityScale: clampNumber(
      raw.fogDensityScale,
      d.fogDensityScale,
      SITE_SETTINGS_LIMITS.fogDensityScale.min,
      SITE_SETTINGS_LIMITS.fogDensityScale.max
    ),
    spaceBgColor,
    starDensityScale: clampNumber(
      raw.starDensityScale,
      d.starDensityScale,
      SITE_SETTINGS_LIMITS.starDensityScale.min,
      SITE_SETTINGS_LIMITS.starDensityScale.max
    ),
    cameraFov: clampNumber(
      raw.cameraFov,
      d.cameraFov,
      SITE_SETTINGS_LIMITS.cameraFov.min,
      SITE_SETTINGS_LIMITS.cameraFov.max
    ),
    enableWheelSectorNav: clampBool(
      raw.enableWheelSectorNav,
      d.enableWheelSectorNav
    ),
    showTargetingReticle: clampBool(
      raw.showTargetingReticle,
      d.showTargetingReticle
    ),
    show3dStepper: clampBool(raw.show3dStepper, d.show3dStepper),
    hudDefaultPanelOpen: clampBool(
      raw.hudDefaultPanelOpen,
      d.hudDefaultPanelOpen
    ),
    preferredQualityTier: clampEnum(
      raw.preferredQualityTier,
      ['auto', 'high', 'medium', 'low'] as const,
      d.preferredQualityTier
    ),
    showOnboardingGuide: clampBool(
      raw.showOnboardingGuide,
      d.showOnboardingGuide
    ),
    showProjects: clampBool(raw.showProjects, d.showProjects),
    showShop: clampBool(raw.showShop, d.showShop),
    showExperience: clampBool(raw.showExperience, d.showExperience),
    showWorkshops: clampBool(raw.showWorkshops, d.showWorkshops),
    showSkillsEdu: clampBool(raw.showSkillsEdu, d.showSkillsEdu),
    showCertifications: clampBool(raw.showCertifications, d.showCertifications),
    showTestimonials: clampBool(raw.showTestimonials, d.showTestimonials),
    showGuestbook: clampBool(raw.showGuestbook, d.showGuestbook),
    showContact: clampBool(raw.showContact, d.showContact),
    showCustomSections: clampBool(raw.showCustomSections, d.showCustomSections),
    hiddenProjectIds,
    projectsGridColumns: raw.projectsGridColumns === 3 ? 3 : 2,
    showProjectCategoryFilter: clampBool(
      raw.showProjectCategoryFilter,
      d.showProjectCategoryFilter
    ),
    showProjectTechStack: clampBool(
      raw.showProjectTechStack,
      d.showProjectTechStack
    ),
    showProjectHighlights: clampBool(
      raw.showProjectHighlights,
      d.showProjectHighlights
    ),
    projectsDefaultCategory,
    shopCardNumber: clampString(
      raw.shopCardNumber,
      d.shopCardNumber,
      SITE_SETTINGS_LIMITS.shopCardNumber.min,
      SITE_SETTINGS_LIMITS.shopCardNumber.max
    ),
    shopCardHolder: clampString(
      raw.shopCardHolder,
      d.shopCardHolder,
      SITE_SETTINGS_LIMITS.shopCardHolder.min,
      SITE_SETTINGS_LIMITS.shopCardHolder.max
    ),
    shopBankName: clampString(
      raw.shopBankName,
      d.shopBankName,
      SITE_SETTINGS_LIMITS.shopBankName.min,
      SITE_SETTINGS_LIMITS.shopBankName.max
    ),
    shopIban: clampString(
      raw.shopIban,
      d.shopIban,
      SITE_SETTINGS_LIMITS.shopIban.min,
      SITE_SETTINGS_LIMITS.shopIban.max
    ),
    shopPaymentLink: sanitizeSafeHref(
      clampString(
        raw.shopPaymentLink,
        d.shopPaymentLink,
        SITE_SETTINGS_LIMITS.shopPaymentLink.min,
        SITE_SETTINGS_LIMITS.shopPaymentLink.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    shopSupportWhatsapp: clampString(
      raw.shopSupportWhatsapp,
      d.shopSupportWhatsapp,
      SITE_SETTINGS_LIMITS.shopSupportWhatsapp.min,
      SITE_SETTINGS_LIMITS.shopSupportWhatsapp.max
    ),
    sectionOrder: clampSectionOrder(raw.sectionOrder, d.sectionOrder),
    shippingPostToman: clampNumber(
      raw.shippingPostToman,
      d.shippingPostToman,
      SITE_SETTINGS_LIMITS.shippingPostToman.min,
      SITE_SETTINGS_LIMITS.shippingPostToman.max
    ),
    shippingExpressToman: clampNumber(
      raw.shippingExpressToman,
      d.shippingExpressToman,
      SITE_SETTINGS_LIMITS.shippingExpressToman.min,
      SITE_SETTINGS_LIMITS.shippingExpressToman.max
    ),
    shippingPostUsd: clampNumber(
      raw.shippingPostUsd,
      d.shippingPostUsd,
      SITE_SETTINGS_LIMITS.shippingPostUsd.min,
      SITE_SETTINGS_LIMITS.shippingPostUsd.max
    ),
    shippingExpressUsd: clampNumber(
      raw.shippingExpressUsd,
      d.shippingExpressUsd,
      SITE_SETTINGS_LIMITS.shippingExpressUsd.min,
      SITE_SETTINGS_LIMITS.shippingExpressUsd.max
    ),
    freeShippingThresholdToman: clampNumber(
      raw.freeShippingThresholdToman,
      d.freeShippingThresholdToman,
      SITE_SETTINGS_LIMITS.freeShippingThresholdToman.min,
      SITE_SETTINGS_LIMITS.freeShippingThresholdToman.max
    ),
    freeShippingThresholdUsd: clampNumber(
      raw.freeShippingThresholdUsd,
      d.freeShippingThresholdUsd,
      SITE_SETTINGS_LIMITS.freeShippingThresholdUsd.min,
      SITE_SETTINGS_LIMITS.freeShippingThresholdUsd.max
    ),
    shopDefaultCurrency:
      raw.shopDefaultCurrency === 'USD' ? 'USD' : 'TOMAN',
    shopAllowCurrencySwitch: clampBool(
      raw.shopAllowCurrencySwitch,
      d.shopAllowCurrencySwitch
    ),
    shopShowFeaturedSpotlight: clampBool(
      raw.shopShowFeaturedSpotlight,
      d.shopShowFeaturedSpotlight
    ),
    shopShowGuaranteesStrip: clampBool(
      raw.shopShowGuaranteesStrip,
      d.shopShowGuaranteesStrip
    ),
    shopShowSearchAndSort: clampBool(
      raw.shopShowSearchAndSort,
      d.shopShowSearchAndSort
    ),
    shopShowOutOfStock: clampBool(
      raw.shopShowOutOfStock,
      d.shopShowOutOfStock
    ),
    shopGridColumns: raw.shopGridColumns === 2 ? 2 : 3,
    shopTitleEn: clampString(
      raw.shopTitleEn,
      d.shopTitleEn,
      SITE_SETTINGS_LIMITS.shopTitleEn.min,
      SITE_SETTINGS_LIMITS.shopTitleEn.max
    ),
    shopTitleFa: clampString(
      raw.shopTitleFa,
      d.shopTitleFa,
      SITE_SETTINGS_LIMITS.shopTitleFa.min,
      SITE_SETTINGS_LIMITS.shopTitleFa.max
    ),
    shopSubtitleEn: clampString(
      raw.shopSubtitleEn,
      d.shopSubtitleEn,
      SITE_SETTINGS_LIMITS.shopSubtitleEn.min,
      SITE_SETTINGS_LIMITS.shopSubtitleEn.max
    ),
    shopSubtitleFa: clampString(
      raw.shopSubtitleFa,
      d.shopSubtitleFa,
      SITE_SETTINGS_LIMITS.shopSubtitleFa.min,
      SITE_SETTINGS_LIMITS.shopSubtitleFa.max
    ),
    shopEnableExpressShipping: clampBool(
      raw.shopEnableExpressShipping,
      d.shopEnableExpressShipping
    ),
    shopEnableReviews: clampBool(
      raw.shopEnableReviews,
      d.shopEnableReviews
    ),
    shopAutoApproveReviews: clampBool(
      raw.shopAutoApproveReviews,
      d.shopAutoApproveReviews
    ),
    shopPaymentInstructionsEn: clampString(
      raw.shopPaymentInstructionsEn,
      d.shopPaymentInstructionsEn,
      0,
      800
    ),
    shopPaymentInstructionsFa: clampString(
      raw.shopPaymentInstructionsFa,
      d.shopPaymentInstructionsFa,
      0,
      800
    ),
    metaTitleEn: clampString(raw.metaTitleEn, d.metaTitleEn, 0, 120),
    metaTitleFa: clampString(raw.metaTitleFa, d.metaTitleFa, 0, 120),
    metaDescriptionEn: clampString(
      raw.metaDescriptionEn,
      d.metaDescriptionEn,
      0,
      320
    ),
    metaDescriptionFa: clampString(
      raw.metaDescriptionFa,
      d.metaDescriptionFa,
      0,
      320
    ),
    metaKeywordsEn: clampString(
      raw.metaKeywordsEn,
      d.metaKeywordsEn,
      SITE_SETTINGS_LIMITS.metaKeywordsEn.min,
      SITE_SETTINGS_LIMITS.metaKeywordsEn.max
    ),
    metaKeywordsFa: clampString(
      raw.metaKeywordsFa,
      d.metaKeywordsFa,
      SITE_SETTINGS_LIMITS.metaKeywordsFa.min,
      SITE_SETTINGS_LIMITS.metaKeywordsFa.max
    ),
    ogImageUrl: clampString(
      raw.ogImageUrl,
      d.ogImageUrl,
      SITE_SETTINGS_LIMITS.ogImageUrl.min,
      SITE_SETTINGS_LIMITS.ogImageUrl.max
    ),
    robotsNoIndex: clampBool(raw.robotsNoIndex, d.robotsNoIndex),
    maintenanceMode: clampBool(raw.maintenanceMode, d.maintenanceMode),
    maintenanceTitleEn: clampString(
      raw.maintenanceTitleEn,
      d.maintenanceTitleEn,
      SITE_SETTINGS_LIMITS.maintenanceTitleEn.min,
      SITE_SETTINGS_LIMITS.maintenanceTitleEn.max
    ),
    maintenanceTitleFa: clampString(
      raw.maintenanceTitleFa,
      d.maintenanceTitleFa,
      SITE_SETTINGS_LIMITS.maintenanceTitleFa.min,
      SITE_SETTINGS_LIMITS.maintenanceTitleFa.max
    ),
    maintenanceMessageEn: clampString(
      raw.maintenanceMessageEn,
      d.maintenanceMessageEn,
      SITE_SETTINGS_LIMITS.maintenanceMessageEn.min,
      SITE_SETTINGS_LIMITS.maintenanceMessageEn.max
    ),
    maintenanceMessageFa: clampString(
      raw.maintenanceMessageFa,
      d.maintenanceMessageFa,
      SITE_SETTINGS_LIMITS.maintenanceMessageFa.min,
      SITE_SETTINGS_LIMITS.maintenanceMessageFa.max
    ),
    cvFilename: clampString(raw.cvFilename, d.cvFilename, 0, 120),
    projectCategories,
    aiEnabled: clampBool(raw.aiEnabled, d.aiEnabled),
    aiShowInSolarSystem: clampBool(
      raw.aiShowInSolarSystem,
      d.aiShowInSolarSystem
    ),
    aiPromptOptimizerEnabled: clampBool(
      raw.aiPromptOptimizerEnabled,
      d.aiPromptOptimizerEnabled
    ),
    aiIncludeLiveBlogContext: clampBool(
      raw.aiIncludeLiveBlogContext,
      d.aiIncludeLiveBlogContext
    ),
    aiIncludeLiveProjectsContext: clampBool(
      raw.aiIncludeLiveProjectsContext,
      d.aiIncludeLiveProjectsContext
    ),
    aiIncludeLiveShopContext: clampBool(
      raw.aiIncludeLiveShopContext,
      d.aiIncludeLiveShopContext
    ),
    aiAllowScientificQuestions: clampBool(
      raw.aiAllowScientificQuestions,
      d.aiAllowScientificQuestions
    ),
    aiModel: clampEnum(
      raw.aiModel,
      [
        'smart-orchestrator',
        'symphony-orchestrator',
        'autonomous-agent',
        'academic-writer',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'nvidia/nemotron-3-ultra-550b-a55b',
        'nvidia/nemotron-3.5-super-vl-120b-a12b',
        'nvidia/nemotron-3.5-lightning-30b-a3b',
        'nvidia/nemotron-3.5-bolt-e4b',
        'moonshotai/kimi-k3.1-pro',
        'minimaxai/minimax-m3.1-flash',
        'z-ai/glm-5.3-flash',
        'perplexity-ai/pplx-decider-v1.3',
        'nvidia/nemotron-3.5-decision-8b',
        'kumo-tabular',
        'kumo-relational',
      ] as const,
      d.aiModel
    ),
    aiThinkingLevel: clampEnum(
      raw.aiThinkingLevel,
      ['minimal', 'low', 'medium', 'high'] as const,
      d.aiThinkingLevel
    ),
    aiAssistantNameFa: clampString(
      raw.aiAssistantNameFa,
      d.aiAssistantNameFa,
      SITE_SETTINGS_LIMITS.aiAssistantNameFa.min,
      SITE_SETTINGS_LIMITS.aiAssistantNameFa.max
    ),
    aiAssistantNameEn: clampString(
      raw.aiAssistantNameEn,
      d.aiAssistantNameEn,
      SITE_SETTINGS_LIMITS.aiAssistantNameEn.min,
      SITE_SETTINGS_LIMITS.aiAssistantNameEn.max
    ),
    aiWelcomeMessageFa: clampString(
      raw.aiWelcomeMessageFa,
      d.aiWelcomeMessageFa,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.min,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.max
    ),
    aiWelcomeMessageEn: clampString(
      raw.aiWelcomeMessageEn,
      d.aiWelcomeMessageEn,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageEn.min,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageEn.max
    ),
    aiPlaceholderFa: clampString(
      raw.aiPlaceholderFa,
      d.aiPlaceholderFa,
      SITE_SETTINGS_LIMITS.aiPlaceholderFa.min,
      SITE_SETTINGS_LIMITS.aiPlaceholderFa.max
    ),
    aiPlaceholderEn: clampString(
      raw.aiPlaceholderEn,
      d.aiPlaceholderEn,
      SITE_SETTINGS_LIMITS.aiPlaceholderEn.min,
      SITE_SETTINGS_LIMITS.aiPlaceholderEn.max
    ),
    aiPersonaTone: clampEnum(
      raw.aiPersonaTone,
      ['scientific-mentor', 'friendly-guide', 'concise-engineer'] as const,
      d.aiPersonaTone
    ),
    aiReplyLanguage: clampEnum(
      raw.aiReplyLanguage,
      ['auto', 'fa', 'en'] as const,
      d.aiReplyLanguage
    ),
    aiResponseDetail: clampEnum(
      raw.aiResponseDetail,
      ['concise', 'balanced', 'detailed'] as const,
      d.aiResponseDetail
    ),
    aiSystemInstructionsFa: clampString(
      raw.aiSystemInstructionsFa,
      d.aiSystemInstructionsFa,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.min,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max
    ),
    aiSystemInstructionsEn: clampString(
      raw.aiSystemInstructionsEn,
      d.aiSystemInstructionsEn,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.min,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max
    ),
    aiScientificScopeFa: clampString(
      raw.aiScientificScopeFa,
      d.aiScientificScopeFa,
      SITE_SETTINGS_LIMITS.aiScientificScopeFa.min,
      SITE_SETTINGS_LIMITS.aiScientificScopeFa.max
    ),
    aiScientificScopeEn: clampString(
      raw.aiScientificScopeEn,
      d.aiScientificScopeEn,
      SITE_SETTINGS_LIMITS.aiScientificScopeEn.min,
      SITE_SETTINGS_LIMITS.aiScientificScopeEn.max
    ),
    aiSiteOwnerContextFa: clampString(
      raw.aiSiteOwnerContextFa,
      d.aiSiteOwnerContextFa,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.min,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.max
    ),
    aiSiteOwnerContextEn: clampString(
      raw.aiSiteOwnerContextEn,
      d.aiSiteOwnerContextEn,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextEn.min,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextEn.max
    ),
    aiKnowledgeBase: clampString(
      raw.aiKnowledgeBase,
      d.aiKnowledgeBase,
      SITE_SETTINGS_LIMITS.aiKnowledgeBase.min,
      SITE_SETTINGS_LIMITS.aiKnowledgeBase.max
    ),
    aiBlockedTopics: clampString(
      raw.aiBlockedTopics,
      d.aiBlockedTopics,
      SITE_SETTINGS_LIMITS.aiBlockedTopics.min,
      SITE_SETTINGS_LIMITS.aiBlockedTopics.max
    ),
    aiQuickPromptsFa: clampString(
      raw.aiQuickPromptsFa,
      d.aiQuickPromptsFa,
      SITE_SETTINGS_LIMITS.aiQuickPromptsFa.min,
      SITE_SETTINGS_LIMITS.aiQuickPromptsFa.max
    ),
    aiQuickPromptsEn: clampString(
      raw.aiQuickPromptsEn,
      d.aiQuickPromptsEn,
      SITE_SETTINGS_LIMITS.aiQuickPromptsEn.min,
      SITE_SETTINGS_LIMITS.aiQuickPromptsEn.max
    ),
    aiMaxPromptLength: Math.round(
      clampNumber(
        raw.aiMaxPromptLength,
        d.aiMaxPromptLength,
        SITE_SETTINGS_LIMITS.aiMaxPromptLength.min,
        SITE_SETTINGS_LIMITS.aiMaxPromptLength.max
      )
    ),
    aiMaxHistoryTurns: Math.round(
      clampNumber(
        raw.aiMaxHistoryTurns,
        d.aiMaxHistoryTurns,
        SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.min,
        SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.max
      )
    ),
    aiRateLimitPer5Min: Math.round(
      clampNumber(
        raw.aiRateLimitPer5Min,
        d.aiRateLimitPer5Min,
        SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.min,
        SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.max
      )
    ),
    aiShowFloatingLauncher: clampBool(
      raw.aiShowFloatingLauncher,
      d.aiShowFloatingLauncher
    ),
    aiShowInNavbar: clampBool(raw.aiShowInNavbar, d.aiShowInNavbar),
    aiShowInBlogArticles: clampBool(
      raw.aiShowInBlogArticles,
      d.aiShowInBlogArticles
    ),
    aiWidgetPosition: clampEnum(
      raw.aiWidgetPosition,
      ['auto', 'left', 'right'] as const,
      d.aiWidgetPosition
    ),
    aiAccentColor: clampHexColor(raw.aiAccentColor, d.aiAccentColor),
    aiShowStarterPrompts: clampBool(
      raw.aiShowStarterPrompts,
      d.aiShowStarterPrompts
    ),
    aiShowIntentBadge: clampBool(raw.aiShowIntentBadge, d.aiShowIntentBadge),
    aiOrbitSpeedMultiplier: clampNumber(
      raw.aiOrbitSpeedMultiplier,
      d.aiOrbitSpeedMultiplier,
      SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min,
      SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max
    ),
    aiSolarStationTitleFa: clampString(
      raw.aiSolarStationTitleFa,
      d.aiSolarStationTitleFa,
      SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.min,
      SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max
    ),
  };
}

/**
 * Sanitizes admin-edited project categories: trims, drops blank/duplicate names,
 * caps the list, and falls back to the built-in three when the list is unusable
 * (so the Projects filter can never render empty).
 */
export function clampProjectCategories(
  val: unknown,
  fallback: ProjectCategorySetting[]
): ProjectCategorySetting[] {
  const out: ProjectCategorySetting[] = [];
  const seen = new Set<string>();
  if (Array.isArray(val)) {
    for (const entry of val) {
      if (!entry || typeof entry !== 'object') continue;
      const raw = entry as Record<string, unknown>;
      const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 48) : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name,
        labelEn:
          (typeof raw.labelEn === 'string' ? raw.labelEn.trim().slice(0, 60) : '') ||
          name,
        labelFa:
          (typeof raw.labelFa === 'string' ? raw.labelFa.trim().slice(0, 60) : '') ||
          name,
      });
      if (out.length >= PROJECT_CATEGORY_MAX) break;
    }
  }
  return out.length > 0 ? out : fallback;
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

/**
 * Keeps the admin's section ordering, drops unknown/duplicate ids and appends
 * any section the admin did not list so nothing can be accidentally hidden by a
 * stale saved order.
 */
export function clampSectionOrder(val: unknown, fallback: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (id: unknown) => {
    if (typeof id !== 'string') return;
    if (!(SECTION_ORDER_IDS as readonly string[]).includes(id)) return;
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (Array.isArray(val)) val.forEach(push);
  if (out.length === 0) fallback.forEach(push);
  SECTION_ORDER_IDS.forEach((id) => push(id));
  return out;
}

function normalizeCmsRecord(
  id: string,
  raw: Record<string, unknown>
): CmsItemRecord {
  const payload = sanitizeCmsItemPayload({
    ...raw,
    kind: (raw.kind as CmsItemKind) ?? 'customSection',
  });
  return {
    id,
    ...payload,
    isOverridden: true,
  };
}

interface AuthStatusResponse {
  needsSetup: boolean;
  envOverrideActive: boolean;
  authenticated: boolean;
  method: AdminAuthMethod | null;
  identity: string | null;
  username: string | null;
  /** True when the admin account is stored on a throwaway serverless /tmp. */
  storageEphemeral?: boolean;
  /** Which backend is really persisting data right now. */
  storageBackend?: StorageBackend;
  /** Why the durable backend is not active, so the fix is obvious. */
  storageIssue?: StorageIssue | null;
}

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

interface SiteSettingsState {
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
    isFa?: boolean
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

let initialized = false;

const initialCachedSettings = readCachedSettings();
const initialCachedCms = readCachedCmsItems();
const initialSessionToken = readSessionToken();

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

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
    set({ adminModalOpen: true, errorMessage: null, authNotice: null });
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

  fetchAuthStatus: async () => {
    try {
      const token = get().sessionToken;
      const res = await fetch('/api/auth/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await parseJsonSafe<AuthStatusResponse>(res);
      if (!res.ok || !data) {
        set({ authReady: true, apiUnavailable: true });
        return;
      }
      const nextToken = data.authenticated ? token : null;
      set({
        authReady: true,
        apiUnavailable: false,
        needsSetup: Boolean(data.needsSetup),
        envOverrideActive: Boolean(data.envOverrideActive),
        storageEphemeral: Boolean(data.storageEphemeral),
        storageBackend:
          data.storageBackend === 'firestore' ||
          data.storageBackend === 'sqlite' ||
          data.storageBackend === 'json-file' ||
          data.storageBackend === 'json-tmp'
            ? data.storageBackend
            : 'json-tmp',
        storageIssue:
          data.storageIssue === 'no-credentials' ||
          data.storageIssue === 'sdk-missing' ||
          data.storageIssue === 'unreachable' ||
          data.storageIssue === 'invalid-key'
            ? data.storageIssue
            : null,
        isAdmin: Boolean(data.authenticated),
        authMethod: data.authenticated ? data.method : null,
        adminIdentity: data.authenticated ? data.identity : null,
        adminUsername: data.authenticated ? data.username : null,
        sessionToken: nextToken,
      });
    } catch {
      set({ authReady: true });
    }
  },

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

  setupManualAdmin: async (username, password, isFa = false) => {
    set({ authBusy: true, errorMessage: null, authNotice: null });
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        identity?: string;
        error?: string;
        status?: AuthStatusResponse;
      }>(res);

      if (!res.ok || !data?.token) {
        set({
          errorMessage:
            data?.error ??
            (isFa
              ? 'خطا در ایجاد حساب ادمین.'
              : 'Could not initialize admin account.'),
        });
        if (res.status === 409) {
          void get().fetchAuthStatus();
        }
        return false;
      }

      writeSessionToken(data.token);
      set({
        sessionToken: data.token,
        isAdmin: true,
        authMethod: 'manual',
        adminIdentity: data.identity ?? username.trim(),
        adminUsername: data.status?.username ?? data.identity ?? username.trim(),
        needsSetup: false,
        envOverrideActive: Boolean(data.status?.envOverrideActive),
        authReady: true,
        lockoutUntilMs: null,
        authNotice: isFa
          ? 'حساب مدیر با موفقیت ایجاد و فعال شد.'
          : 'Admin account created and secured.',
      });
      void get().loadCmsItems(true);
      return true;
    } catch {
      set({
        errorMessage: isFa
          ? 'اتصال به سرور برقرار نشد.'
          : 'Could not reach the backend server.',
      });
      return false;
    } finally {
      set({ authBusy: false });
    }
  },

  signInManual: async (username, password, isFa = false) => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      set({
        errorMessage: isFa
          ? 'لطفاً نام کاربری و رمز عبور را وارد کنید.'
          : 'Please enter both username and password.',
      });
      return false;
    }
    set({ authBusy: true, errorMessage: null, authNotice: null });
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        identity?: string;
        error?: string;
        hint?: string;
        locked?: boolean;
        retryAfterSeconds?: number;
        status?: AuthStatusResponse;
      }>(res);

      if (!res.ok || !data?.token) {
        // A 500 with a JSON body is the function running and throwing: report
        // the server's own hint instead of blaming deployment. A non-JSON body
        // (or 404/405) really is a routing/deployment problem.
        if (res.status >= 500 && data) {
          const hint = typeof data.hint === 'string' ? data.hint : '';
          set({
            apiUnavailable: true,
            errorMessage: isFa
              ? `خطای سرور در ورود (HTTP ${res.status}).${
                  hint ? ` جزئیات: ${hint}` : ''
                }`
              : `The server failed during sign-in (HTTP ${res.status}).${
                  hint ? ` Detail: ${hint}` : ''
                }`,
          });
          return false;
        }
        if (res.status === 404 || res.status === 405 || !data) {
          // A 404/405 here almost always means the API function is not deployed
          // (or wrongly routed), not a temporary outage — say so, and name the
          // actual endpoint that answered, so it is diagnosable.
          set({
            apiUnavailable: true,
            errorMessage: isFa
              ? `سرویس احراز هویت در دسترس نیست (پاسخ ${res.status} از /api/auth/login). این نشانه‌ی استقرار ناقص یا مسیریابی اشتباه API است، نه یک قطعی موقت.`
              : `Authentication API unavailable (HTTP ${res.status} from /api/auth/login). This usually means the API function is not deployed or is misrouted — not a temporary outage.`,
          });
          return false;
        }
        const retrySec = Number(data?.retryAfterSeconds ?? 0);
        const locked = Boolean(data?.locked && retrySec > 0);
        if (res.status === 412) {
          set({ needsSetup: true });
        }
        set({
          apiUnavailable: false,
          lockoutUntilMs: locked ? Date.now() + retrySec * 1000 : null,
          errorMessage: locked
            ? isFa
              ? 'به دلیل تلاش‌های ناموفق متوالی، ورود موقتاً مسدود شده است.'
              : 'Too many failed attempts. Sign-in is temporarily locked.'
            : isFa
              ? 'نام کاربری یا رمز عبور نادرست است.'
              : 'Invalid username or password.',
        });
        return false;
      }

      writeSessionToken(data.token);
      set({
        sessionToken: data.token,
        isAdmin: true,
        authMethod: 'manual',
        adminIdentity: data.identity ?? cleanUser,
        adminUsername: data.status?.username ?? data.identity ?? cleanUser,
        needsSetup: false,
        envOverrideActive: Boolean(data.status?.envOverrideActive),
        authReady: true,
        lockoutUntilMs: null,
      });
      void get().loadCmsItems(true);
      return true;
    } catch {
      set({
        errorMessage: isFa
          ? 'اتصال به سرور برقرار نشد.'
          : 'Could not reach the backend server.',
      });
      return false;
    } finally {
      set({ authBusy: false });
    }
  },

  signInWithGoogle: async (isFa = false) => {
    set({ authBusy: true, errorMessage: null, authNotice: null });
    try {
      const {
        signInWithGooglePopupForIdToken,
        signOutGoogleIfInitialized,
      } = await import('../firebase');
      const { idToken } = await signInWithGooglePopupForIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        identity?: string;
        error?: string;
        status?: AuthStatusResponse;
      }>(res);

      if (!res.ok || !data?.token) {
        await signOutGoogleIfInitialized();
        set({
          errorMessage:
            data?.error ??
            (isFa
              ? 'حساب گوگل شما مجوز ادمین ندارد.'
              : 'Your Google account is not authorized for admin access.'),
        });
        return false;
      }

      writeSessionToken(data.token);
      set({
        sessionToken: data.token,
        isAdmin: true,
        authMethod: 'google',
        adminIdentity: data.identity ?? 'Google Admin',
        adminUsername: data.status?.username ?? null,
        needsSetup: Boolean(data.status?.needsSetup),
        envOverrideActive: Boolean(data.status?.envOverrideActive),
        authReady: true,
        lockoutUntilMs: null,
      });
      void get().loadCmsItems(true);
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Google sign-in failed.';
      if (!message.includes('popup-closed-by-user')) {
        if (isTransientNetworkError(error)) {
          set({
            errorMessage: isFa
              ? 'ورود با گوگل در حال حاضر در دسترس نیست. می‌توانید با نام کاربری و رمز عبور وارد شوید.'
              : 'Google sign-in is unreachable right now. Please sign in with your username and password instead.',
          });
        } else {
          set({
            errorMessage: isFa
              ? 'ورود با گوگل ناموفق بود. دوباره تلاش کنید.'
              : 'Google sign-in could not be completed. Please try again.',
          });
        }
      }
      return false;
    } finally {
      set({ authBusy: false });
    }
  },

  updateManualCredentials: async (
    currentPassword,
    newUsername,
    newPassword,
    isFa = false
  ) => {
    const token = get().sessionToken;
    if (!token || !get().isAdmin) {
      set({
        errorMessage: isFa
          ? 'برای تغییر مشخصات امنیتی باید وارد حساب ادمین باشید.'
          : 'Admin sign-in is required to update credentials.',
      });
      return false;
    }
    set({ authBusy: true, errorMessage: null, authNotice: null });
    try {
      const res = await fetch('/api/auth/credentials', {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify({
          currentPassword,
          newUsername: newUsername.trim(),
          newPassword,
        }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        username?: string;
        error?: string;
        status?: AuthStatusResponse;
      }>(res);

      if (!res.ok || !data?.token) {
        set({
          errorMessage:
            data?.error ??
            (isFa
              ? 'به‌روزرسانی نام کاربری یا رمز عبور ناموفق بود.'
              : 'Could not update credentials.'),
        });
        return false;
      }

      const nextUser = data.username ?? newUsername.trim();
      if (data.token) writeSessionToken(data.token);
      set((state) => ({
        sessionToken: data.token!,
        adminUsername: nextUser,
        adminIdentity:
          state.authMethod === 'manual' ? nextUser : state.adminIdentity,
        authNotice: isFa
          ? 'نام کاربری / رمز عبور با موفقیت تغییر یافت و نشست‌های قبلی منقضی شدند.'
          : 'Credentials updated and prior sessions invalidated.',
      }));
      return true;
    } catch {
      set({
        errorMessage: isFa
          ? 'اتصال به سرور برقرار نشد.'
          : 'Could not reach the backend server.',
      });
      return false;
    } finally {
      set({ authBusy: false });
    }
  },

  signOutAdmin: async () => {
    const token = get().sessionToken;
    set({ authBusy: true, errorMessage: null, authNotice: null });
    try {
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: authHeaders(token),
        }).catch(() => undefined);
      }
      if (get().authMethod === 'google') {
        const { signOutGoogleIfInitialized } = await import('../firebase');
        await signOutGoogleIfInitialized();
      }
      writeSessionToken(null);
      set({
        sessionToken: null,
        isAdmin: false,
        authMethod: null,
        adminIdentity: null,
        adminUsername: null,
      });
      void get().loadCmsItems(false);
    } finally {
      set({ authBusy: false });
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
          error instanceof Error ? error.message : 'Failed to reset CMS content.',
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
}));

type BootstrapConsumer = (products: unknown[]) => void;
let bootstrapShopConsumer: BootstrapConsumer | null = null;
let bootstrapPromise: Promise<boolean> | null = null;

export function registerBootstrapShopConsumer(fn: BootstrapConsumer): void {
  bootstrapShopConsumer = fn;
}

async function fetchPublicBootstrap(): Promise<boolean> {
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
        useSiteSettingsStore.setState({
          settings: sanitized,
          hasRemoteOverrides: true,
          settingsLoaded: true,
          lastSavedAt: data.settings.updatedAt,
        });
      } else {
        writeCachedSettings(null);
        useSiteSettingsStore.setState({
          settings: DEFAULT_SITE_SETTINGS,
          hasRemoteOverrides: false,
          settingsLoaded: true,
          lastSavedAt: null,
        });
      }
    } else {
      useSiteSettingsStore.setState({ settingsLoaded: true });
    }

    if (data.cmsItems && typeof data.cmsItems === 'object') {
      const nextMap: Record<string, CmsItemRecord> = {};
      for (const [id, raw] of Object.entries(data.cmsItems)) {
        nextMap[id] = normalizeCmsRecord(id, raw);
      }
      writeCachedCmsItems(nextMap);
      useSiteSettingsStore.setState({ cmsItemsMap: nextMap, cmsLoaded: true });
    } else {
      useSiteSettingsStore.setState({ cmsLoaded: true });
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

export function getBootstrapPromise(): Promise<boolean> | null {
  return bootstrapPromise;
}

export function initSiteSettingsSync(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const state = useSiteSettingsStore.getState();
  const params = new URLSearchParams(window.location.search);
  const wantsAdmin = params.get('admin') === '1' || window.location.hash === '#admin';
  if (wantsAdmin) {
    state.openAdminModal();
  }

  // Single combined request for settings + CMS + shop catalog
  bootstrapPromise = fetchPublicBootstrap().then((ok) => {
    if (!ok) {
      void useSiteSettingsStore.getState().loadSettings();
      void useSiteSettingsStore.getState().loadCmsItems(false);
    }
    return ok;
  });

  // Skip /api/auth/status on initial boot for regular visitors (no stored session);
  // openAdminModal() checks auth status automatically whenever the admin opens the panel.
  if (state.sessionToken && !wantsAdmin) {
    void state.fetchAuthStatus();
  }

  window.addEventListener('online', () => {
    const current = useSiteSettingsStore.getState();
    void fetchPublicBootstrap().then((ok) => {
      if (!ok) {
        void current.loadSettings();
        void current.loadCmsItems(current.isAdmin);
      }
    });
    if (current.sessionToken || current.adminModalOpen) {
      void current.fetchAuthStatus();
    }
  });
}
