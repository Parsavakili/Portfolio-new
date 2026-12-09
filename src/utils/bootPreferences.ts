/**
 * Boot-time precedence for the visitor-facing theme and language.
 *
 * A visitor's explicit choice (`pv-theme` / `pv-lang`) stored in localStorage
 * takes precedence over the server's cached default so switching language or
 * theme persists cleanly across page reloads. Visitors without an explicit
 * local preference inherit the admin's saved default.
 *
 * Kept pure and dependency-free so it can be unit tested without a DOM.
 */

export type ResolvedTheme = 'dark' | 'light';
export type ResolvedLanguage = 'en' | 'fa';

export const THEME_STORAGE_KEY = 'pv-theme';
export const LANGUAGE_STORAGE_KEY = 'pv-lang';
export const SETTINGS_CACHE_KEY = 'pv-site-settings-cache-v3';

type ReadFn = (key: string) => string | null;

/**
 * Order: per-browser remembered choice -> cached server default -> fallback.
 */
export function resolveInitialTheme(
  read: ReadFn | null,
  fallback: string | null | undefined
): ResolvedTheme {
  if (read) {
    try {
      const remembered = read(THEME_STORAGE_KEY);
      if (remembered === 'light' || remembered === 'dark') return remembered;
      const rawCache = read(SETTINGS_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as { defaultTheme?: string };
        if (parsed.defaultTheme === 'light' || parsed.defaultTheme === 'dark') {
          return parsed.defaultTheme;
        }
      }
    } catch {
      // Fall through to the provided default
    }
  }
  return fallback === 'light' ? 'light' : 'dark';
}

/** Same precedence rules for the language code. */
export function resolveInitialLanguage(
  read: ReadFn | null,
  fallback: string | null | undefined
): ResolvedLanguage {
  if (read) {
    try {
      const remembered = read(LANGUAGE_STORAGE_KEY);
      if (remembered === 'en' || remembered === 'fa') return remembered;
      const rawCache = read(SETTINGS_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as { defaultLanguage?: string };
        if (parsed.defaultLanguage === 'en' || parsed.defaultLanguage === 'fa') {
          return parsed.defaultLanguage;
        }
      }
    } catch {
      // Fall through to the provided default
    }
  }
  return fallback === 'fa' ? 'fa' : 'en';
}
