import {
  sanitizeCmsItemPayload,
  type CmsItemKind,
  type CmsItemRecord,
} from '../../cms/cmsTypes';
import { sanitizeSiteSettings } from './sanitizeAiSettings';
import type { SiteSettings } from './types';

const SETTINGS_CACHE_KEY = 'pv-site-settings-cache-v3';
const CMS_CACHE_KEY = 'pv-cms-items-cache-v3';
// Admin Bearer tokens MUST stay strictly in JS/Zustand memory (never written
// to localStorage or sessionStorage). Purge any legacy storage entry on boot.
const LEGACY_SESSION_TOKEN_KEY = 'pv-admin-session-token-v1';

export function readCachedSettings(): SiteSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return sanitizeSiteSettings(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function writeCachedSettings(settings: SiteSettings | null): void {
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

export function readSessionToken(): string | null {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage?.removeItem(LEGACY_SESSION_TOKEN_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
  return null;
}

export function writeSessionToken(_token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(LEGACY_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function readCachedCmsItems(): Record<string, CmsItemRecord> {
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

export function writeCachedCmsItems(map: Record<string, CmsItemRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CMS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / iframe restrictions
  }
}

export function normalizeCmsRecord(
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

export function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
