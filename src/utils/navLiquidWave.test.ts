import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NAV_LIQUID_DURATION_MS,
  computeLiquidWaveFrame,
  computeRelativeClickPoint,
  splitLabelForLiquidWave,
} from './navLiquidWave.ts';

describe('navLiquidWave utilities', () => {
  it('centers click point on keyboard activation or empty rect', () => {
    assert.deepEqual(
      computeRelativeClickPoint(0, 0, { left: 100, top: 20, width: 120, height: 32 }),
      { xPercent: 50, yPercent: 50 }
    );
    assert.deepEqual(
      computeRelativeClickPoint(140, 36, { left: 100, top: 20, width: 0, height: 32 }),
      { xPercent: 50, yPercent: 50 }
    );
  });

  it('computes and clamps relative click coordinates inside button bounds', () => {
    assert.deepEqual(
      computeRelativeClickPoint(130, 36, { left: 100, top: 20, width: 120, height: 32 }),
      { xPercent: 25, yPercent: 50 }
    );
    assert.deepEqual(
      computeRelativeClickPoint(500, -10, { left: 100, top: 20, width: 120, height: 32 }),
      { xPercent: 96, yPercent: 10 }
    );
  });

  it('splits labels strictly on whitespace words without splitting Persian glyphs', () => {
    assert.deepEqual(splitLabelForLiquidWave('مهارت‌ها و تحصیلات'), [
      'مهارت‌ها',
      'و',
      'تحصیلات',
    ]);
    assert.deepEqual(splitLabelForLiquidWave('Skills & Edu'), [
      'Skills',
      '&',
      'Edu',
    ]);
    assert.deepEqual(splitLabelForLiquidWave('پروژه‌ها'), ['پروژه‌ها']);
  });

  it('evaluates zero SVG displacement at endpoints and smooth traveling wave peak mid-animation', () => {
    const start = computeLiquidWaveFrame(0);
    const end = computeLiquidWaveFrame(1);
    assert.equal(start.displacementScale, 0);
    assert.equal(start.offsetX, 0);
    assert.equal(end.displacementScale, 0);
    assert.equal(end.offsetX, 0);

    const early = computeLiquidWaveFrame(0.18);
    const later = computeLiquidWaveFrame(0.55);
    assert.ok(early.displacementScale > 10, `expected wave > 10, got ${early.displacementScale}`);
    assert.ok(early.displacementScale <= 25);
    assert.ok(later.offsetX > early.offsetX, 'expected traveling wave phase to advance');
    assert.ok(NAV_LIQUID_DURATION_MS >= 700);
  });
});
