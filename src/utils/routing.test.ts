import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAppUrl,
  buildCanonicalUrl,
  isUnknownAppRoute,
  parseAppRoute,
} from './routing';

test('parseAppRoute parses root, classic, shop, blog, project, product, and language prefixes', () => {
  assert.deepEqual(parseAppRoute('/'), {
    viewMode: null,
    language: null,
    projectId: null,
    productId: null,
    blogSlug: null,
    isExplicitRoute: false,
  });

  assert.deepEqual(parseAppRoute('/classic'), {
    viewMode: '2D',
    language: null,
    projectId: null,
    productId: null,
    blogSlug: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/fa/shop'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: null,
    blogSlug: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/fa/blog/my-first-post'), {
    viewMode: 'BLOG',
    language: 'fa',
    projectId: null,
    productId: null,
    blogSlug: 'my-first-post',
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/project/miniccs'), {
    viewMode: null,
    language: null,
    projectId: 'miniccs',
    productId: null,
    blogSlug: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/fa/product/prod-miniccs'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: 'prod-miniccs',
    blogSlug: null,
    isExplicitRoute: true,
  });

  assert.deepEqual(parseAppRoute('/', '?lang=fa', '#shop'), {
    viewMode: 'STORE',
    language: 'fa',
    projectId: null,
    productId: null,
    blogSlug: null,
    isExplicitRoute: true,
  });
});

test('parseAppRoute rejects unsafe slug characters', () => {
  const parsed = parseAppRoute('/project/..%2Fetc%2Fpasswd');
  assert.equal(parsed.projectId, null);
  const parsedBlog = parseAppRoute('/blog/..%2Fsecret');
  assert.equal(parsedBlog.blogSlug, null);
});

test('isUnknownAppRoute accurately classifies known routes vs 404 paths', () => {
  assert.equal(isUnknownAppRoute('/'), false);
  assert.equal(isUnknownAppRoute('/fa'), false);
  assert.equal(isUnknownAppRoute('/classic'), false);
  assert.equal(isUnknownAppRoute('/fa/shop'), false);
  assert.equal(isUnknownAppRoute('/blog/hello-everyone'), false);
  assert.equal(isUnknownAppRoute('/fa/project/miniccs'), false);
  assert.equal(isUnknownAppRoute('/product/miniccs'), false);
  assert.equal(isUnknownAppRoute('/qa-404-not-found-test'), true);
  assert.equal(isUnknownAppRoute('/fa/qa-404-not-found-test'), true);
  assert.equal(isUnknownAppRoute('/classic/extra-segment'), true);
  assert.equal(isUnknownAppRoute('/blog/..%2Fbad'), true);
});

test('buildAppUrl builds clean paths, strips section hashes on STORE/BLOG, and preserves #admin', () => {
  assert.equal(buildAppUrl({ viewMode: '3D', language: 'en' }), '/');
  assert.equal(buildAppUrl({ viewMode: '3D', language: 'fa' }), '/fa');
  assert.equal(buildAppUrl({ viewMode: '2D', language: 'en' }), '/classic');
  assert.equal(buildAppUrl({ viewMode: 'STORE', language: 'fa' }), '/fa/shop');
  assert.equal(buildAppUrl({ viewMode: 'STORE', language: 'en', hash: '#projects' }), '/shop');
  assert.equal(buildAppUrl({ viewMode: 'BLOG', language: 'fa', hash: '#contact' }), '/fa/blog');
  assert.equal(buildAppUrl({ viewMode: 'BLOG', language: 'fa' }), '/fa/blog');
  assert.equal(
    buildAppUrl({ viewMode: 'BLOG', language: 'en', blogSlug: 'stm32-can-guide' }),
    '/blog/stm32-can-guide'
  );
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
  assert.equal(
    buildAppUrl({ viewMode: 'STORE', language: 'en', hash: '#admin' }),
    '/shop#admin'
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
