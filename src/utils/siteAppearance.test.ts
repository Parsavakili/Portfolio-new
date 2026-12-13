import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DESIGN_PRESETS,
  FONT_EN_STACKS,
  FONT_FA_STACKS,
  SURFACE_PALETTES,
  computeAppearanceTokens,
  hexToRgbChannels,
} from './siteAppearance';
import {
  DEFAULT_SITE_SETTINGS,
  sanitizeSiteSettings,
} from '../store/useSiteSettingsStore';

test('hexToRgbChannels parses valid hex colors and falls back safely', () => {
  assert.equal(hexToRgbChannels('#00E5FF'), '0 229 255');
  assert.equal(hexToRgbChannels('#10b981'), '16 185 129');
  assert.equal(hexToRgbChannels('not-a-hex', 'FFFFFF'), '255 255 255');
  assert.equal(hexToRgbChannels('#123', '00E5FF'), '0 229 255');
});

test('computeAppearanceTokens derives CSS custom properties and data attributes accurately', () => {
  const tokens = computeAppearanceTokens({
    accentColor: '#f59e0b',
    secondaryAccentColor: '#6366f1',
    surfacePreset: 'deep-emerald',
    fontPresetFa: 'modern-clean',
    fontPresetEn: 'mono-lab',
    fontScale: 1.1,
    borderRadiusStyle: 'sharp',
    glassBlurStrength: 0.6,
    enableLiquidButtonWave: false,
    liquidWaveIntensity: 1.35,
  });

  assert.equal(tokens.cssVars['--accent-primary'], '#F59E0B');
  assert.equal(tokens.cssVars['--accent-rgb'], '245 158 11');
  assert.equal(tokens.cssVars['--accent-secondary'], '#6366F1');
  assert.equal(tokens.cssVars['--accent-secondary-rgb'], '99 102 241');
  assert.equal(tokens.cssVars['--surface-dark-bg'], SURFACE_PALETTES['deep-emerald'].darkBg);
  assert.equal(tokens.cssVars['--font-fa-display'], FONT_FA_STACKS['modern-clean'].display);
  assert.equal(tokens.cssVars['--font-en-heading'], FONT_EN_STACKS['mono-lab'].heading);
  assert.equal(tokens.cssVars['--font-scale'], '110%');
  assert.equal(tokens.cssVars['--glass-blur-scale'], '0.60');
  assert.equal(tokens.cssVars['--liquid-wave-scale'], '1.35');
  assert.equal(tokens.dataAttrs['data-radius-style'], 'sharp');
  assert.equal(tokens.dataAttrs['data-surface-preset'], 'deep-emerald');
  assert.equal(tokens.dataAttrs['data-liquid-wave'], 'off');
});

test('computeAppearanceTokens clamps out-of-range scales and sanitizes invalid hex colors', () => {
  const tokens = computeAppearanceTokens({
    accentColor: 'javascript:alert(1)',
    secondaryAccentColor: '#GGG',
    surfacePreset: 'cyber-slate',
    fontPresetFa: 'tech-iranian',
    fontPresetEn: 'tech-grotesk',
    fontScale: 5.0,
    borderRadiusStyle: 'pill',
    glassBlurStrength: -2,
    enableLiquidButtonWave: true,
    liquidWaveIntensity: 99,
  });

  assert.equal(tokens.cssVars['--accent-primary'], '#00E5FF');
  assert.equal(tokens.cssVars['--accent-secondary'], '#10B981');
  assert.equal(tokens.cssVars['--font-scale'], '115%');
  assert.equal(tokens.cssVars['--glass-blur-scale'], '0.00');
  assert.equal(tokens.cssVars['--liquid-wave-scale'], '1.60');
  assert.equal(tokens.dataAttrs['data-liquid-wave'], 'on');
});

test('every built-in DESIGN_PRESET produces valid sanitized SiteSettings with zero unexpected clamping', () => {
  assert.ok(DESIGN_PRESETS.length >= 4);
  for (const preset of DESIGN_PRESETS) {
    const merged = { ...DEFAULT_SITE_SETTINGS, ...preset.patch };
    const sanitized = sanitizeSiteSettings(merged);
    for (const [k, v] of Object.entries(preset.patch)) {
      assert.deepEqual(
        (sanitized as unknown as Record<string, unknown>)[k],
        v,
        `Preset "${preset.id}" field "${k}" should survive sanitizeSiteSettings intact`
      );
    }
  }
});
