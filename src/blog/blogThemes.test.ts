import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOG_THEMES,
  BLOG_THEME_IDS,
  BLOG_THEME_LIST,
  DEFAULT_BLOG_THEME,
  resolveBlogTheme,
} from './blogThemes';

test('BLOG_THEME_LIST exposes 8 unique, fully populated blog themes', () => {
  assert.equal(BLOG_THEME_IDS.length, 8);
  assert.equal(BLOG_THEME_LIST.length, 8);
  const seen = new Set<string>();
  for (const theme of BLOG_THEME_LIST) {
    assert.ok(!seen.has(theme.id), `duplicate theme id: ${theme.id}`);
    seen.add(theme.id);
    assert.ok(theme.nameFa.length > 0);
    assert.ok(theme.nameEn.length > 0);
    assert.equal(theme.previewSwatches.length, 3);
    assert.ok(theme.pageBgClass.includes('dark:'));
    assert.ok(theme.heroCardClass.length > 0);
    assert.ok(theme.mediaCardClass.length > 0);
  }
});

test('resolveBlogTheme falls back to default on unknown or invalid input', () => {
  assert.equal(resolveBlogTheme('sunset-lofi').id, 'sunset-lofi');
  assert.equal(resolveBlogTheme('cyber-synth').id, 'cyber-synth');
  assert.equal(resolveBlogTheme('nonexistent').id, DEFAULT_BLOG_THEME);
  assert.equal(resolveBlogTheme(null).id, DEFAULT_BLOG_THEME);
  assert.equal(resolveBlogTheme(undefined).id, DEFAULT_BLOG_THEME);
  assert.equal(BLOG_THEMES[DEFAULT_BLOG_THEME].id, DEFAULT_BLOG_THEME);
});
