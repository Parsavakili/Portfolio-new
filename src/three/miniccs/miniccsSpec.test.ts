import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MINICCS_COMPONENTS,
  PCB_SPEC,
  stepExplodeSpring,
  type SpringState,
} from './miniccsSpec.ts';

test('MINICCS V.1 assembly includes all functional board blocks with unique IDs', () => {
  const ids = new Set(MINICCS_COMPONENTS.map((c) => c.id));
  const required = [
    'T1',
    'J1',
    'MCU',
    'U1',
    'U2',
    'U4',
    'U5',
    'U6',
    'U7',
    'Y1',
    'Y2',
    'L1',
    'Di1',
    'Di3',
    'Di4',
    'DS1',
    'LED1',
    'LED2',
    'LED3',
    'DTX',
    'DRX',
    'RCAN',
  ];

  for (const id of required) {
    assert.ok(ids.has(id), `Expected component ${id} in MINICCS_COMPONENTS`);
  }

  assert.equal(ids.size, MINICCS_COMPONENTS.length);
});

test('Public functional labels never leak confidential IC part numbers, serials, or package sizes', () => {
  const forbiddenPatterns = [
    /STM32/i,
    /TJA1042/i,
    /TJA1055/i,
    /CH340/i,
    /CD4066/i,
    /TPS61040/i,
    /PESD1CAN/i,
    /NUP2202/i,
    /NX3225/i,
    /DO214/i,
    /LQFP/i,
    /SOIC/i,
    /SOT-23/i,
    /PLCC/i,
    /0603|0805|1206/,
    /\b\d+\s*mm\b/i,
  ];

  for (const comp of MINICCS_COMPONENTS) {
    const publicText = `${comp.titleEn} ${comp.titleFa} ${comp.roleEn} ${comp.roleFa}`;
    for (const pattern of forbiddenPatterns) {
      assert.ok(
        !pattern.test(publicText),
        `Confidential token matched ${pattern} in component ${comp.id}: ${publicText}`
      );
    }
  }
});

test('Top components explode upward (+Y) and bottom components explode downward (-Y)', () => {
  for (const comp of MINICCS_COMPONENTS) {
    const [, dy] = comp.explodeOffsetMm;
    if (comp.side === 'top') {
      assert.ok(dy > 0, `Top component ${comp.id} must explode +Y (got ${dy})`);
    } else {
      assert.ok(dy < 0, `Bottom component ${comp.id} must explode -Y (got ${dy})`);
    }
    assert.ok(
      Math.abs(comp.zMm) <= PCB_SPEC.widthMm * 0.5,
      `Component ${comp.id} zMm=${comp.zMm} exceeds PCB width`
    );
  }
});

test('stepExplodeSpring pops cleanly to 1.0 on hold and snaps cleanly back to 0.0 on release', () => {
  let state: SpringState = { value: 0, velocity: 0 };

  for (let i = 0; i < 72; i++) {
    state = stepExplodeSpring(state, 1, 185, 16.5, 1 / 60);
  }
  assert.ok(Math.abs(state.value - 1) < 0.01, `Expected settled value ~1, got ${state.value}`);

  for (let i = 0; i < 72; i++) {
    state = stepExplodeSpring(state, 0, 185, 16.5, 1 / 60);
    assert.ok(state.value >= 0, 'Component must never sink below PCB surface (value < 0)');
  }
  assert.equal(state.value, 0);
  assert.equal(state.velocity, 0);
});
