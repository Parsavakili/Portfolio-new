import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOOM_TARGET_MAX_WIDTH,
  computeBloomProfile,
  computeBloomResolution,
  computeBulbMultiplier,
} from './bloomProfile.ts';

test('glow intensity 0 disables the bloom profile', () => {
  assert.equal(computeBloomProfile(0, 'high'), null);
});

test('low quality tier always yields no bloom profile', () => {
  assert.equal(computeBloomProfile(1, 'low'), null);
});

test('strength scales monotonically with the admin glow slider', () => {
  const dim = computeBloomProfile(0.4, 'high');
  const balanced = computeBloomProfile(1, 'high');
  const bright = computeBloomProfile(1.4, 'high');
  assert.ok(dim && balanced && bright);
  assert.ok(dim.strength < balanced.strength);
  assert.ok(balanced.strength < bright.strength);
  // Threshold is intentionally constant so the halo footprint does not change.
  assert.equal(dim.threshold, balanced.threshold);
  assert.equal(balanced.threshold, bright.threshold);
});

test('the glow profile is identical everywhere (no desktop/mobile split)', () => {
  // Regression guard: laptops used to get a heavier profile than phones.
  const a = computeBloomProfile(1, 'high');
  const b = computeBloomProfile(1, 'high');
  assert.deepEqual(a, b);
  assert.ok(a);
  // Strength must stay in a cheap range regardless of device class.
  assert.ok(a.strength > 0 && a.strength <= 0.45);
});

test('medium tier is a gentler bloom than high tier', () => {
  const high = computeBloomProfile(1, 'high');
  const medium = computeBloomProfile(1, 'medium');
  assert.ok(high && medium);
  assert.ok(medium.strength < high.strength);
});

test('out-of-range slider values are clamped instead of exploding the bloom', () => {
  assert.equal(computeBloomProfile(-3, 'high'), null);
  const clampedHigh = computeBloomProfile(99, 'high');
  assert.ok(clampedHigh);
  assert.ok(Number.isFinite(clampedHigh.strength));
  assert.ok(clampedHigh.strength < 0.6);
});

test('bulb multiplier keeps lamps visible at low glow instead of switching them off', () => {
  assert.ok(computeBulbMultiplier(0) >= 0.3);
  assert.ok(computeBulbMultiplier(1) <= 1.05);
  assert.ok(computeBulbMultiplier(99) <= 1.35);
});

test('bloom resolution is capped by a fixed pixel budget on every device', () => {
  const laptop = computeBloomResolution(1440, 900);
  const phone = computeBloomResolution(390, 844);
  const desktop4k = computeBloomResolution(3840, 2160);
  assert.ok(laptop.width <= BLOOM_TARGET_MAX_WIDTH);
  assert.ok(desktop4k.width <= BLOOM_TARGET_MAX_WIDTH);
  // The 4K viewport must not allocate a bloom chain proportional to its width.
  assert.ok(desktop4k.width < 3840 * 0.5);
  assert.ok(phone.width > 0 && phone.height > 0);
});

test('a laptop viewport never allocates more bloom pixels than a phone by a large factor', () => {
  const laptop = computeBloomResolution(1728, 1117);
  const phone = computeBloomResolution(390, 844);
  const laptopPixels = laptop.width * laptop.height;
  const phonePixels = phone.width * phone.height;
  // Guard against the old behaviour where laptop bloom scaled with viewport.
  assert.ok(laptopPixels / phonePixels < 8);
});

test('invalid or detached container sizes fall back to 1px instead of NaN', () => {
  const bad = computeBloomResolution(Number.NaN, 0);
  assert.ok(Number.isFinite(bad.width) && bad.width >= 1);
  assert.ok(Number.isFinite(bad.height) && bad.height >= 1);
});
