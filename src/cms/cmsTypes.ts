export type CmsItemKind =
  | 'project'
  | 'experience'
  | 'workshop'
  | 'skillGroup'
  | 'education'
  | 'language'
  | 'certification'
  | 'kpi'
  | 'testimonial'
  | 'customSection';

export const CMS_ITEM_KINDS: readonly CmsItemKind[] = [
  'project',
  'experience',
  'workshop',
  'skillGroup',
  'education',
  'language',
  'certification',
  'kpi',
  'testimonial',
  'customSection',
] as const;

export const CMS_ITEM_LIMITS = {
  idMax: 128,
  titleMax: 200,
  subtitleMax: 240,
  metaMax: 200,
  extraMax: 240,
  bodyMax: 3200,
  bulletsMax: 25,
  bulletLenMax: 400,
  tagsMax: 25,
  tagLenMax: 80,
  urlMax: 200000, // data: URLs from pasted/uploaded images
  badgeMax: 120,
  sortOrderMin: 0,
  sortOrderMax: 10000,
} as const;

export interface CmsItemPayload {
  kind: CmsItemKind;
  isPublic: boolean;
  deleted: boolean;
  sortOrder: number;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  metaEn: string;
  metaFa: string;
  extraEn: string;
  extraFa: string;
  bodyEn: string;
  bodyFa: string;
  bulletsEn: string[];
  bulletsFa: string[];
  tags: string[];
  imageUrl: string;
  linkUrl: string;
  badge: string;
  featured: boolean;
}

export interface CmsItemRecord extends CmsItemPayload {
  id: string;
  isBuiltIn?: boolean;
  isOverridden?: boolean;
}

export interface CustomSectionItem {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  bullets: string[];
  tags: string[];
  imageUrl: string;
  linkUrl: string;
  linkLabel: string;
  featured: boolean;
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function makeBuiltInItemId(kind: CmsItemKind, slug: string): string {
  const safeSlug = slug.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 96);
  return `${kind}__${safeSlug}`;
}

export function generateCustomItemId(kind: CmsItemKind): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${kind}__custom_${Date.now().toString(36)}_${rand}`;
}

export function isValidCmsDocId(id: string): boolean {
  return VALID_DOC_ID_RE.test(id);
}

function clampText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxItemLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

export function sanitizeCmsItemPayload(
  raw: Partial<CmsItemPayload> & { kind: CmsItemKind }
): CmsItemPayload {
  const kind: CmsItemKind = CMS_ITEM_KINDS.includes(raw.kind)
    ? raw.kind
    : 'customSection';
  const sortRaw =
    typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
      ? raw.sortOrder
      : 100;
  const sortOrder = Math.round(
    Math.min(
      CMS_ITEM_LIMITS.sortOrderMax,
      Math.max(CMS_ITEM_LIMITS.sortOrderMin, sortRaw)
    )
  );

  return {
    kind,
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : true,
    deleted: typeof raw.deleted === 'boolean' ? raw.deleted : false,
    sortOrder,
    titleEn: clampText(raw.titleEn, CMS_ITEM_LIMITS.titleMax),
    titleFa: clampText(raw.titleFa, CMS_ITEM_LIMITS.titleMax),
    subtitleEn: clampText(raw.subtitleEn, CMS_ITEM_LIMITS.subtitleMax),
    subtitleFa: clampText(raw.subtitleFa, CMS_ITEM_LIMITS.subtitleMax),
    metaEn: clampText(raw.metaEn, CMS_ITEM_LIMITS.metaMax),
    metaFa: clampText(raw.metaFa, CMS_ITEM_LIMITS.metaMax),
    extraEn: clampText(raw.extraEn, CMS_ITEM_LIMITS.extraMax),
    extraFa: clampText(raw.extraFa, CMS_ITEM_LIMITS.extraMax),
    bodyEn: clampText(raw.bodyEn, CMS_ITEM_LIMITS.bodyMax),
    bodyFa: clampText(raw.bodyFa, CMS_ITEM_LIMITS.bodyMax),
    bulletsEn: clampList(
      raw.bulletsEn,
      CMS_ITEM_LIMITS.bulletsMax,
      CMS_ITEM_LIMITS.bulletLenMax
    ),
    bulletsFa: clampList(
      raw.bulletsFa,
      CMS_ITEM_LIMITS.bulletsMax,
      CMS_ITEM_LIMITS.bulletLenMax
    ),
    tags: clampList(
      raw.tags,
      CMS_ITEM_LIMITS.tagsMax,
      CMS_ITEM_LIMITS.tagLenMax
    ),
    imageUrl: clampText(raw.imageUrl, CMS_ITEM_LIMITS.urlMax),
    linkUrl: clampText(raw.linkUrl, CMS_ITEM_LIMITS.urlMax),
    badge: clampText(raw.badge, CMS_ITEM_LIMITS.badgeMax),
    featured: typeof raw.featured === 'boolean' ? raw.featured : false,
  };
}

export function createBlankCmsItem(
  kind: CmsItemKind,
  nextSortOrder: number
): CmsItemRecord {
  const id = generateCustomItemId(kind);
  const defaultBadge =
    kind === 'project'
      ? 'Hardware & Automotive'
      : kind === 'language'
        ? '4'
        : '';

  return {
    id,
    isBuiltIn: false,
    isOverridden: false,
    kind,
    isPublic: true,
    deleted: false,
    sortOrder: nextSortOrder,
    titleEn: '',
    titleFa: '',
    subtitleEn: '',
    subtitleFa: '',
    metaEn: '',
    metaFa: '',
    extraEn: '',
    extraFa: '',
    bodyEn: '',
    bodyFa: '',
    bulletsEn: [],
    bulletsFa: [],
    tags: [],
    imageUrl: '',
    linkUrl: '',
    badge: defaultBadge,
    featured: false,
  };
}
