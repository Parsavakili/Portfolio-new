import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAGMA_BRAND_EN,
  MAGMA_BRAND_FA,
  MAGMA_EMBER_ACCENT,
  MAGMA_LOGO_SRC,
  resolveMagmaAssistantName,
} from './MagmaMascot';
import { DEFAULT_SITE_SETTINGS } from '../../store/useSiteSettingsStore';

test('Magma AI brand resolver upgrades legacy defaults while respecting custom admin names', () => {
  assert.equal(resolveMagmaAssistantName(undefined, true), MAGMA_BRAND_FA);
  assert.equal(resolveMagmaAssistantName('', false), MAGMA_BRAND_EN);
  assert.equal(resolveMagmaAssistantName('دستیار هوشمند پارسا', true), MAGMA_BRAND_FA);
  assert.equal(resolveMagmaAssistantName("Parsa's AI Assistant", false), MAGMA_BRAND_EN);
  assert.equal(resolveMagmaAssistantName('آزمایشگاه اختصاصی', true), 'آزمایشگاه اختصاصی');
  assert.equal(resolveMagmaAssistantName('Custom Lab AI', false), 'Custom Lab AI');
});

test('DEFAULT_SITE_SETTINGS configures Magma AI identity, official logo, and Ember Coral accent', () => {
  assert.equal(DEFAULT_SITE_SETTINGS.aiAssistantNameFa, 'ماگما AI');
  assert.equal(DEFAULT_SITE_SETTINGS.aiAssistantNameEn, 'Magma AI');
  assert.equal(DEFAULT_SITE_SETTINGS.aiAccentColor, MAGMA_EMBER_ACCENT);
  assert.equal(DEFAULT_SITE_SETTINGS.aiPlaceholderFa, 'پیامتان را بنویسید...');
  assert.equal(MAGMA_LOGO_SRC, '/assets/aistudio/1797505524398_a2aa6a35.jpg');
});
