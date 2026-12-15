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

test('expanded admin controls sanitize enums, numeric bounds, hex colors, and booleans cleanly', () => {
  const custom = sanitizeSiteSettings({
    // Design & Typography
    secondaryAccentColor: '#f59e0b',
    surfacePreset: 'deep-emerald',
    fontPresetFa: 'modern-clean',
    fontPresetEn: 'mono-lab',
    fontScale: 1.1,
    borderRadiusStyle: 'sharp',
    glassBlurStrength: 0.4,
    enableLiquidButtonWave: false,
    liquidWaveIntensity: 1.4,
    enableCardTilt: false,
    showScrollCircuitRail: false,
    showAmbientOrbs: false,
    enable2dBgScene: false,
    enableScrollReveal: false,
    // 3D Solar System & HUD
    planetOrbitSpeed: 1.75,
    sceneExposure: 1.4,
    fogDensityScale: 0.5,
    spaceBgColor: '#020617',
    starDensityScale: 1.25,
    cameraFov: 60,
    enableWheelSectorNav: false,
    showTargetingReticle: false,
    show3dStepper: false,
    hudDefaultPanelOpen: false,
    preferredQualityTier: 'medium',
    // Hero, Nav & Footer
    announcementTone: 'amber',
    announcementLinkUrl: 'https://example.com/news',
    availabilityStatus: 'busy',
    availabilityLabelEn: 'Booked until June',
    availabilityLabelFa: 'تکمیل تا تیر',
    heroTaglineEn: 'Precision Hardware Engineering',
    heroTaglineFa: 'مهندسی دقیق سخت‌افزار',
    heroPrimaryCtaEn: 'See Work',
    heroPrimaryCtaFa: 'مشاهده کارها',
    heroSecondaryCtaEn: 'Hire Me',
    heroSecondaryCtaFa: 'همکاری',
    showHeroPortrait: false,
    showHeroKpis: false,
    showHeroSignature: false,
    showHeroCtaButtons: false,
    showHeroSocials: false,
    showHeroLocationPill: false,
    stickyNavbar: false,
    showNavBrand: false,
    showNavLangToggle: false,
    showNavThemeToggle: false,
    showNavViewSwitch: false,
    showNavCvButton: false,
    showFooterSocials: false,
    showFooterContact: false,
    showFooterBackToTop: false,
    showLoadingScreen: false,
    // Projects & Storefront
    projectsGridColumns: 3,
    projectsDefaultCategory: 'Embedded',
    showProjectCategoryFilter: false,
    showProjectHighlights: false,
    showProjectTechStack: false,
    shopDefaultCurrency: 'USD',
    shopAllowCurrencySwitch: false,
    shopShowFeaturedSpotlight: false,
    shopShowGuaranteesStrip: false,
    shopShowSearchAndSort: false,
    shopShowOutOfStock: false,
    shopGridColumns: 2,
    shopEnableExpressShipping: false,
    // Contact, Extra Socials & Guestbook
    whatsappUrl: 'https://wa.me/989120000000',
    youtubeUrl: 'https://youtube.com/@parsa',
    xUrl: 'https://x.com/parsa',
    enableContactForm: false,
    contactDefaultInquiryType: 'Hardware Order',
    contactShowBudgetTimeline: false,
    guestbookAllowPublicLink: false,
    // SEO & Maintenance
    metaKeywords: 'embedded, stm32, pcb',
    ogImageUrl: 'https://example.com/og.png',
    robotsNoIndex: true,
    maintenanceMode: true,
    maintenanceTitleEn: 'Upgrading Lab',
    maintenanceTitleFa: 'در حال ارتقا',
  });

  assert.equal(custom.secondaryAccentColor, '#F59E0B');
  assert.equal(custom.surfacePreset, 'deep-emerald');
  assert.equal(custom.fontPresetFa, 'modern-clean');
  assert.equal(custom.fontPresetEn, 'mono-lab');
  assert.equal(custom.fontScale, 1.1);
  assert.equal(custom.borderRadiusStyle, 'sharp');
  assert.equal(custom.glassBlurStrength, 0.4);
  assert.equal(custom.enableLiquidButtonWave, false);
  assert.equal(custom.liquidWaveIntensity, 1.4);
  assert.equal(custom.planetOrbitSpeed, 1.75);
  assert.equal(custom.sceneExposure, 1.4);
  assert.equal(custom.spaceBgColor, '#020617');
  assert.equal(custom.cameraFov, 60);
  assert.equal(custom.preferredQualityTier, 'medium');
  assert.equal(custom.announcementTone, 'amber');
  assert.equal(custom.availabilityStatus, 'busy');
  assert.equal(custom.projectsGridColumns, 3);
  assert.equal(custom.shopDefaultCurrency, 'USD');
  assert.equal(custom.shopGridColumns, 2);
  assert.equal(custom.shopEnableExpressShipping, false);
  assert.equal(custom.enableContactForm, false);
  assert.equal(custom.robotsNoIndex, true);
  assert.equal(custom.maintenanceMode, true);
});

test('expanded numeric & enum fields clamp invalid values safely to defaults or bounds', () => {
  const clamped = sanitizeSiteSettings({
    fontScale: 99,
    glassBlurStrength: -5,
    liquidWaveIntensity: 0.01,
    planetOrbitSpeed: 100,
    sceneExposure: -2,
    fogDensityScale: 50,
    starDensityScale: -1,
    cameraFov: 180,
    secondaryAccentColor: 'red',
    spaceBgColor: 'not-hex',
    surfacePreset: 'invalid-surface' as never,
    fontPresetFa: 'invalid-fa' as never,
    fontPresetEn: 'invalid-en' as never,
    borderRadiusStyle: 'weird' as never,
    availabilityStatus: 'ghost' as never,
    announcementTone: 'neon' as never,
    preferredQualityTier: 'ultra' as never,
    projectsGridColumns: 9 as never,
    shopGridColumns: 1 as never,
    shopDefaultCurrency: 'EUR' as never,
  });

  assert.equal(clamped.fontScale, 1.15);
  assert.equal(clamped.glassBlurStrength, 0);
  assert.equal(clamped.liquidWaveIntensity, 0.4);
  assert.equal(clamped.planetOrbitSpeed, 2.5);
  assert.equal(clamped.sceneExposure, 0.6);
  assert.equal(clamped.fogDensityScale, 2.0);
  assert.equal(clamped.starDensityScale, 0.25);
  assert.equal(clamped.cameraFov, 72);
  assert.equal(clamped.secondaryAccentColor, DEFAULT_SITE_SETTINGS.secondaryAccentColor);
  assert.equal(clamped.spaceBgColor, DEFAULT_SITE_SETTINGS.spaceBgColor);
  assert.equal(clamped.surfacePreset, DEFAULT_SITE_SETTINGS.surfacePreset);
  assert.equal(clamped.fontPresetFa, DEFAULT_SITE_SETTINGS.fontPresetFa);
  assert.equal(clamped.fontPresetEn, DEFAULT_SITE_SETTINGS.fontPresetEn);
  assert.equal(clamped.borderRadiusStyle, DEFAULT_SITE_SETTINGS.borderRadiusStyle);
  assert.equal(clamped.availabilityStatus, DEFAULT_SITE_SETTINGS.availabilityStatus);
  assert.equal(clamped.announcementTone, DEFAULT_SITE_SETTINGS.announcementTone);
  assert.equal(clamped.preferredQualityTier, DEFAULT_SITE_SETTINGS.preferredQualityTier);
  assert.equal(clamped.projectsGridColumns, DEFAULT_SITE_SETTINGS.projectsGridColumns);
  assert.equal(clamped.shopGridColumns, DEFAULT_SITE_SETTINGS.shopGridColumns);
  assert.equal(clamped.shopDefaultCurrency, DEFAULT_SITE_SETTINGS.shopDefaultCurrency);
});

test('expanded AI control fields preserve valid overrides and clamp out-of-range values', () => {
  const valid = sanitizeSiteSettings({
    aiModel: 'gemini-4-hydrogen',
    aiThinkingLevel: 'medium',
    aiAllowScientificQuestions: false,
    aiIncludeLiveShopContext: false,
    aiBlockedTopics: 'politics, gambling',
    aiMaxPromptLength: 2200,
    aiMaxHistoryTurns: 9,
    aiRateLimitPer5Min: 40,
    aiShowFloatingLauncher: false,
    aiShowInNavbar: false,
    aiShowInBlogArticles: false,
    aiWidgetPosition: 'left',
    aiAccentColor: '#10b981',
    aiShowStarterPrompts: false,
    aiShowIntentBadge: false,
    aiPlaceholderFa: 'سوال خود را بنویسید',
    aiPlaceholderEn: 'Write your question',
    aiOrbitSpeedMultiplier: 1.85,
    aiSolarStationTitleFa: 'رصدخانه جمنای',
  });

  assert.equal(valid.aiModel, 'gemini-4-hydrogen');
  assert.equal(valid.aiThinkingLevel, 'medium');
  assert.equal(valid.aiAllowScientificQuestions, false);
  assert.equal(valid.aiIncludeLiveShopContext, false);
  assert.equal(valid.aiBlockedTopics, 'politics, gambling');
  assert.equal(valid.aiMaxPromptLength, 2200);
  assert.equal(valid.aiMaxHistoryTurns, 9);
  assert.equal(valid.aiRateLimitPer5Min, 40);
  assert.equal(valid.aiShowFloatingLauncher, false);
  assert.equal(valid.aiShowInNavbar, false);
  assert.equal(valid.aiShowInBlogArticles, false);
  assert.equal(valid.aiWidgetPosition, 'left');
  assert.equal(valid.aiAccentColor, '#10B981');
  assert.equal(valid.aiShowStarterPrompts, false);
  assert.equal(valid.aiShowIntentBadge, false);
  assert.equal(valid.aiPlaceholderFa, 'سوال خود را بنویسید');
  assert.equal(valid.aiPlaceholderEn, 'Write your question');
  assert.equal(valid.aiOrbitSpeedMultiplier, 1.85);
  assert.equal(valid.aiSolarStationTitleFa, 'رصدخانه جمنای');

  const clamped = sanitizeSiteSettings({
    aiModel: 'gpt-99' as never,
    aiThinkingLevel: 'ultra' as never,
    aiMaxPromptLength: 99999,
    aiMaxHistoryTurns: 50,
    aiRateLimitPer5Min: 1,
    aiWidgetPosition: 'center' as never,
    aiAccentColor: 'blue',
    aiOrbitSpeedMultiplier: -3,
  });

  assert.equal(clamped.aiModel, DEFAULT_SITE_SETTINGS.aiModel);
  assert.equal(clamped.aiThinkingLevel, DEFAULT_SITE_SETTINGS.aiThinkingLevel);
  assert.equal(clamped.aiMaxPromptLength, 3000);
  assert.equal(clamped.aiMaxHistoryTurns, 10);
  assert.equal(clamped.aiRateLimitPer5Min, 3);
  assert.equal(clamped.aiWidgetPosition, 'auto');
  assert.equal(clamped.aiAccentColor, DEFAULT_SITE_SETTINGS.aiAccentColor);
  assert.equal(clamped.aiOrbitSpeedMultiplier, 0);
});

test('enableLiquidGlassMode preserves valid boolean and sanitizes invalid values', () => {
  const customOn = sanitizeSiteSettings({ enableLiquidGlassMode: true });
  assert.equal(customOn.enableLiquidGlassMode, true);

  const customOff = sanitizeSiteSettings({ enableLiquidGlassMode: false });
  assert.equal(customOff.enableLiquidGlassMode, false);

  const invalid = sanitizeSiteSettings({ enableLiquidGlassMode: 'yes' as never });
  assert.equal(invalid.enableLiquidGlassMode, DEFAULT_SITE_SETTINGS.enableLiquidGlassMode);
});

