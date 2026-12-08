import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SITE_SETTINGS,
  describeSettingsChanges,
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
    glowIntensity: 1.2,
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
  assert.equal(custom.glowIntensity, 1.2);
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

  // Defaults enable all 6 sectors; the visiting order now follows the admin's
  // saved section order (projects first by default), not the old fixed 1..5.
  assert.deepEqual(
    getVisibleSectorIds(DEFAULT_SITE_SETTINGS),
    [0, 2, 1, 4, 3, 5]
  );
});

test('admin-editable shipping, SEO and section-order settings survive sanitization', () => {
  const saved = sanitizeSiteSettings({
    shippingPostToman: 120_000,
    shippingExpressToman: 300_000,
    shippingPostUsd: 6,
    shippingExpressUsd: 12,
    freeShippingThresholdToman: 2_000_000,
    freeShippingThresholdUsd: 40,
    metaTitleEn: 'Custom Title EN',
    metaTitleFa: 'عنوان سفارشی',
    metaDescriptionEn: 'Custom description EN',
    metaDescriptionFa: 'توضیح سفارشی',
    cvFilename: 'Parsa-CV-2026.pdf',
    shopPaymentInstructionsEn: 'Pay then send the receipt.',
    shopPaymentInstructionsFa: 'پس از واریز رسید را بفرستید.',
    sectionOrder: ['contact', 'projects', 'bogus-section', 'projects'],
  });

  assert.equal(saved.shippingPostToman, 120_000);
  assert.equal(saved.shippingExpressToman, 300_000);
  assert.equal(saved.shippingPostUsd, 6);
  assert.equal(saved.shippingExpressUsd, 12);
  assert.equal(saved.freeShippingThresholdToman, 2_000_000);
  assert.equal(saved.freeShippingThresholdUsd, 40);
  assert.equal(saved.metaTitleEn, 'Custom Title EN');
  assert.equal(saved.metaTitleFa, 'عنوان سفارشی');
  assert.equal(saved.metaDescriptionEn, 'Custom description EN');
  assert.equal(saved.cvFilename, 'Parsa-CV-2026.pdf');
  assert.equal(saved.shopPaymentInstructionsEn, 'Pay then send the receipt.');

  // Unknown ids are dropped, duplicates removed, and every section is present.
  assert.deepEqual(saved.sectionOrder.slice(0, 2), ['contact', 'projects']);
  assert.equal(saved.sectionOrder.includes('bogus-section'), false);
  assert.equal(new Set(saved.sectionOrder).size, saved.sectionOrder.length);
  assert.equal(saved.sectionOrder.length, 8);
});

test('out-of-range shipping values are clamped instead of breaking checkout', () => {
  const saved = sanitizeSiteSettings({
    shippingPostToman: -50,
    shippingExpressToman: 999_999_999,
    freeShippingThresholdUsd: Number.NaN,
  });
  assert.equal(saved.shippingPostToman >= 0, true);
  assert.equal(saved.shippingExpressToman <= 5_000_000, true);
  assert.equal(Number.isFinite(saved.freeShippingThresholdUsd), true);
});

test('3D sector visiting order follows the admin section order', () => {
  const base = sanitizeSiteSettings({});

  // Contact first -> sector 5 becomes the first stop after the identity core.
  // Sections missing from the saved order are appended in their natural order.
  assert.deepEqual(
    getVisibleSectorIds({ ...base, sectionOrder: ['contact', 'projects'] }),
    [0, 5, 2, 1, 3, 4]
  );

  // Sector 4 covers certs/workshops/reviews: it lands on its first appearance.
  assert.deepEqual(
    getVisibleSectorIds({
      ...base,
      sectionOrder: ['testimonials', 'workshops', 'projects', 'experience'],
    }),
    [0, 4, 2, 1, 3, 5]
  );

  // Hidden sections are still skipped, whatever the order says.
  assert.deepEqual(
    getVisibleSectorIds({
      ...base,
      showContact: false,
      sectionOrder: ['contact', 'projects', 'experience'],
    }),
    [0, 2, 1, 3, 4]
  );
});

test('project categories are editable, deduped and never left empty', () => {
  const custom = sanitizeSiteSettings({
    projectCategories: [
      { name: 'Hardware', labelEn: 'Hardware', labelFa: 'سخت‌افزار' },
      { name: 'AI & ML', labelEn: 'AI & ML', labelFa: 'هوش مصنوعی' },
      { name: 'hardware', labelEn: 'dup', labelFa: 'تکراری' },
      { name: '', labelEn: 'blank', labelFa: 'خالی' },
    ],
  });
  assert.equal(custom.projectCategories.length, 2);
  assert.deepEqual(
    custom.projectCategories.map((c) => c.name),
    ['Hardware', 'AI & ML']
  );
  assert.equal(custom.projectCategories[1].labelFa, 'هوش مصنوعی');

  // An empty list falls back to the built-in three so the filter never renders empty.
  const emptied = sanitizeSiteSettings({ projectCategories: [] });
  assert.equal(emptied.projectCategories.length, 3);
  assert.equal(emptied.projectCategories[0].name, 'Hardware & Automotive');

  // A label left blank defaults to the key.
  const noLabel = sanitizeSiteSettings({
    projectCategories: [{ name: 'Firmware', labelEn: '', labelFa: '' }],
  });
  assert.equal(noLabel.projectCategories[0].labelEn, 'Firmware');
  assert.equal(noLabel.projectCategories[0].labelFa, 'Firmware');
});

test('optional contact fields accept empty strings instead of snapping to defaults', () => {
  const cleared = sanitizeSiteSettings({
    email: '',
    phone: '',
    phoneDisplay: '',
    locationEn: '',
    locationFa: '',
  });
  assert.equal(cleared.email, '');
  assert.equal(cleared.phone, '');
  assert.equal(cleared.phoneDisplay, '');
  assert.equal(cleared.locationEn, '');
  assert.equal(cleared.locationFa, '');
});

test('social links are normalised to profile URLs instead of being blanked', () => {
  const socials = sanitizeSiteSettings({
    telegram: '@parsa',
    instagram: 'parsa',
    linkedin: 'in/parsa',
    github: 'https://github.com/parsa',
  });
  assert.equal(socials.telegram, 'https://t.me/parsa');
  assert.equal(socials.instagram, 'https://instagram.com/parsa');
  assert.equal(socials.linkedin, 'https://linkedin.com/in/parsa');
  assert.equal(socials.github, 'https://github.com/parsa');

  // Unusable input is kept verbatim (rendered as text), never silently dropped.
  const odd = sanitizeSiteSettings({ telegram: 'not a url at all' });
  assert.equal(odd.telegram, 'not a url at all');
});

test('defaultViewMode accepts the UI vocabulary (2D/3D) as well as the stored one', () => {
  assert.equal(sanitizeSiteSettings({ defaultViewMode: '2D' }).defaultViewMode, 'classic');
  assert.equal(sanitizeSiteSettings({ defaultViewMode: '3D' }).defaultViewMode, 'space');
  assert.equal(
    sanitizeSiteSettings({ defaultViewMode: 'classic' }).defaultViewMode,
    'classic'
  );
  assert.equal(
    sanitizeSiteSettings({ defaultViewMode: 'nonsense' }).defaultViewMode,
    DEFAULT_SITE_SETTINGS.defaultViewMode
  );
});

test('describeSettingsChanges explains every value validation would alter', () => {
  const draft = {
    nameEn: 'New Name',
    telegram: '@parsa',
    defaultViewMode: '2D',
  };
  const changes = describeSettingsChanges(draft, sanitizeSiteSettings(draft));
  const fields = changes.map((c) => c.field);
  assert.ok(fields.includes('telegram'), 'social normalisation must be reported');
  assert.ok(fields.includes('defaultViewMode'), 'view mode coercion must be reported');

  // An unchanged value must not be reported.
  const stable = describeSettingsChanges(
    { nameEn: 'Same' },
    sanitizeSiteSettings({ nameEn: 'Same' })
  );
  assert.equal(stable.length, 0);
});
