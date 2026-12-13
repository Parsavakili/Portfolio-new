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

  it('evaluates zero SVG displacement at endpoints and smooth wave peak mid-animation', () => {
    assert.equal(computeLiquidWaveFrame(0).displacementScale, 0);
    assert.equal(computeLiquidWaveFrame(1).displacementScale, 0);
    const peak = computeLiquidWaveFrame(0.22);
    assert.ok(peak.displacementScale > 4, `expected wave > 4, got ${peak.displacementScale}`);
    assert.ok(peak.displacementScale <= 14);
    assert.ok(NAV_LIQUID_DURATION_MS >= 600);
  });
});
