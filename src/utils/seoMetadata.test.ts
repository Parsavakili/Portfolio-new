import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlternateHreflangUrls,
  buildRouteJsonLd,
} from './seoMetadata';

test('buildAlternateHreflangUrls emits reciprocal en, fa, and x-default alternates', () => {
  const alts = buildAlternateHreflangUrls('https://parsavakili.ir', {
    viewMode: 'STORE',
    language: 'fa',
  });
  assert.deepEqual(alts, [
    { hreflang: 'en', href: 'https://parsavakili.ir/shop' },
    { hreflang: 'fa', href: 'https://parsavakili.ir/fa/shop' },
    { hreflang: 'x-default', href: 'https://parsavakili.ir/shop' },
  ]);

  const classicAlts = buildAlternateHreflangUrls('https://parsavakili.ir/', {
    viewMode: '2D',
    language: 'en',
  });
  assert.deepEqual(classicAlts, [
    { hreflang: 'en', href: 'https://parsavakili.ir/classic' },
    { hreflang: 'fa', href: 'https://parsavakili.ir/fa/classic' },
    { hreflang: 'x-default', href: 'https://parsavakili.ir/classic' },
  ]);
});

test('buildRouteJsonLd produces valid Store, Product Offer, and BreadcrumbList schemas', () => {
  const payload = buildRouteJsonLd({
    origin: 'https://parsavakili.ir',
    canonicalUrl: 'https://parsavakili.ir/fa/product/miniccs-pro',
    language: 'fa',
    viewMode: 'STORE',
    siteName: 'پارسا وکیلی',
    description: 'فروشگاه سخت‌افزار و ماژول‌های مهندسی',
    product: {
      id: 'miniccs-pro',
      sku: 'PV-MINICCS-01',
      title: 'برد MiniCCS',
      subtitle: 'آنالایزر CAN خودرویی',
      priceToman: 2_400_000,
      priceUsd: 42,
      currency: 'TOMAN',
      stockCount: 5,
    },
  });

  assert.equal(payload['@context'], 'https://schema.org');
  const graph = payload['@graph'] as Array<Record<string, unknown>>;
  assert.ok(graph.some((n) => n['@type'] === 'WebSite'));
  assert.ok(graph.some((n) => n['@type'] === 'Store'));

  const productNode = graph.find((n) => n['@type'] === 'Product') as Record<
    string,
    unknown
  >;
  assert.ok(productNode);
  assert.equal(productNode.sku, 'PV-MINICCS-01');
  const offer = productNode.offers as Record<string, unknown>;
  assert.equal(offer.priceCurrency, 'IRR');
  assert.equal(offer.price, 24_000_000);
  assert.equal(offer.availability, 'https://schema.org/InStock');

  const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList') as {
    itemListElement: Array<{ position: number }>;
  };
  assert.equal(crumbs.itemListElement.length, 3);
  assert.equal(crumbs.itemListElement[2].position, 3);
});
