import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLiquidRippleDiameter,
  isEligibleLiquidButton,
  resolveLiquidWaveMode,
  type LiquidButtonElementLike,
} from './globalLiquidButtons.ts';

function makeMockEl(overrides: Partial<{
  tagName: string;
  attrs: Record<string, string>;
  classes: string[];
  insideHeading: boolean;
}> = {}): LiquidButtonElementLike {
  const attrs = overrides.attrs ?? {};
  const classes = new Set(overrides.classes ?? []);
  return {
    tagName: overrides.tagName ?? 'BUTTON',
    hasAttribute: (name) => Object.prototype.hasOwnProperty.call(attrs, name),
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    classList: { contains: (cls) => classes.has(cls) },
    closest: (sel) =>
      overrides.insideHeading && sel.includes('h1') ? {} : null,
  };
}

describe('globalLiquidButtons eligibility', () => {
  it('accepts normal pill, icon, action buttons, and select controls', () => {
    assert.equal(
      isEligibleLiquidButton(makeMockEl({ classes: ['lg-pill-btn'] }), {
        width: 120,
        height: 40,
      }),
      true
    );
    assert.equal(
      isEligibleLiquidButton(makeMockEl({ classes: ['lg-item'] }), {
        width: 28,
        height: 28,
      }),
      true
    );
    assert.equal(
      isEligibleLiquidButton(
        makeMockEl({ tagName: 'SELECT', classes: ['lg-select--adaptive'] }),
        { width: 160, height: 38 }
      ),
      true
    );
  });

  it('rejects disabled, opted-out, or nav-handled buttons', () => {
    assert.equal(
      isEligibleLiquidButton(makeMockEl({ attrs: { disabled: '' } }), {
        width: 100,
        height: 36,
      }),
      false
    );
    assert.equal(
      isEligibleLiquidButton(
        makeMockEl({ attrs: { 'aria-disabled': 'true' } }),
        { width: 100, height: 36 }
      ),
      false
    );
    assert.equal(
      isEligibleLiquidButton(
        makeMockEl({ attrs: { 'data-liquid-nav': 'true' } }),
        { width: 100, height: 36 }
      ),
      false
    );
    assert.equal(
      isEligibleLiquidButton(
        makeMockEl({ attrs: { 'data-no-liquid': 'true' } }),
        { width: 100, height: 36 }
      ),
      false
    );
  });

  it('rejects tiny stepper dots, full-card tiles, and plain heading text buttons', () => {
    assert.equal(
      isEligibleLiquidButton(makeMockEl(), { width: 10, height: 10 }),
      false
    );
    assert.equal(
      isEligibleLiquidButton(makeMockEl({ classes: ['lg-tile'] }), {
        width: 360,
        height: 150,
      }),
      false
    );
    assert.equal(
      isEligibleLiquidButton(makeMockEl({ insideHeading: true }), {
        width: 240,
        height: 32,
      }),
      false
    );
  });

  it('computes proportional ripple diameters and wave modes safely', () => {
    assert.equal(computeLiquidRippleDiameter({ width: 32, height: 32 }), 44);
    assert.equal(computeLiquidRippleDiameter({ width: 180, height: 42 }), 166);
    assert.equal(computeLiquidRippleDiameter({ width: 600, height: 48 }), 340);
    assert.equal(computeLiquidRippleDiameter({ width: Number.NaN, height: 40 }), 78);

    assert.equal(
      resolveLiquidWaveMode(makeMockEl({ tagName: 'SELECT' }), {
        width: 160,
        height: 38,
      }),
      'compact'
    );
    assert.equal(
      resolveLiquidWaveMode(makeMockEl({ tagName: 'BUTTON' }), {
        width: 36,
        height: 36,
      }),
      'compact'
    );
    assert.equal(
      resolveLiquidWaveMode(makeMockEl({ tagName: 'BUTTON' }), {
        width: 44,
        height: 32,
      }),
      'full'
    );
    assert.equal(
      resolveLiquidWaveMode(makeMockEl({ tagName: 'BUTTON' }), {
        width: 140,
        height: 40,
      }),
      'full'
    );
  });
});
