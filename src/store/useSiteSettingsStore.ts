import { create } from 'zustand';
import {
  isValidCmsDocId,
  sanitizeCmsItemPayload,
  type CmsItemKind,
  type CmsItemRecord,
} from '../cms/cmsTypes';
import { PROFILE } from '../data/portfolio';
import { isTransientNetworkError } from '../utils/networkErrors';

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

// Session token is kept in sessionStorage (survives F5 / same-tab reload, is
// dropped when the tab closes) instead of dying with the JS heap on every
// reload. Without this, a page reload silently signed the admin out and any
// unsaved admin-panel draft was lost.
const SESSION_TOKEN_KEY = 'pv-admin-session-token-v1';

function readSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem(SESSION_TOKEN_KEY);
    return raw && raw.length > 16 ? raw : null;
  } catch {
    return null;
  }
}

function writeSessionToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.sessionStorage?.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage?.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / iframe restrictions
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
  footerCopyrightEn: string;
  footerCopyrightFa: string;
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
  defaultLanguage: 'en' | 'fa';
  defaultViewMode: 'space' | 'classic';
  defaultTheme: 'dark' | 'light';
  accentColor: string;
  pcbBackgroundIntensity: number;
  starfieldOpacity: number;
  autoOrbitSpeed: number;
  glowIntensity: number;
  showOnboardingGuide: boolean;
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
  /** Store shipping fees — the server recalculates the final order total from these. */
  shippingPostToman: number;
  shippingExpressToman: number;
  shippingPostUsd: number;
  shippingExpressUsd: number;
  freeShippingThresholdToman: number;
  freeShippingThresholdUsd: number;
  /** Copy shown to customers on the checkout / payment instructions step. */
  shopPaymentInstructionsEn: string;
  shopPaymentInstructionsFa: string;
  /** SEO / document metadata. */
  metaTitleEn: string;
  metaTitleFa: string;
  metaDescriptionEn: string;
  metaDescriptionFa: string;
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
    'دانشجوی کارشناسی مهندسی برق (گرایش الکترونیک) در دانشگاه علم و صنعت ایران (IUST) و مهندس سابق تحقیق و توسعه سیستم‌های مالتی‌مدیا (Infotainment R&D) در شرکت کروز (CROUSE PJS Co.). طراحی و راه‌اندازی کامل سیستم‌های سخت‌افزاری و نهفته از شماتیک، بردهای PCB دولایه و چندلایه با استاندارد DFM و مدارهای حفاظتی صنعتی تا فریم‌ور Bare-Metal روی ARM/STM32، عیب‌یابی شبکه CAN و ابزارهای نرم‌افزاری آفلاین را انجام می‌دهم.',
  locationEn: PROFILE.location,
  locationFa: 'تهران، ایران',
  profileImageUrl: PROFILE.profileImage.src,
  announcementEn: 'Available for Embedded Systems & Automotive Hardware R&D',
  announcementFa: 'آماده همکاری در پروژه‌های سیستم‌های نهفته و الکترونیک خودرو',
  showAnnouncement: false,
  footerCopyrightEn: '© 2026 Parsa Vakili — Engineered with precision.',
  footerCopyrightFa: '© ۲۰۲۶ پارسا وکیلی — طراحی و مهندسی‌شده با دقت.',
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
  defaultLanguage: 'en',
  defaultViewMode: 'space',
  defaultTheme: 'dark',
  accentColor: '#00E5FF',
  pcbBackgroundIntensity: 1.0,
  starfieldOpacity: 1.0,
  autoOrbitSpeed: 1.0,
  glowIntensity: 0.8,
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
  shippingPostToman: 95_000,
  shippingExpressToman: 185_000,
  shippingPostUsd: 4,
  shippingExpressUsd: 9,
  freeShippingThresholdToman: 3_500_000,
  freeShippingThresholdUsd: 60,
  shopPaymentInstructionsEn: '',
  shopPaymentInstructionsFa: '',
  metaTitleEn: 'Parsa Vakili — Embedded Systems & Automotive Hardware Engineer',
  metaTitleFa: 'پارسا وکیلی — مهندس سیستم‌های نهفته و الکترونیک خودرو',
  metaDescriptionEn:
    'Portfolio of Parsa Vakili, Electrical Engineering student at IUST specializing in Embedded Systems, Automotive Electronics (CAN/STM32), Altium PCB Design, and Bare-Metal C/C++.',
  metaDescriptionFa:
    'نمونه‌کارهای پارسا وکیلی، دانشجوی مهندسی برق دانشگاه علم و صنعت ایران، متخصص سیستم‌های نهفته، الکترونیک خودرو (CAN/STM32) و طراحی PCB با آلتیوم.',
  cvFilename: PROFILE.cvFilename,
  projectCategories: DEFAULT_PROJECT_CATEGORIES,
  shopCardNumber: '',
  shopCardHolder: 'پارسا وکیلی',
  shopBankName: '',
  shopIban: '',
  shopPaymentLink: '',
  shopSupportWhatsapp: '',
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;


const SOCIAL_LINK_HOSTS: Record<string, string> = {
  telegram: 't.me',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com',
  github: 'github.com',
};

/**
 * Admins usually paste a handle ("@parsa", "parsa", "in/parsa") into the social
 * fields, not a full URL. Promote those to a profile URL so the value is
 * actually usable, and keep anything else verbatim so nothing typed is lost.
 */
function normalizeSocialLink(value: string, kind: string, max: number): string {
  const trimmed = value.trim().slice(0, max);
  if (!trimmed) return '';
  const host = SOCIAL_LINK_HOSTS[kind];
  if (/^@[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed.slice(1)}`;
  if (/^[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed}`;
  if (/^(in|company)\/[A-Za-z0-9._-]+$/.test(trimmed)) return `https://${host}/${trimmed}`;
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

  const rawAccent =
    typeof raw.accentColor === 'string' ? raw.accentColor.trim() : d.accentColor;
  const accentColor = VALID_HEX_COLOR_REGEX.test(rawAccent)
    ? rawAccent.toUpperCase()
    : d.accentColor;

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
    profileImageUrl: clampString(
      raw.profileImageUrl,
      d.profileImageUrl,
      SITE_SETTINGS_LIMITS.profileImageUrl.min,
      SITE_SETTINGS_LIMITS.profileImageUrl.max
    ),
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
    website: clampString(
      raw.website,
      d.website,
      SITE_SETTINGS_LIMITS.website.min,
      SITE_SETTINGS_LIMITS.website.max
    ),
    cvUrl: clampString(
      raw.cvUrl,
      d.cvUrl,
      SITE_SETTINGS_LIMITS.cvUrl.min,
      SITE_SETTINGS_LIMITS.cvUrl.max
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
    shopPaymentLink: clampString(
      raw.shopPaymentLink,
      d.shopPaymentLink,
      SITE_SETTINGS_LIMITS.shopPaymentLink.min,
      SITE_SETTINGS_LIMITS.shopPaymentLink.max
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
    cvFilename: clampString(raw.cvFilename, d.cvFilename, 0, 120),
    projectCategories: clampProjectCategories(
      raw.projectCategories,
      d.projectCategories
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
