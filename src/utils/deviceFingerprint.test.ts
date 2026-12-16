import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearGuestQuotaInBrowser,
  getOrComputeDeviceFingerprint,
  isGuestQuotaUsedInBrowser,
  markGuestQuotaUsedInBrowser,
} from './deviceFingerprint';

test('deviceFingerprint functions execute safely in Node/SSR environment', () => {
  assert.equal(isGuestQuotaUsedInBrowser(), false);
  assert.equal(typeof getOrComputeDeviceFingerprint(), 'string');
  assert.ok(getOrComputeDeviceFingerprint().length > 0);

  // Calling mark and clear should not throw
  markGuestQuotaUsedInBrowser();
  clearGuestQuotaInBrowser();
});

test('deviceFingerprint respects mock localStorage in browser-like environments', () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };

  // Mock global window & localStorage
  const originalWindow = (globalThis as unknown as { window?: unknown }).window;
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: mockLocalStorage,
    document: { cookie: '' },
    screen: { width: 1920, height: 1080, colorDepth: 24 },
  };

  try {
    assert.equal(isGuestQuotaUsedInBrowser(), false);
    markGuestQuotaUsedInBrowser();
    assert.equal(isGuestQuotaUsedInBrowser(), true);
    clearGuestQuotaInBrowser();
    assert.equal(isGuestQuotaUsedInBrowser(), false);

    const fp = getOrComputeDeviceFingerprint();
    assert.ok(fp.startsWith('pv_dev_'));
    const fpCached = getOrComputeDeviceFingerprint();
    assert.equal(fp, fpCached);
  } finally {
    if (originalWindow !== undefined) {
      (globalThis as unknown as { window: unknown }).window = originalWindow;
    } else {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  }
});
