import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SITE_SETTINGS,
  sanitizeSiteSettings,
} from './useSiteSettingsStore';
import {
  getVisibleSectorIds,
  isSectorEnabled,
} from '../three/engine/engineBridge';

test('sanitizeSiteSettings preserves all visibility, theme, language, viewMode, accent, and shop fields', () => {
  const custom = sanitizeSiteSettings({
    defaultLanguage: 'fa',
    defaultTheme: 'light',
    defaultViewMode: 'classic',
    accentColor: '#10b981',
    pcbBackgroundIntensity: 0.65,
    starfieldOpacity: 0.4,
    autoOrbitSpeed: 0,
    showOnboardingGuide: false,
    showProjects: false,
    showShop: false,
    showExperience: true,
    showWorkshops: false,
    showSkillsEdu: false,
    showCertifications: false,
    showTestimonials: false,
    showContact: true,
    showCustomSections: false,
    hiddenProjectIds: ['miniccs', 'miniccs', 'invalid id!'],
    shopBankName: 'Mellat Bank',
    shopCardNumber: '6104337811223344',
  });

  assert.equal(custom.defaultLanguage, 'fa');
  assert.equal(custom.defaultTheme, 'light');
  assert.equal(custom.defaultViewMode, 'classic');
  assert.equal(custom.accentColor, '#10B981');
  assert.equal(custom.pcbBackgroundIntensity, 0.65);
  assert.equal(custom.starfieldOpacity, 0.4);
  assert.equal(custom.autoOrbitSpeed, 0);
  assert.equal(custom.showOnboardingGuide, false);
  assert.equal(custom.showProjects, false);
  assert.equal(custom.showShop, false);
  assert.equal(custom.showSkillsEdu, false);
  assert.deepEqual(custom.hiddenProjectIds, ['miniccs']);
  assert.equal(custom.shopBankName, 'Mellat Bank');

  // Sector 00 (About), Sector 01 (Experience), and Sector 05 (Contact) remain enabled;
  // Sector 02 (Projects), Sector 03 (Skills), and Sector 04 (Certs/Workshops/Reviews all false) are disabled
  assert.deepEqual(getVisibleSectorIds(custom), [0, 1, 5]);
  assert.equal(isSectorEnabled(0, custom), true);
  assert.equal(isSectorEnabled(2, custom), false);
  assert.equal(isSectorEnabled(3, custom), false);
  assert.equal(isSectorEnabled(4, custom), false);
  assert.equal(isSectorEnabled(5, custom), true);

  // Enabling just one Sector 04 sub-section re-enables Sector 04
  const withTestimonialsOnly = sanitizeSiteSettings({
    ...custom,
    showTestimonials: true,
  });
  assert.equal(isSectorEnabled(4, withTestimonialsOnly), true);
  assert.deepEqual(getVisibleSectorIds(withTestimonialsOnly), [0, 1, 4, 5]);

  // Defaults enable all 6 sectors
  assert.deepEqual(
    getVisibleSectorIds(DEFAULT_SITE_SETTINGS),
    [0, 1, 2, 3, 4, 5]
  );
});
