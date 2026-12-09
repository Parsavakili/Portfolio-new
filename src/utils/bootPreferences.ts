/**
 * Boot-time precedence for the visitor-facing theme and language.
 *
 * This used to live inline in App.tsx and had the order backwards: a value the
 * browser remembered from an earlier session (`pv-theme`) was read *before* the
 * settings saved on the server, so every saved theme change appeared to revert
 * on reload. The admin's saved setting is the baseline; a per-tab choice only
 * wins while that tab is open, which is what the live sync already implements.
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
 * Order: cached server settings -> per-browser remembered value -> fallback.
 */
export function resolveInitialTheme(
  read: ReadFn | null,
  fallback: string | null | undefined
): ResolvedTheme {
  if (read) {
    try {
      const rawCache = read(SETTINGS_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as { defaultTheme?: string };
        if (parsed.defaultTheme === 'light' || parsed.defaultTheme === 'dark') {
          return parsed.defaultTheme;
        }
      }
      const remembered = read(THEME_STORAGE_KEY);
      if (remembered === 'light' || remembered === 'dark') return remembered;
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
