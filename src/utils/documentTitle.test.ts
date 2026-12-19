import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { humanizeBlogSlug, resolveAppDocumentTitle } from './documentTitle';

const baseInput = {
  baseTitle: 'Parsa Vakili — Embedded Systems & Automotive Hardware Engineer',
  baseDescription: 'Base EN description',
  profileName: 'Parsa Vakili',
  shopTitle: 'Hardware Store',
  shopSubtitle: 'Buy PCBs and dev boards',
  viewMode: '3D' as const,
  notFoundPath: null,
  selectedProduct: null,
  selectedProject: null,
  selectedBlogSlug: null,
  activeBlogPost: null,
  blogPostsLoaded: false,
};

describe('documentTitle', () => {
  it('resolves EN and FA 404 titles with priority over viewMode', () => {
    const en404 = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: false,
      notFoundPath: '/qa-404-not-found-test',
    });
    assert.equal(en404.title, '404 — Page Not Found | Parsa Vakili');

    const fa404 = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: true,
      profileName: 'پارسا وکیلی',
      notFoundPath: '/fa/qa-404-not-found-test',
    });
    assert.equal(fa404.title, '۴۰۴ — صفحه پیدا نشد | پارسا وکیلی');
    assert.match(fa404.title, /۴۰۴/);
  });

  it('uses active blog post title when loaded and humanized slug while loading', () => {
    const provisionalEn = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: false,
      viewMode: 'BLOG',
      selectedBlogSlug: 'hello-everyone',
      activeBlogPost: null,
      blogPostsLoaded: false,
    });
    assert.equal(provisionalEn.title, 'hello everyone | Blog & Journal');
    assert.equal(humanizeBlogSlug('hello-everyone'), 'hello everyone');

    const loadedEn = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: false,
      viewMode: 'BLOG',
      selectedBlogSlug: 'hello-everyone',
      activeBlogPost: {
        titleEn: 'hello everyone :)',
        titleFa: 'سلام به همگی :)',
        excerptEn: 'Welcome post',
      },
      blogPostsLoaded: true,
    });
    assert.equal(loadedEn.title, 'hello everyone :) | Blog & Journal');
    assert.equal(loadedEn.description, 'Welcome post');

    const loadedFa = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: true,
      profileName: 'پارسا وکیلی',
      viewMode: 'BLOG',
      selectedBlogSlug: 'hello-everyone',
      activeBlogPost: {
        titleEn: 'hello everyone :)',
        titleFa: 'سلام به همگی :)',
        excerptFa: 'پست خوش‌آمدگویی',
      },
      blogPostsLoaded: true,
    });
    assert.equal(loadedFa.title, 'سلام به همگی :) | وبلاگ و گپ‌وگفت');
    assert.equal(loadedFa.description, 'پست خوش‌آمدگویی');
  });

  it('falls back to blog index title when posts are loaded but slug is missing', () => {
    const missing = resolveAppDocumentTitle({
      ...baseInput,
      isRtl: false,
      viewMode: 'BLOG',
      selectedBlogSlug: 'nonexistent-post-qa',
      activeBlogPost: null,
      blogPostsLoaded: true,
    });
    assert.equal(missing.title, 'Blog & Journal | Parsa Vakili');
  });
});
