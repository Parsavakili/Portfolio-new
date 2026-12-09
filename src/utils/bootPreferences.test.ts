import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LANGUAGE_STORAGE_KEY,
  SETTINGS_CACHE_KEY,
  THEME_STORAGE_KEY,
  resolveInitialLanguage,
  resolveInitialTheme,
} from './bootPreferences';

function store(entries: Record<string, string>) {
  return (key: string) => entries[key] ?? null;
}

test('saved settings beat a stale per-browser theme (the "reverts on reload" bug)', () => {
  // Admin saved light, but this browser remembered dark from an older session.
  const read = store({
    [SETTINGS_CACHE_KEY]: JSON.stringify({ defaultTheme: 'light' }),
    [THEME_STORAGE_KEY]: 'dark',
  });
  assert.equal(resolveInitialTheme(read, 'dark'), 'light');
});

test('remembered theme is used when no saved settings exist yet', () => {
  const read = store({ [THEME_STORAGE_KEY]: 'light' });
  assert.equal(resolveInitialTheme(read, 'dark'), 'light');
});

test('falls back to the provided default when nothing is stored', () => {
  assert.equal(resolveInitialTheme(store({}), 'light'), 'light');
  assert.equal(resolveInitialTheme(store({}), undefined), 'dark');
  assert.equal(resolveInitialTheme(null, 'light'), 'light');
});

test('garbage in storage never throws and never wins', () => {
  assert.equal(resolveInitialTheme(store({ [SETTINGS_CACHE_KEY]: 'not json' }), 'dark'), 'dark');
  assert.equal(
    resolveInitialTheme(
      store({ [SETTINGS_CACHE_KEY]: JSON.stringify({ defaultTheme: 'neon' }) }),
      'dark'
    ),
    'dark'
  );
  // A throwing storage accessor (restricted iframe) must not break boot.
  const throwing = () => {
    throw new Error('SecurityError');
  };
  assert.equal(resolveInitialTheme(throwing, 'light'), 'light');
});

test('language follows the same precedence and validates the value', () => {
  const read = store({
    [SETTINGS_CACHE_KEY]: JSON.stringify({ defaultLanguage: 'fa' }),
    [LANGUAGE_STORAGE_KEY]: 'en',
  });
  assert.equal(resolveInitialLanguage(read, 'fa'), 'en');
  assert.equal(resolveInitialLanguage(store({}), 'fa'), 'fa');
  assert.equal(resolveInitialLanguage(store({}), 'fr'), 'en');
  assert.equal(resolveInitialLanguage(null, 'fa'), 'fa');
});
