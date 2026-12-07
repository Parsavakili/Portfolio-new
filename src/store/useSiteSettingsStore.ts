import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { create } from 'zustand';
import {
  isValidCmsDocId,
  sanitizeCmsItemPayload,
  type CmsItemKind,
  type CmsItemRecord,
} from '../cms/cmsTypes';
import { PROFILE } from '../data/portfolio';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientNetworkError,
  OperationType,
} from '../firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'parsa.vakili84@gmail.com';
const SITE_SETTINGS_PATH = 'siteSettings/main';
const CMS_COLLECTION_NAME = 'cmsItems';
const SETTINGS_CACHE_KEY = 'pv-site-settings-cache-v2';
const CMS_CACHE_KEY = 'pv-cms-items-cache-v2';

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

// Synced verbatim with firebase-blueprint.json & firestore.rules
export const SITE_SETTINGS_LIMITS = {
  nameEn: { min: 1, max: 120 },
  nameFa: { min: 1, max: 120 },
  shortMark: { min: 1, max: 8 },
  headlineEn: { min: 1, max: 240 },
  headlineFa: { min: 1, max: 240 },
  summaryEn: { min: 1, max: 1600 },
  summaryFa: { min: 1, max: 1600 },
  locationEn: { min: 1, max: 120 },
  locationFa: { min: 1, max: 120 },
  profileImageUrl: { min: 0, max: 500 },
  announcementEn: { min: 0, max: 240 },
  announcementFa: { min: 0, max: 240 },
  footerCopyrightEn: { min: 0, max: 200 },
  footerCopyrightFa: { min: 0, max: 200 },
  email: { min: 3, max: 160 },
  phone: { min: 5, max: 40 },
  phoneDisplay: { min: 5, max: 40 },
  telegram: { min: 0, max: 240 },
  telegramDisplay: { min: 0, max: 80 },
  instagram: { min: 0, max: 240 },
  instagramDisplay: { min: 0, max: 80 },
  linkedin: { min: 0, max: 240 },
  github: { min: 0, max: 240 },
  githubDisplay: { min: 0, max: 120 },
  website: { min: 0, max: 240 },
  cvUrl: { min: 0, max: 300 },
  pcbBackgroundIntensity: { min: 0.1, max: 1.5 },
  starfieldOpacity: { min: 0.1, max: 1.5 },
  autoOrbitSpeed: { min: 0.0, max: 2.0 },
  hiddenProjectIdsMax: 20,
} as const;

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
  showOnboardingGuide: boolean;
  showProjects: boolean;
  showExperience: boolean;
  showWorkshops: boolean;
  showSkillsEdu: boolean;
  showCertifications: boolean;
  showTestimonials: boolean;
  showContact: boolean;
  showCustomSections: boolean;
  hiddenProjectIds: string[];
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
  showOnboardingGuide: true,
  showProjects: true,
  showExperience: true,
  showWorkshops: true,
  showSkillsEdu: true,
  showCertifications: true,
  showTestimonials: true,
  showContact: true,
  showCustomSections: true,
  hiddenProjectIds: [],
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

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
    telegram: clampString(
      raw.telegram,
      d.telegram,
      SITE_SETTINGS_LIMITS.telegram.min,
      SITE_SETTINGS_LIMITS.telegram.max
    ),
    telegramDisplay: clampString(
      raw.telegramDisplay,
      d.telegramDisplay,
      SITE_SETTINGS_LIMITS.telegramDisplay.min,
      SITE_SETTINGS_LIMITS.telegramDisplay.max
    ),
    instagram: clampString(
      raw.instagram,
      d.instagram,
      SITE_SETTINGS_LIMITS.instagram.min,
      SITE_SETTINGS_LIMITS.instagram.max
    ),
    instagramDisplay: clampString(
      raw.instagramDisplay,
      d.instagramDisplay,
      SITE_SETTINGS_LIMITS.instagramDisplay.min,
      SITE_SETTINGS_LIMITS.instagramDisplay.max
    ),
    linkedin: clampString(
      raw.linkedin,
      d.linkedin,
      SITE_SETTINGS_LIMITS.linkedin.min,
      SITE_SETTINGS_LIMITS.linkedin.max
    ),
    github: clampString(
      raw.github,
      d.github,
      SITE_SETTINGS_LIMITS.github.min,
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
      raw.defaultViewMode === 'space' || raw.defaultViewMode === 'classic'
        ? raw.defaultViewMode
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
    showOnboardingGuide: clampBool(
      raw.showOnboardingGuide,
      d.showOnboardingGuide
    ),
    showProjects: clampBool(raw.showProjects, d.showProjects),
    showExperience: clampBool(raw.showExperience, d.showExperience),
    showWorkshops: clampBool(raw.showWorkshops, d.showWorkshops),
    showSkillsEdu: clampBool(raw.showSkillsEdu, d.showSkillsEdu),
    showCertifications: clampBool(raw.showCertifications, d.showCertifications),
    showTestimonials: clampBool(raw.showTestimonials, d.showTestimonials),
    showContact: clampBool(raw.showContact, d.showContact),
    showCustomSections: clampBool(raw.showCustomSections, d.showCustomSections),
    hiddenProjectIds,
  };
}

function docToCmsRecord(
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

interface SiteSettingsState {
  settings: SiteSettings;
  hasRemoteOverrides: boolean;
  settingsLoaded: boolean;
  lastSavedAt: string | null;

  cmsItemsMap: Record<string, CmsItemRecord>;
  cmsLoaded: boolean;
  cmsBusy: boolean;

  adminModalOpen: boolean;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authBusy: boolean;
  saveBusy: boolean;
  errorMessage: string | null;

  openAdminModal: () => void;
  closeAdminModal: () => void;
  clearError: () => void;
  loadSettings: () => Promise<void>;
  loadCmsItems: (asAdmin?: boolean) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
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

export const useSiteSettingsStore = create<SiteSettingsState>((set, get) => ({
  settings: initialCachedSettings ?? DEFAULT_SITE_SETTINGS,
  hasRemoteOverrides: Boolean(initialCachedSettings),
  settingsLoaded: false,
  lastSavedAt: null,

  cmsItemsMap: initialCachedCms,
  cmsLoaded: false,
  cmsBusy: false,

  adminModalOpen: false,
  user: null,
  authReady: false,
  isAdmin: false,
  authBusy: false,
  saveBusy: false,
  errorMessage: null,

  openAdminModal: () => {
    set({ adminModalOpen: true, errorMessage: null });
    // Retry syncing from Firestore if initial boot happened while offline
    void get().loadSettings();
    void get().loadCmsItems(get().isAdmin);
  },
  closeAdminModal: () => set({ adminModalOpen: false, errorMessage: null }),
  clearError: () => set({ errorMessage: null }),

  loadSettings: async () => {
    try {
      const snap = await getDoc(doc(db, 'siteSettings', 'main'));
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        const sanitized = sanitizeSiteSettings(data);
        const ts = data.updatedAt as { toDate?: () => Date } | undefined;
        writeCachedSettings(sanitized);
        set({
          settings: sanitized,
          hasRemoteOverrides: true,
          settingsLoaded: true,
          lastSavedAt: ts?.toDate ? ts.toDate().toISOString() : null,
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
        console.warn('Could not load siteSettings/main:', error);
      }
      set({ settingsLoaded: true });
    }
  },

  loadCmsItems: async (asAdmin = false) => {
    try {
      const colRef = collection(db, CMS_COLLECTION_NAME);
      const q = asAdmin
        ? query(colRef, limit(200))
        : query(colRef, where('isPublic', '==', true), limit(150));
      const snap = await getDocs(q);
      const nextMap: Record<string, CmsItemRecord> = {};
      snap.forEach((docSnap) => {
        nextMap[docSnap.id] = docToCmsRecord(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
      });
      writeCachedCmsItems(nextMap);
      set({ cmsItemsMap: nextMap, cmsLoaded: true });
    } catch (error) {
      if (!isTransientNetworkError(error)) {
        console.warn('Could not load cmsItems:', error);
      }
      set({ cmsLoaded: true });
    }
  },

  signInWithGoogle: async () => {
    set({ authBusy: true, errorMessage: null });
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Sign-in failed.';
      if (!message.includes('popup-closed-by-user')) {
        if (isTransientNetworkError(error)) {
          set({
            errorMessage:
              'Network connection to Google Auth failed. Check your internet or VPN and try again.',
          });
        } else {
          set({ errorMessage: message });
        }
      }
    } finally {
      set({ authBusy: false });
    }
  },

  signOutAdmin: async () => {
    set({ authBusy: true, errorMessage: null });
    try {
      await signOut(auth);
      set({ user: null, isAdmin: false });
      void get().loadCmsItems(false);
    } catch (error) {
      set({
        errorMessage:
          error instanceof Error ? error.message : 'Sign-out failed.',
      });
    } finally {
      set({ authBusy: false });
    }
  },

  saveSettings: async (next) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to save changes.' });
      return false;
    }
    set({ saveBusy: true, errorMessage: null });
    const sanitized = sanitizeSiteSettings(next);
    const payload = {
      ...sanitized,
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.uid,
    };

    try {
      await setDoc(doc(db, 'siteSettings', 'main'), payload);
      writeCachedSettings(sanitized);
      set({
        settings: sanitized,
        hasRemoteOverrides: true,
        lastSavedAt: new Date().toISOString(),
        saveBusy: false,
      });
      return true;
    } catch (error) {
      set({ saveBusy: false });
      try {
        handleFirestoreError(error, OperationType.WRITE, SITE_SETTINGS_PATH);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  resetSettingsToDefaults: async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to reset settings.' });
      return false;
    }
    set({ saveBusy: true, errorMessage: null });
    try {
      await deleteDoc(doc(db, 'siteSettings', 'main'));
      writeCachedSettings(null);
      set({
        settings: DEFAULT_SITE_SETTINGS,
        hasRemoteOverrides: false,
        lastSavedAt: null,
        saveBusy: false,
      });
      return true;
    } catch (error) {
      set({ saveBusy: false });
      try {
        handleFirestoreError(error, OperationType.DELETE, SITE_SETTINGS_PATH);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  saveCmsItem: async (item) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to save content.' });
      return false;
    }
    if (!isValidCmsDocId(item.id)) {
      set({ errorMessage: `Invalid item ID: ${item.id}` });
      return false;
    }
    set({ cmsBusy: true, errorMessage: null });
    const sanitized = sanitizeCmsItemPayload(item);
    const payload = {
      ...sanitized,
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.uid,
    };
    const path = `${CMS_COLLECTION_NAME}/${item.id}`;
    try {
      await setDoc(doc(db, CMS_COLLECTION_NAME, item.id), payload);
      const nextRecord: CmsItemRecord = {
        ...sanitized,
        id: item.id,
        isBuiltIn: item.isBuiltIn,
        isOverridden: true,
      };
      set((state) => {
        const nextMap = {
          ...state.cmsItemsMap,
          [item.id]: nextRecord,
        };
        writeCachedCmsItems(nextMap);
        return { cmsItemsMap: nextMap, cmsBusy: false };
      });
      return true;
    } catch (error) {
      set({ cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  deleteCmsItem: async (item) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to delete content.' });
      return false;
    }
    if (!isValidCmsDocId(item.id)) {
      set({ errorMessage: `Invalid item ID: ${item.id}` });
      return false;
    }
    set({ cmsBusy: true, errorMessage: null });
    const path = `${CMS_COLLECTION_NAME}/${item.id}`;

    try {
      if (item.isBuiltIn) {
        // Tombstone built-in item (isPublic: true so public queries also receive the tombstone and hide it)
        const tombstone = sanitizeCmsItemPayload({
          ...item,
          deleted: true,
          isPublic: true,
        });
        await setDoc(doc(db, CMS_COLLECTION_NAME, item.id), {
          ...tombstone,
          updatedAt: serverTimestamp(),
          updatedBy: currentUser.uid,
        });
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
        await deleteDoc(doc(db, CMS_COLLECTION_NAME, item.id));
        set((state) => {
          const next = { ...state.cmsItemsMap };
          delete next[item.id];
          writeCachedCmsItems(next);
          return { cmsItemsMap: next, cmsBusy: false };
        });
      }
      return true;
    } catch (error) {
      set({ cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.DELETE, path);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  restoreCmsItem: async (itemId) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to restore content.' });
      return false;
    }
    if (!isValidCmsDocId(itemId)) return false;
    set({ cmsBusy: true, errorMessage: null });
    const path = `${CMS_COLLECTION_NAME}/${itemId}`;
    try {
      await deleteDoc(doc(db, CMS_COLLECTION_NAME, itemId));
      set((state) => {
        const next = { ...state.cmsItemsMap };
        delete next[itemId];
        writeCachedCmsItems(next);
        return { cmsItemsMap: next, cmsBusy: false };
      });
      return true;
    } catch (error) {
      set({ cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.DELETE, path);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  swapCmsItemOrder: async (a, b) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to reorder content.' });
      return false;
    }
    if (!isValidCmsDocId(a.id) || !isValidCmsDocId(b.id)) return false;

    set({ cmsBusy: true, errorMessage: null });
    const nextOrderA = b.sortOrder === a.sortOrder ? a.sortOrder + 5 : b.sortOrder;
    const nextOrderB = a.sortOrder;

    const payloadA = sanitizeCmsItemPayload({ ...a, sortOrder: nextOrderA });
    const payloadB = sanitizeCmsItemPayload({ ...b, sortOrder: nextOrderB });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, CMS_COLLECTION_NAME, a.id), {
        ...payloadA,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
      batch.set(doc(db, CMS_COLLECTION_NAME, b.id), {
        ...payloadB,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid,
      });
      await batch.commit();

      set((state) => {
        const nextMap = {
          ...state.cmsItemsMap,
          [a.id]: { ...payloadA, id: a.id, isBuiltIn: a.isBuiltIn, isOverridden: true },
          [b.id]: { ...payloadB, id: b.id, isBuiltIn: b.isBuiltIn, isOverridden: true },
        };
        writeCachedCmsItems(nextMap);
        return { cmsItemsMap: nextMap, cmsBusy: false };
      });
      return true;
    } catch (error) {
      set({ cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.WRITE, CMS_COLLECTION_NAME);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  resetAllCmsItems: async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to reset content.' });
      return false;
    }
    set({ cmsBusy: true, errorMessage: null });
    try {
      const snap = await getDocs(query(collection(db, CMS_COLLECTION_NAME), limit(200)));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      writeCachedCmsItems({});
      set({ cmsItemsMap: {}, cmsBusy: false });
      return true;
    } catch (error) {
      set({ cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.DELETE, CMS_COLLECTION_NAME);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },

  importFullBackup: async (backup) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !get().isAdmin) {
      set({ errorMessage: 'Admin sign-in required to import backup.' });
      return false;
    }
    set({ saveBusy: true, cmsBusy: true, errorMessage: null });
    try {
      const batch = writeBatch(db);
      let nextSettings = get().settings;
      if (backup.settings) {
        nextSettings = sanitizeSiteSettings(backup.settings);
        batch.set(doc(db, 'siteSettings', 'main'), {
          ...nextSettings,
          updatedAt: serverTimestamp(),
          updatedBy: currentUser.uid,
        });
      }
      const nextCmsMap = { ...get().cmsItemsMap };
      if (Array.isArray(backup.cmsItems)) {
        backup.cmsItems.slice(0, 180).forEach((item) => {
          if (!item || typeof item.id !== 'string' || !isValidCmsDocId(item.id)) {
            return;
          }
          const clean = sanitizeCmsItemPayload(item);
          batch.set(doc(db, CMS_COLLECTION_NAME, item.id), {
            ...clean,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid,
          });
          nextCmsMap[item.id] = {
            ...clean,
            id: item.id,
            isBuiltIn: item.isBuiltIn,
            isOverridden: true,
          };
        });
      }
      await batch.commit();
      if (backup.settings) writeCachedSettings(nextSettings);
      writeCachedCmsItems(nextCmsMap);
      set({
        settings: nextSettings,
        hasRemoteOverrides: Boolean(backup.settings) || get().hasRemoteOverrides,
        cmsItemsMap: nextCmsMap,
        lastSavedAt: new Date().toISOString(),
        saveBusy: false,
        cmsBusy: false,
      });
      return true;
    } catch (error) {
      set({ saveBusy: false, cmsBusy: false });
      try {
        handleFirestoreError(error, OperationType.WRITE, SITE_SETTINGS_PATH);
      } catch (wrapped) {
        set({
          errorMessage:
            wrapped instanceof Error ? wrapped.message : String(wrapped),
        });
      }
      return false;
    }
  },
}));

async function resolveAdminStatus(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (
    user.email &&
    user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function initSiteSettingsSync(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Open admin panel automatically if URL includes ?admin=1 or #admin
  const params = new URLSearchParams(window.location.search);
  if (params.get('admin') === '1' || window.location.hash === '#admin') {
    useSiteSettingsStore.getState().openAdminModal();
  }

  void useSiteSettingsStore.getState().loadSettings();
  void useSiteSettingsStore.getState().loadCmsItems(false);

  window.addEventListener('online', () => {
    const state = useSiteSettingsStore.getState();
    void state.loadSettings();
    void state.loadCmsItems(state.isAdmin);
  });

  onAuthStateChanged(auth, async (user) => {
    const admin = await resolveAdminStatus(user);
    useSiteSettingsStore.setState({
      user,
      isAdmin: admin,
      authReady: true,
    });
    if (admin) {
      void useSiteSettingsStore.getState().loadCmsItems(true);
    }
  });
}
