import assert from 'node:assert/strict';
import test from 'node:test';
import { computeLightReadout } from './silkHeroEngine.ts';

test('computeLightReadout computes resting light (0.7, 0.45) as Upper right at 46 degrees', () => {
  const res = computeLightReadout(0.7, 0.45);
  assert.equal(res.from, 'Upper right');
  assert.equal(res.elevationDeg, 46);
  assert.equal(res.ariaValueText, 'Upper right, elevation 46 degrees');
  assert.ok(res.bearingDeg >= 0 && res.bearingDeg <= 359);
});

test('computeLightReadout returns Overhead within 0.12 of center and snaps all 8 compass sectors', () => {
  const center = computeLightReadout(0.05, -0.05);
  assert.equal(center.from, 'Overhead');
  assert.ok(center.elevationDeg >= 85);

  assert.equal(computeLightReadout(0, 0.6).from, 'Top');
  assert.equal(computeLightReadout(0.6, 0.6).from, 'Upper right');
  assert.equal(computeLightReadout(0.6, 0).from, 'Right');
  assert.equal(computeLightReadout(0.6, -0.6).from, 'Lower right');
  assert.equal(computeLightReadout(0, -0.6).from, 'Bottom');
  assert.equal(computeLightReadout(-0.6, -0.6).from, 'Lower left');
  assert.equal(computeLightReadout(-0.6, 0).from, 'Left');
  assert.equal(computeLightReadout(-0.6, 0.6).from, 'Upper left');
});
