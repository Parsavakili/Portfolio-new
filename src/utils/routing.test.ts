import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAppUrl, buildCanonicalUrl, parseAppRoute } from './routing';

test('parseAppRoute parses root, classic, shop, project, product, and language prefixes', () => {
  assert.deepEqual(parseAppRoute('/'), {
    viewMode: null,
    language: null,
    projectId: null,
    productId: null,
    isExplicitRoute: false,
  });

  assert.deepEqual(parseAppRoute('/classic'), {
    viewMode: '2D',
    language: null,
    projectId: null,
    productId: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/fa/shop'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/project/miniccs'), {
    viewMode: null,
    language: null,
    projectId: 'miniccs',
    productId: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/fa/product/prod-miniccs'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: 'prod-miniccs',
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/', '?lang=fa', '#shop'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: null,
    isExplicitRoute: true,
  });
});

test('parseAppRoute rejects unsafe slug characters', () => {
  const parsed = parseAppRoute('/project/..%2Fetc%2Fpasswd');
  assert.equal(parsed.projectId, null);
});

test('buildAppUrl builds clean paths and preserves #admin hash only', () => {
  assert.equal(buildAppUrl({ viewMode: '3D', language: 'en' }), '/');
  assert.equal(buildAppUrl({ viewMode: '3D', language: 'fa' }), '/fa');
  assert.equal(buildAppUrl({ viewMode: '2D', language: 'en' }), '/classic');
  assert.equal(buildAppUrl({ viewMode: 'STORE', language: 'fa' }), '/fa/shop');
  assert.equal(
    buildAppUrl({ viewMode: '2D', language: 'en', projectId: 'miniccs' }),
    '/project/miniccs'
  );
  assert.equal(
    buildAppUrl({ viewMode: 'STORE', language: 'en', productId: 'prod-1', hash: '#shop' }),
    '/product/prod-1'
  );
  assert.equal(
    buildAppUrl({ viewMode: '2D', language: 'en', hash: '#admin' }),
    '/classic#admin'
  );
});

test('buildCanonicalUrl strips hashes and joins origin cleanly', () => {
  assert.equal(
    buildCanonicalUrl('https://parsavakili.ir/', {
      viewMode: 'STORE',
      language: 'en',
      hash: '#admin',
    }),
    'https://parsavakili.ir/shop'
  );
});
