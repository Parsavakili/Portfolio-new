import { PROJECT_CATEGORY_MAX } from './defaults';
import { SECTION_ORDER_IDS, type ProjectCategorySetting } from './types';

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
export const VALID_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const SOCIAL_LINK_HOSTS: Record<string, string> = {
  telegram: 't.me',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com',
  github: 'github.com',
  x: 'x.com',
  youtube: 'youtube.com',
};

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

/**
 * Admins usually paste a handle ("@parsa", "parsa", "in/parsa") into the social
 * fields, not a full URL. Promote those to a profile URL so the value is
 * actually usable, and keep anything else verbatim so nothing typed is lost.
 */
export function normalizeSocialLink(
  value: string,
  kind: string,
  max: number
): string {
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

export function clampString(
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

export function clampBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

export function clampNumber(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const raw =
    typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.min(max, Math.max(min, raw)) * 100) / 100;
}

export function clampHexColor(val: unknown, fallback: string): string {
  const raw = typeof val === 'string' ? val.trim() : fallback;
  return VALID_HEX_COLOR_REGEX.test(raw) ? raw.toUpperCase() : fallback;
}

export function clampEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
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
