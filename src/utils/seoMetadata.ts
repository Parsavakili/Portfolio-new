import { buildCanonicalUrl, type RouteBuildInput } from './routing';

export interface HreflangAlternate {
  hreflang: 'en' | 'fa' | 'x-default';
  href: string;
}

/**
 * Computes reciprocal EN, FA, and x-default hreflang alternate URLs for any route.
 * Every bilingual page points to both language variants plus x-default -> English canonical.
 */
export function buildAlternateHreflangUrls(
  origin: string,
  state: RouteBuildInput
): HreflangAlternate[] {
  const enHref = buildCanonicalUrl(origin, { ...state, language: 'en' });
  const faHref = buildCanonicalUrl(origin, { ...state, language: 'fa' });
  return [
    { hreflang: 'en', href: enHref },
    { hreflang: 'fa', href: faHref },
    { hreflang: 'x-default', href: enHref },
  ];
}

export interface RouteJsonLdInput {
  origin: string;
  canonicalUrl: string;
  language: 'en' | 'fa';
  viewMode: '3D' | '2D' | 'STORE' | 'BLOG';
  siteName: string;
  description: string;
  product?: {
    id: string;
    sku: string;
    title: string;
    subtitle: string;
    imageUrl?: string;
    priceToman: number;
    priceUsd: number;
    currency: 'TOMAN' | 'USD';
    stockCount: number;
  } | null;
  project?: {
    id: string;
    title: string;
    summary: string;
    organization?: string;
    year?: string;
    imageUrl?: string;
  } | null;
}

/**
 * Generates clean, valid Schema.org JSON-LD matching visible route content
 * (WebSite + BreadcrumbList + Store / Product / CreativeWork).
 */
export function buildRouteJsonLd(input: RouteJsonLdInput): Record<string, unknown> {
  const cleanOrigin = input.origin.replace(/\/+$/, '');
  const isFa = input.language === 'fa';
  const homeUrl = buildCanonicalUrl(cleanOrigin, {
    viewMode: '3D',
    language: input.language,
  });
  const storeUrl = buildCanonicalUrl(cleanOrigin, {
    viewMode: 'STORE',
    language: input.language,
  });

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'WebSite',
      '@id': `${cleanOrigin}/#website`,
      name: input.siteName,
      url: cleanOrigin,
      description: input.description,
      inLanguage: ['en', 'fa'],
    },
  ];

  const breadcrumbs: Array<Record<string, unknown>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: isFa ? 'خانه' : 'Home',
      item: homeUrl,
    },
  ];

  if (input.viewMode === 'STORE') {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: isFa ? 'فروشگاه سخت‌افزار' : 'Hardware Store',
      item: storeUrl,
    });
    graph.push({
      '@type': 'Store',
      '@id': `${storeUrl}#store`,
      name: isFa ? `فروشگاه سخت‌افزار ${input.siteName}` : `${input.siteName} Hardware Store`,
      url: storeUrl,
      description: input.description,
      currenciesAccepted: 'IRR, USD',
    });
  } else if (input.viewMode === 'BLOG') {
    const blogUrl = buildCanonicalUrl(cleanOrigin, {
      viewMode: 'BLOG',
      language: input.language,
    });
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: isFa ? 'وبلاگ و رسانه' : 'Blog & Media',
      item: blogUrl,
    });
    graph.push({
      '@type': 'Blog',
      '@id': `${blogUrl}#blog`,
      name: isFa ? `وبلاگ ${input.siteName}` : `${input.siteName} Blog`,
      url: blogUrl,
      description: input.description,
      inLanguage: ['en', 'fa'],
    });
  } else if (input.viewMode === '2D') {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 2,
      name: isFa ? 'نمای کلاسیک' : 'Classic Portfolio',
      item: buildCanonicalUrl(cleanOrigin, {
        viewMode: '2D',
        language: input.language,
      }),
    });
  }

  if (input.product) {
    const p = input.product;
    const isUsd = p.currency === 'USD';
    const price = isUsd ? p.priceUsd : p.priceToman * 10; // ISO 4217 IRR (Rials) for Toman
    const priceCurrency = isUsd ? 'USD' : 'IRR';
    breadcrumbs.push({
      '@type': 'ListItem',
      position: breadcrumbs.length + 1,
      name: p.title,
      item: input.canonicalUrl,
    });
    graph.push({
      '@type': 'Product',
      name: p.title,
      description: p.subtitle,
      sku: p.sku,
      url: input.canonicalUrl,
      ...(p.imageUrl ? { image: p.imageUrl } : {}),
      offers: {
        '@type': 'Offer',
        url: input.canonicalUrl,
        priceCurrency,
        price: Number.isFinite(price) ? price : 0,
        availability:
          p.stockCount > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
      },
    });
  } else if (input.project) {
    const proj = input.project;
    breadcrumbs.push({
      '@type': 'ListItem',
      position: breadcrumbs.length + 1,
      name: proj.title,
      item: input.canonicalUrl,
    });
    graph.push({
      '@type': 'CreativeWork',
      name: proj.title,
      description: proj.summary,
      url: input.canonicalUrl,
      inLanguage: input.language,
      ...(proj.year ? { datePublished: proj.year } : {}),
      ...(proj.imageUrl ? { image: proj.imageUrl } : {}),
      author: {
        '@type': 'Person',
        name: input.siteName,
      },
    });
  }

  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
