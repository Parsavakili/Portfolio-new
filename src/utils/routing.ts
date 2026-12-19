/**
 * Pure URL routing helpers (History API) for portfolio views, hardware store,
 * direct project/product links, and bilingual URL prefixes.
 *
 * Kept pure and dependency-free so it can be unit tested without a DOM.
 */

export type AppViewMode = '3D' | '2D' | 'STORE' | 'BLOG';
export type AppLanguage = 'en' | 'fa';

export interface ParsedRoute {
  viewMode: AppViewMode | null;
  language: AppLanguage | null;
  projectId: string | null;
  productId: string | null;
  blogSlug: string | null;
  isExplicitRoute: boolean;
}

export interface RouteBuildInput {
  viewMode: AppViewMode;
  language: AppLanguage;
  projectId?: string | null;
  productId?: string | null;
  blogSlug?: string | null;
  hash?: string;
}

const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]{1,80}$/;

function safeDecodeSlug(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim();
    return SAFE_SLUG_RE.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export function parseAppRoute(
  pathname: string,
  search = '',
  hash = ''
): ParsedRoute {
  let language: AppLanguage | null = null;
  let viewMode: AppViewMode | null = null;
  let projectId: string | null = null;
  let productId: string | null = null;
  let blogSlug: string | null = null;
  let isExplicitRoute = false;

  // Query param ?lang=fa|en
  if (search) {
    try {
      const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
      const qLang = params.get('lang')?.toLowerCase();
      if (qLang === 'fa' || qLang === 'en') {
        language = qLang;
      }
    } catch {
      // Ignore malformed query string
    }
  }

  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments[0]?.toLowerCase() === 'fa' || segments[0]?.toLowerCase() === 'en') {
    language = segments[0].toLowerCase() as AppLanguage;
    segments.shift();
  }

  const first = segments[0]?.toLowerCase() ?? '';
  const second = segments[1] ?? '';

  if (first === 'classic' || first === '2d') {
    viewMode = '2D';
    isExplicitRoute = true;
  } else if (first === 'space' || first === '3d') {
    viewMode = '3D';
    isExplicitRoute = true;
  } else if (first === 'shop' || first === 'store') {
    viewMode = 'STORE';
    isExplicitRoute = true;
  } else if (first === 'project' || first === 'projects') {
    const slug = second ? safeDecodeSlug(second) : null;
    if (slug) {
      projectId = slug;
      isExplicitRoute = true;
    } else {
      viewMode = '2D';
      isExplicitRoute = true;
    }
  } else if (first === 'product' || first === 'products') {
    viewMode = 'STORE';
    isExplicitRoute = true;
    const slug = second ? safeDecodeSlug(second) : null;
    if (slug) {
      productId = slug;
    }
  } else if (first === 'blog' || first === 'journal') {
    viewMode = 'BLOG';
    isExplicitRoute = true;
    const slug = second ? safeDecodeSlug(second) : null;
    if (slug) {
      blogSlug = slug;
    }
  }

  const cleanHash = hash.toLowerCase();
  if (
    !viewMode &&
    (cleanHash === '#store' ||
      cleanHash === '#shop' ||
      cleanHash === '#/store' ||
      cleanHash === '#/shop')
  ) {
    viewMode = 'STORE';
    isExplicitRoute = true;
  } else if (!viewMode && (cleanHash === '#blog' || cleanHash === '#/blog')) {
    viewMode = 'BLOG';
    isExplicitRoute = true;
  }

  return {
    viewMode,
    language,
    projectId,
    productId,
    blogSlug,
    isExplicitRoute,
  };
}

const KNOWN_SINGLE_SEGMENTS = new Set([
  'classic',
  '2d',
  'space',
  '3d',
  'shop',
  'store',
  'blog',
  'journal',
  'project',
  'projects',
  'product',
  'products',
]);

const KNOWN_SLUG_PARENTS = new Set([
  'project',
  'projects',
  'product',
  'products',
  'blog',
  'journal',
]);

export function isUnknownAppRoute(pathname: string): boolean {
  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments[0]?.toLowerCase() === 'fa' || segments[0]?.toLowerCase() === 'en') {
    segments.shift();
  }

  if (segments.length === 0) return false;
  const first = segments[0].toLowerCase();
  if (segments.length === 1) {
    return !KNOWN_SINGLE_SEGMENTS.has(first);
  }
  if (segments.length === 2 && KNOWN_SLUG_PARENTS.has(first)) {
    return safeDecodeSlug(segments[1]) === null;
  }
  return true;
}

export function buildAppUrl(input: RouteBuildInput): string {
  const prefix = input.language === 'fa' ? '/fa' : '';
  let path = '';

  if (input.productId && SAFE_SLUG_RE.test(input.productId)) {
    path = `${prefix}/product/${encodeURIComponent(input.productId)}`;
  } else if (input.projectId && SAFE_SLUG_RE.test(input.projectId)) {
    path = `${prefix}/project/${encodeURIComponent(input.projectId)}`;
  } else if (input.viewMode === 'BLOG') {
    path =
      input.blogSlug && SAFE_SLUG_RE.test(input.blogSlug)
        ? `${prefix}/blog/${encodeURIComponent(input.blogSlug)}`
        : `${prefix}/blog`;
  } else if (input.viewMode === 'STORE') {
    path = `${prefix}/shop`;
  } else if (input.viewMode === '2D') {
    path = `${prefix}/classic`;
  } else {
    path = prefix || '/';
  }

  const lowerHash = (input.hash || '').toLowerCase();
  const isSectionView = input.viewMode === '2D' || input.viewMode === '3D';
  const keepHash =
    input.hash &&
    input.hash.startsWith('#') &&
    (lowerHash === '#admin' ||
      (isSectionView &&
        !['#store', '#shop', '#/store', '#/shop', '#blog', '#/blog'].includes(
          lowerHash
        )))
      ? input.hash
      : '';

  return `${path}${keepHash}`;
}

export function buildCanonicalUrl(origin: string, input: RouteBuildInput): string {
  const base = origin.replace(/\/+$/, '');
  const path = buildAppUrl({ ...input, hash: '' });
  return `${base}${path}`;
}
