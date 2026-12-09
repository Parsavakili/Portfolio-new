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

test('every quality tier still blooms, so the glow slider is never a no-op', () => {
  // Regression guard: 'low' used to return null, which disabled the beat
  // entirely for anyone the FPS watchdog had downgraded.
  const low = computeBloomProfile(1, 'low');
  const medium = computeBloomProfile(1, 'medium');
  const high = computeBloomProfile(1, 'high');
  assert.ok(low && medium && high);
  assert.ok(low.strength > 0);
  assert.ok(low.strength < medium.strength && medium.strength < high.strength);
  // The glow slider must still move the bloom on a downgraded machine.
  const lowDim = computeBloomProfile(0.2, 'low');
  const lowMax = computeBloomProfile(1.5, 'low');
  assert.ok(lowDim && lowMax);
  assert.ok(lowMax.strength >= lowDim.strength * 4);
});

test('strength scales monotonically with the admin glow slider', () => {
  const dim = computeBloomProfile(0.4, 'high');
  const balanced = computeBloomProfile(1, 'high');
  const bright = computeBloomProfile(1.4, 'high');
  assert.ok(dim && balanced && bright);
  assert.ok(dim.strength < balanced.strength);
  assert.ok(balanced.strength < bright.strength);
  // Threshold and radius now track the slider too, so the glow spreads as well
  // as brightens instead of only changing in intensity.
  assert.ok(dim.threshold > balanced.threshold);
  assert.ok(balanced.threshold > bright.threshold);
  assert.ok(dim.radius < bright.radius);
});

test('dragging the glow slider across its range is a visible change', () => {
  // Regression guard for "the slider does nothing". The old sqrt() curve moved
  // strength only 0.188 -> 0.514 with a frozen threshold, which read as flat.
  const min = computeBloomProfile(0.2, 'high');
  const max = computeBloomProfile(1.5, 'high');
  assert.ok(min && max);
  assert.ok(max.strength >= min.strength * 4);
  assert.ok(max.strength - min.strength >= 0.6);
  // The threshold must drop enough to pull noticeably more of the scene in.
  assert.ok(min.threshold - max.threshold >= 0.2);
});

test('bulb emission responds across the whole slider range', () => {
  // Even with the composer bypassed (software WebGL / low tier) the lamp
  // emission is the only visible channel, so its range has to be wide.
  const dim = computeBulbMultiplier(0.2);
  const bright = computeBulbMultiplier(1.5);
  assert.ok(bright / dim >= 4);
});

test('the glow profile is identical everywhere (no desktop/mobile split)', () => {
  // Regression guard: laptops used to get a heavier profile than phones.
  const a = computeBloomProfile(1, 'high');
  const b = computeBloomProfile(1, 'high');
  assert.deepEqual(a, b);
  assert.ok(a);
  // Strength must stay in a cheap range regardless of device class.
  assert.ok(a.strength > 0 && a.strength <= 1.0);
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
  const atMax = computeBloomProfile(1.5, 'high');
  assert.ok(clampedHigh);
  assert.ok(Number.isFinite(clampedHigh.strength));
  // Absurd input must behave exactly like the documented maximum, not explode.
  assert.deepEqual(clampedHigh, atMax);
  assert.ok(clampedHigh.strength <= 1.0);
});

test('bulb multiplier keeps lamps visible at low glow instead of switching them off', () => {
  // Never fully dark: at glow 0 the lamps still read as powered on.
  assert.ok(computeBulbMultiplier(0) > 0.1);
  assert.ok(computeBulbMultiplier(Number.NaN) === computeBulbMultiplier(1));
  // Clamped at the documented maximum rather than growing without bound.
  assert.equal(computeBulbMultiplier(99), computeBulbMultiplier(1.5));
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
