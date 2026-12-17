import { BLOG_THEME_IDS } from '../../blog/blogThemes';
import { sanitizeSafeHref } from '../../utils/safeUrl';
import { SITE_SETTINGS_LIMITS } from './defaults';
import {
  VALID_ID_REGEX,
  clampBool,
  clampEnum,
  clampHexColor,
  clampNumber,
  clampProjectCategories,
  clampSectionOrder,
  clampString,
} from './normalizationHelpers';
import type { SiteSettings } from './types';

export type AppearanceShopSeoSettingsSlice = Pick<
  SiteSettings,
  | 'defaultLanguage'
  | 'defaultViewMode'
  | 'defaultTheme'
  | 'accentColor'
  | 'secondaryAccentColor'
  | 'surfacePreset'
  | 'blogTheme'
  | 'fontPresetFa'
  | 'fontPresetEn'
  | 'fontScale'
  | 'borderRadiusStyle'
  | 'glassBlurStrength'
  | 'enableLiquidButtonWave'
  | 'liquidWaveIntensity'
  | 'enableLiquidGlassMode'
  | 'enableCardTilt'
  | 'showScrollCircuitRail'
  | 'showAmbientOrbs'
  | 'enable2dBgScene'
  | 'enableScrollReveal'
  | 'pcbBackgroundIntensity'
  | 'starfieldOpacity'
  | 'autoOrbitSpeed'
  | 'glowIntensity'
  | 'planetOrbitSpeed'
  | 'sceneExposure'
  | 'fogDensityScale'
  | 'spaceBgColor'
  | 'starDensityScale'
  | 'cameraFov'
  | 'enableWheelSectorNav'
  | 'showTargetingReticle'
  | 'show3dStepper'
  | 'hudDefaultPanelOpen'
  | 'preferredQualityTier'
  | 'showOnboardingGuide'
  | 'showProjects'
  | 'showShop'
  | 'showExperience'
  | 'showWorkshops'
  | 'showSkillsEdu'
  | 'showCertifications'
  | 'showTestimonials'
  | 'showGuestbook'
  | 'showContact'
  | 'showCustomSections'
  | 'hiddenProjectIds'
  | 'projectsGridColumns'
  | 'showProjectCategoryFilter'
  | 'showProjectTechStack'
  | 'showProjectHighlights'
  | 'projectsDefaultCategory'
  | 'shopCardNumber'
  | 'shopCardHolder'
  | 'shopBankName'
  | 'shopIban'
  | 'shopPaymentLink'
  | 'shopSupportWhatsapp'
  | 'sectionOrder'
  | 'shippingPostToman'
  | 'shippingExpressToman'
  | 'shippingPostUsd'
  | 'shippingExpressUsd'
  | 'freeShippingThresholdToman'
  | 'freeShippingThresholdUsd'
  | 'shopDefaultCurrency'
  | 'shopAllowCurrencySwitch'
  | 'shopShowFeaturedSpotlight'
  | 'shopShowGuaranteesStrip'
  | 'shopShowSearchAndSort'
  | 'shopShowOutOfStock'
  | 'shopGridColumns'
  | 'shopTitleEn'
  | 'shopTitleFa'
  | 'shopSubtitleEn'
  | 'shopSubtitleFa'
  | 'shopEnableExpressShipping'
  | 'shopEnableReviews'
  | 'shopAutoApproveReviews'
  | 'shopPaymentInstructionsEn'
  | 'shopPaymentInstructionsFa'
  | 'metaTitleEn'
  | 'metaTitleFa'
  | 'metaDescriptionEn'
  | 'metaDescriptionFa'
  | 'metaKeywordsEn'
  | 'metaKeywordsFa'
  | 'ogImageUrl'
  | 'robotsNoIndex'
  | 'maintenanceMode'
  | 'maintenanceTitleEn'
  | 'maintenanceTitleFa'
  | 'maintenanceMessageEn'
  | 'maintenanceMessageFa'
  | 'cvFilename'
  | 'projectCategories'
>;

export function sanitizeAppearanceAndShopSettings(
  raw: Partial<SiteSettings> | Record<string, unknown>,
  d: SiteSettings
): AppearanceShopSeoSettingsSlice {
  const hiddenRaw = Array.isArray(raw.hiddenProjectIds)
    ? raw.hiddenProjectIds
    : d.hiddenProjectIds;
  const hiddenProjectIds = Array.from(
    new Set(
      hiddenRaw
        .filter((item): item is string => typeof item === 'string')
        .map((s) => s.trim())
        .filter((s) => VALID_ID_REGEX.test(s))
    )
  ).slice(0, SITE_SETTINGS_LIMITS.hiddenProjectIdsMax);

  const accentColor = clampHexColor(raw.accentColor, d.accentColor);
  const secondaryAccentColor = clampHexColor(
    raw.secondaryAccentColor,
    d.secondaryAccentColor
  );
  const spaceBgColor = clampHexColor(raw.spaceBgColor, d.spaceBgColor);

  const projectCategories = clampProjectCategories(
    raw.projectCategories,
    d.projectCategories
  );
  const rawDefaultCat =
    typeof raw.projectsDefaultCategory === 'string'
      ? raw.projectsDefaultCategory.trim()
      : d.projectsDefaultCategory;
  const projectsDefaultCategory =
    rawDefaultCat === 'All' ||
    projectCategories.some((c) => c.name === rawDefaultCat)
      ? rawDefaultCat
      : 'All';

  return {
    defaultLanguage:
      raw.defaultLanguage === 'en' || raw.defaultLanguage === 'fa'
        ? raw.defaultLanguage
        : d.defaultLanguage,
    defaultViewMode:
      raw.defaultViewMode === 'space' || raw.defaultViewMode === '3D'
        ? 'space'
        : raw.defaultViewMode === 'classic' || raw.defaultViewMode === '2D'
          ? 'classic'
          : d.defaultViewMode,
    defaultTheme:
      raw.defaultTheme === 'dark' || raw.defaultTheme === 'light'
        ? raw.defaultTheme
        : d.defaultTheme,
    accentColor,
    secondaryAccentColor,
    surfacePreset: clampEnum(
      raw.surfacePreset,
      [
        'cyber-slate',
        'midnight-obsidian',
        'deep-emerald',
        'carbon-neutral',
      ] as const,
      d.surfacePreset
    ),
    blogTheme: clampEnum(raw.blogTheme, BLOG_THEME_IDS, d.blogTheme),
    fontPresetFa: clampEnum(
      raw.fontPresetFa,
      ['tech-iranian', 'modern-clean', 'editorial-classic'] as const,
      d.fontPresetFa
    ),
    fontPresetEn: clampEnum(
      raw.fontPresetEn,
      ['tech-grotesk', 'clean-sans', 'mono-lab'] as const,
      d.fontPresetEn
    ),
    fontScale: clampNumber(
      raw.fontScale,
      d.fontScale,
      SITE_SETTINGS_LIMITS.fontScale.min,
      SITE_SETTINGS_LIMITS.fontScale.max
    ),
    borderRadiusStyle: clampEnum(
      raw.borderRadiusStyle,
      ['sharp', 'balanced', 'pill'] as const,
      d.borderRadiusStyle
    ),
    glassBlurStrength: clampNumber(
      raw.glassBlurStrength,
      d.glassBlurStrength,
      SITE_SETTINGS_LIMITS.glassBlurStrength.min,
      SITE_SETTINGS_LIMITS.glassBlurStrength.max
    ),
    enableLiquidButtonWave: clampBool(
      raw.enableLiquidButtonWave,
      d.enableLiquidButtonWave
    ),
    liquidWaveIntensity: clampNumber(
      raw.liquidWaveIntensity,
      d.liquidWaveIntensity,
      SITE_SETTINGS_LIMITS.liquidWaveIntensity.min,
      SITE_SETTINGS_LIMITS.liquidWaveIntensity.max
    ),
    enableLiquidGlassMode: clampBool(
      raw.enableLiquidGlassMode,
      d.enableLiquidGlassMode
    ),
    enableCardTilt: clampBool(raw.enableCardTilt, d.enableCardTilt),
    showScrollCircuitRail: clampBool(
      raw.showScrollCircuitRail,
      d.showScrollCircuitRail
    ),
    showAmbientOrbs: clampBool(raw.showAmbientOrbs, d.showAmbientOrbs),
    enable2dBgScene: clampBool(raw.enable2dBgScene, d.enable2dBgScene),
    enableScrollReveal: clampBool(raw.enableScrollReveal, d.enableScrollReveal),
    pcbBackgroundIntensity: clampNumber(
      raw.pcbBackgroundIntensity,
      d.pcbBackgroundIntensity,
      SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.min,
      SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.max
    ),
    starfieldOpacity: clampNumber(
      raw.starfieldOpacity,
      d.starfieldOpacity,
      SITE_SETTINGS_LIMITS.starfieldOpacity.min,
      SITE_SETTINGS_LIMITS.starfieldOpacity.max
    ),
    autoOrbitSpeed: clampNumber(
      raw.autoOrbitSpeed,
      d.autoOrbitSpeed,
      SITE_SETTINGS_LIMITS.autoOrbitSpeed.min,
      SITE_SETTINGS_LIMITS.autoOrbitSpeed.max
    ),
    glowIntensity: clampNumber(
      raw.glowIntensity,
      d.glowIntensity,
      SITE_SETTINGS_LIMITS.glowIntensity.min,
      SITE_SETTINGS_LIMITS.glowIntensity.max
    ),
    planetOrbitSpeed: clampNumber(
      raw.planetOrbitSpeed,
      d.planetOrbitSpeed,
      SITE_SETTINGS_LIMITS.planetOrbitSpeed.min,
      SITE_SETTINGS_LIMITS.planetOrbitSpeed.max
    ),
    sceneExposure: clampNumber(
      raw.sceneExposure,
      d.sceneExposure,
      SITE_SETTINGS_LIMITS.sceneExposure.min,
      SITE_SETTINGS_LIMITS.sceneExposure.max
    ),
    fogDensityScale: clampNumber(
      raw.fogDensityScale,
      d.fogDensityScale,
      SITE_SETTINGS_LIMITS.fogDensityScale.min,
      SITE_SETTINGS_LIMITS.fogDensityScale.max
    ),
    spaceBgColor,
    starDensityScale: clampNumber(
      raw.starDensityScale,
      d.starDensityScale,
      SITE_SETTINGS_LIMITS.starDensityScale.min,
      SITE_SETTINGS_LIMITS.starDensityScale.max
    ),
    cameraFov: clampNumber(
      raw.cameraFov,
      d.cameraFov,
      SITE_SETTINGS_LIMITS.cameraFov.min,
      SITE_SETTINGS_LIMITS.cameraFov.max
    ),
    enableWheelSectorNav: clampBool(
      raw.enableWheelSectorNav,
      d.enableWheelSectorNav
    ),
    showTargetingReticle: clampBool(
      raw.showTargetingReticle,
      d.showTargetingReticle
    ),
    show3dStepper: clampBool(raw.show3dStepper, d.show3dStepper),
    hudDefaultPanelOpen: clampBool(
      raw.hudDefaultPanelOpen,
      d.hudDefaultPanelOpen
    ),
    preferredQualityTier: clampEnum(
      raw.preferredQualityTier,
      ['auto', 'high', 'medium', 'low'] as const,
      d.preferredQualityTier
    ),
    showOnboardingGuide: clampBool(
      raw.showOnboardingGuide,
      d.showOnboardingGuide
    ),
    showProjects: clampBool(raw.showProjects, d.showProjects),
    showShop: clampBool(raw.showShop, d.showShop),
    showExperience: clampBool(raw.showExperience, d.showExperience),
    showWorkshops: clampBool(raw.showWorkshops, d.showWorkshops),
    showSkillsEdu: clampBool(raw.showSkillsEdu, d.showSkillsEdu),
    showCertifications: clampBool(raw.showCertifications, d.showCertifications),
    showTestimonials: clampBool(raw.showTestimonials, d.showTestimonials),
    showGuestbook: clampBool(raw.showGuestbook, d.showGuestbook),
    showContact: clampBool(raw.showContact, d.showContact),
    showCustomSections: clampBool(raw.showCustomSections, d.showCustomSections),
    hiddenProjectIds,
    projectsGridColumns: raw.projectsGridColumns === 3 ? 3 : 2,
    showProjectCategoryFilter: clampBool(
      raw.showProjectCategoryFilter,
      d.showProjectCategoryFilter
    ),
    showProjectTechStack: clampBool(
      raw.showProjectTechStack,
      d.showProjectTechStack
    ),
    showProjectHighlights: clampBool(
      raw.showProjectHighlights,
      d.showProjectHighlights
    ),
    projectsDefaultCategory,
    shopCardNumber: clampString(
      raw.shopCardNumber,
      d.shopCardNumber,
      SITE_SETTINGS_LIMITS.shopCardNumber.min,
      SITE_SETTINGS_LIMITS.shopCardNumber.max
    ),
    shopCardHolder: clampString(
      raw.shopCardHolder,
      d.shopCardHolder,
      SITE_SETTINGS_LIMITS.shopCardHolder.min,
      SITE_SETTINGS_LIMITS.shopCardHolder.max
    ),
    shopBankName: clampString(
      raw.shopBankName,
      d.shopBankName,
      SITE_SETTINGS_LIMITS.shopBankName.min,
      SITE_SETTINGS_LIMITS.shopBankName.max
    ),
    shopIban: clampString(
      raw.shopIban,
      d.shopIban,
      SITE_SETTINGS_LIMITS.shopIban.min,
      SITE_SETTINGS_LIMITS.shopIban.max
    ),
    shopPaymentLink: sanitizeSafeHref(
      clampString(
        raw.shopPaymentLink,
        d.shopPaymentLink,
        SITE_SETTINGS_LIMITS.shopPaymentLink.min,
        SITE_SETTINGS_LIMITS.shopPaymentLink.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    shopSupportWhatsapp: clampString(
      raw.shopSupportWhatsapp,
      d.shopSupportWhatsapp,
      SITE_SETTINGS_LIMITS.shopSupportWhatsapp.min,
      SITE_SETTINGS_LIMITS.shopSupportWhatsapp.max
    ),
    sectionOrder: clampSectionOrder(raw.sectionOrder, d.sectionOrder),
    shippingPostToman: clampNumber(
      raw.shippingPostToman,
      d.shippingPostToman,
      SITE_SETTINGS_LIMITS.shippingPostToman.min,
      SITE_SETTINGS_LIMITS.shippingPostToman.max
    ),
    shippingExpressToman: clampNumber(
      raw.shippingExpressToman,
      d.shippingExpressToman,
      SITE_SETTINGS_LIMITS.shippingExpressToman.min,
      SITE_SETTINGS_LIMITS.shippingExpressToman.max
    ),
    shippingPostUsd: clampNumber(
      raw.shippingPostUsd,
      d.shippingPostUsd,
      SITE_SETTINGS_LIMITS.shippingPostUsd.min,
      SITE_SETTINGS_LIMITS.shippingPostUsd.max
    ),
    shippingExpressUsd: clampNumber(
      raw.shippingExpressUsd,
      d.shippingExpressUsd,
      SITE_SETTINGS_LIMITS.shippingExpressUsd.min,
      SITE_SETTINGS_LIMITS.shippingExpressUsd.max
    ),
    freeShippingThresholdToman: clampNumber(
      raw.freeShippingThresholdToman,
      d.freeShippingThresholdToman,
      SITE_SETTINGS_LIMITS.freeShippingThresholdToman.min,
      SITE_SETTINGS_LIMITS.freeShippingThresholdToman.max
    ),
    freeShippingThresholdUsd: clampNumber(
      raw.freeShippingThresholdUsd,
      d.freeShippingThresholdUsd,
      SITE_SETTINGS_LIMITS.freeShippingThresholdUsd.min,
      SITE_SETTINGS_LIMITS.freeShippingThresholdUsd.max
    ),
    shopDefaultCurrency: raw.shopDefaultCurrency === 'USD' ? 'USD' : 'TOMAN',
    shopAllowCurrencySwitch: clampBool(
      raw.shopAllowCurrencySwitch,
      d.shopAllowCurrencySwitch
    ),
    shopShowFeaturedSpotlight: clampBool(
      raw.shopShowFeaturedSpotlight,
      d.shopShowFeaturedSpotlight
    ),
    shopShowGuaranteesStrip: clampBool(
      raw.shopShowGuaranteesStrip,
      d.shopShowGuaranteesStrip
    ),
    shopShowSearchAndSort: clampBool(
      raw.shopShowSearchAndSort,
      d.shopShowSearchAndSort
    ),
    shopShowOutOfStock: clampBool(raw.shopShowOutOfStock, d.shopShowOutOfStock),
    shopGridColumns: raw.shopGridColumns === 2 ? 2 : 3,
    shopTitleEn: clampString(
      raw.shopTitleEn,
      d.shopTitleEn,
      SITE_SETTINGS_LIMITS.shopTitleEn.min,
      SITE_SETTINGS_LIMITS.shopTitleEn.max
    ),
    shopTitleFa: clampString(
      raw.shopTitleFa,
      d.shopTitleFa,
      SITE_SETTINGS_LIMITS.shopTitleFa.min,
      SITE_SETTINGS_LIMITS.shopTitleFa.max
    ),
    shopSubtitleEn: clampString(
      raw.shopSubtitleEn,
      d.shopSubtitleEn,
      SITE_SETTINGS_LIMITS.shopSubtitleEn.min,
      SITE_SETTINGS_LIMITS.shopSubtitleEn.max
    ),
    shopSubtitleFa: clampString(
      raw.shopSubtitleFa,
      d.shopSubtitleFa,
      SITE_SETTINGS_LIMITS.shopSubtitleFa.min,
      SITE_SETTINGS_LIMITS.shopSubtitleFa.max
    ),
    shopEnableExpressShipping: clampBool(
      raw.shopEnableExpressShipping,
      d.shopEnableExpressShipping
    ),
    shopEnableReviews: clampBool(raw.shopEnableReviews, d.shopEnableReviews),
    shopAutoApproveReviews: clampBool(
      raw.shopAutoApproveReviews,
      d.shopAutoApproveReviews
    ),
    shopPaymentInstructionsEn: clampString(
      raw.shopPaymentInstructionsEn,
      d.shopPaymentInstructionsEn,
      0,
      800
    ),
    shopPaymentInstructionsFa: clampString(
      raw.shopPaymentInstructionsFa,
      d.shopPaymentInstructionsFa,
      0,
      800
    ),
    metaTitleEn: clampString(raw.metaTitleEn, d.metaTitleEn, 0, 120),
    metaTitleFa: clampString(raw.metaTitleFa, d.metaTitleFa, 0, 120),
    metaDescriptionEn: clampString(
      raw.metaDescriptionEn,
      d.metaDescriptionEn,
      0,
      320
    ),
    metaDescriptionFa: clampString(
      raw.metaDescriptionFa,
      d.metaDescriptionFa,
      0,
      320
    ),
    metaKeywordsEn: clampString(
      raw.metaKeywordsEn,
      d.metaKeywordsEn,
      SITE_SETTINGS_LIMITS.metaKeywordsEn.min,
      SITE_SETTINGS_LIMITS.metaKeywordsEn.max
    ),
    metaKeywordsFa: clampString(
      raw.metaKeywordsFa,
      d.metaKeywordsFa,
      SITE_SETTINGS_LIMITS.metaKeywordsFa.min,
      SITE_SETTINGS_LIMITS.metaKeywordsFa.max
    ),
    ogImageUrl: clampString(
      raw.ogImageUrl,
      d.ogImageUrl,
      SITE_SETTINGS_LIMITS.ogImageUrl.min,
      SITE_SETTINGS_LIMITS.ogImageUrl.max
    ),
    robotsNoIndex: clampBool(raw.robotsNoIndex, d.robotsNoIndex),
    maintenanceMode: clampBool(raw.maintenanceMode, d.maintenanceMode),
    maintenanceTitleEn: clampString(
      raw.maintenanceTitleEn,
      d.maintenanceTitleEn,
      SITE_SETTINGS_LIMITS.maintenanceTitleEn.min,
      SITE_SETTINGS_LIMITS.maintenanceTitleEn.max
    ),
    maintenanceTitleFa: clampString(
      raw.maintenanceTitleFa,
      d.maintenanceTitleFa,
      SITE_SETTINGS_LIMITS.maintenanceTitleFa.min,
      SITE_SETTINGS_LIMITS.maintenanceTitleFa.max
    ),
    maintenanceMessageEn: clampString(
      raw.maintenanceMessageEn,
      d.maintenanceMessageEn,
      SITE_SETTINGS_LIMITS.maintenanceMessageEn.min,
      SITE_SETTINGS_LIMITS.maintenanceMessageEn.max
    ),
    maintenanceMessageFa: clampString(
      raw.maintenanceMessageFa,
      d.maintenanceMessageFa,
      SITE_SETTINGS_LIMITS.maintenanceMessageFa.min,
      SITE_SETTINGS_LIMITS.maintenanceMessageFa.max
    ),
    cvFilename: clampString(raw.cvFilename, d.cvFilename, 0, 120),
    projectCategories,
  };
}
