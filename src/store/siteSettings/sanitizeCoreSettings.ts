import { sanitizeSafeHref, sanitizeSafeImageSrc } from '../../utils/safeUrl';
import { SITE_SETTINGS_LIMITS } from './defaults';
import {
  clampBool,
  clampEnum,
  clampString,
  normalizeSocialLink,
} from './normalizationHelpers';
import type { SiteSettings } from './types';

export type ProfileContactSettingsSlice = Pick<
  SiteSettings,
  | 'nameEn'
  | 'nameFa'
  | 'shortMark'
  | 'headlineEn'
  | 'headlineFa'
  | 'summaryEn'
  | 'summaryFa'
  | 'locationEn'
  | 'locationFa'
  | 'profileImageUrl'
  | 'announcementEn'
  | 'announcementFa'
  | 'showAnnouncement'
  | 'announcementTone'
  | 'announcementLinkUrl'
  | 'heroTaglineEn'
  | 'heroTaglineFa'
  | 'heroPrimaryCtaEn'
  | 'heroPrimaryCtaFa'
  | 'heroSecondaryCtaEn'
  | 'heroSecondaryCtaFa'
  | 'availabilityStatus'
  | 'availabilityLabelEn'
  | 'availabilityLabelFa'
  | 'showHeroPortrait'
  | 'showHeroSignature'
  | 'showHeroKpis'
  | 'showHeroSocials'
  | 'showHeroCtaButtons'
  | 'showHeroLocationPill'
  | 'portraitCaptionLeftEn'
  | 'portraitCaptionLeftFa'
  | 'portraitCaptionRight'
  | 'footerCopyrightEn'
  | 'footerCopyrightFa'
  | 'stickyNavbar'
  | 'showNavBrand'
  | 'showNavLangToggle'
  | 'showNavThemeToggle'
  | 'showNavViewSwitch'
  | 'showNavCvButton'
  | 'showFooterSocials'
  | 'showFooterContact'
  | 'showFooterBackToTop'
  | 'showLoadingScreen'
  | 'email'
  | 'phone'
  | 'phoneDisplay'
  | 'telegram'
  | 'telegramDisplay'
  | 'instagram'
  | 'instagramDisplay'
  | 'linkedin'
  | 'github'
  | 'githubDisplay'
  | 'website'
  | 'cvUrl'
  | 'whatsappUrl'
  | 'youtubeUrl'
  | 'xUrl'
  | 'showEmail'
  | 'showPhone'
  | 'showTelegram'
  | 'showInstagram'
  | 'showLinkedin'
  | 'showGithub'
  | 'showWebsite'
  | 'showCvDownload'
  | 'enableContactForm'
  | 'contactShowBudgetTimeline'
  | 'contactDefaultInquiryType'
  | 'contactFormTitleEn'
  | 'contactFormTitleFa'
  | 'contactSuccessMsgEn'
  | 'contactSuccessMsgFa'
  | 'guestbookAllowPublicLink'
  | 'guestbookTitleEn'
  | 'guestbookTitleFa'
  | 'guestbookIntroEn'
  | 'guestbookIntroFa'
>;

export function sanitizeProfileAndContactSettings(
  raw: Partial<SiteSettings> | Record<string, unknown>,
  d: SiteSettings
): ProfileContactSettingsSlice {
  return {
    nameEn: clampString(
      raw.nameEn,
      d.nameEn,
      SITE_SETTINGS_LIMITS.nameEn.min,
      SITE_SETTINGS_LIMITS.nameEn.max
    ),
    nameFa: clampString(
      raw.nameFa,
      d.nameFa,
      SITE_SETTINGS_LIMITS.nameFa.min,
      SITE_SETTINGS_LIMITS.nameFa.max
    ),
    shortMark: clampString(
      raw.shortMark,
      d.shortMark,
      SITE_SETTINGS_LIMITS.shortMark.min,
      SITE_SETTINGS_LIMITS.shortMark.max
    ),
    headlineEn: clampString(
      raw.headlineEn,
      d.headlineEn,
      SITE_SETTINGS_LIMITS.headlineEn.min,
      SITE_SETTINGS_LIMITS.headlineEn.max
    ),
    headlineFa: clampString(
      raw.headlineFa,
      d.headlineFa,
      SITE_SETTINGS_LIMITS.headlineFa.min,
      SITE_SETTINGS_LIMITS.headlineFa.max
    ),
    summaryEn: clampString(
      raw.summaryEn,
      d.summaryEn,
      SITE_SETTINGS_LIMITS.summaryEn.min,
      SITE_SETTINGS_LIMITS.summaryEn.max
    ),
    summaryFa: clampString(
      raw.summaryFa,
      d.summaryFa,
      SITE_SETTINGS_LIMITS.summaryFa.min,
      SITE_SETTINGS_LIMITS.summaryFa.max
    ),
    locationEn: clampString(
      raw.locationEn,
      d.locationEn,
      SITE_SETTINGS_LIMITS.locationEn.min,
      SITE_SETTINGS_LIMITS.locationEn.max
    ),
    locationFa: clampString(
      raw.locationFa,
      d.locationFa,
      SITE_SETTINGS_LIMITS.locationFa.min,
      SITE_SETTINGS_LIMITS.locationFa.max
    ),
    profileImageUrl:
      sanitizeSafeImageSrc(
        clampString(
          raw.profileImageUrl,
          d.profileImageUrl,
          SITE_SETTINGS_LIMITS.profileImageUrl.min,
          SITE_SETTINGS_LIMITS.profileImageUrl.max
        )
      ) || d.profileImageUrl,
    announcementEn: clampString(
      raw.announcementEn,
      d.announcementEn,
      SITE_SETTINGS_LIMITS.announcementEn.min,
      SITE_SETTINGS_LIMITS.announcementEn.max
    ),
    announcementFa: clampString(
      raw.announcementFa,
      d.announcementFa,
      SITE_SETTINGS_LIMITS.announcementFa.min,
      SITE_SETTINGS_LIMITS.announcementFa.max
    ),
    showAnnouncement: clampBool(raw.showAnnouncement, d.showAnnouncement),
    announcementTone: clampEnum(
      raw.announcementTone,
      ['emerald', 'cyan', 'amber', 'rose'] as const,
      d.announcementTone
    ),
    announcementLinkUrl: sanitizeSafeHref(
      clampString(
        raw.announcementLinkUrl,
        d.announcementLinkUrl,
        SITE_SETTINGS_LIMITS.announcementLinkUrl.min,
        SITE_SETTINGS_LIMITS.announcementLinkUrl.max
      )
    ),
    heroTaglineEn: clampString(
      raw.heroTaglineEn,
      d.heroTaglineEn,
      SITE_SETTINGS_LIMITS.heroTaglineEn.min,
      SITE_SETTINGS_LIMITS.heroTaglineEn.max
    ),
    heroTaglineFa: clampString(
      raw.heroTaglineFa,
      d.heroTaglineFa,
      SITE_SETTINGS_LIMITS.heroTaglineFa.min,
      SITE_SETTINGS_LIMITS.heroTaglineFa.max
    ),
    heroPrimaryCtaEn: clampString(
      raw.heroPrimaryCtaEn,
      d.heroPrimaryCtaEn,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaEn.min,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaEn.max
    ),
    heroPrimaryCtaFa: clampString(
      raw.heroPrimaryCtaFa,
      d.heroPrimaryCtaFa,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaFa.min,
      SITE_SETTINGS_LIMITS.heroPrimaryCtaFa.max
    ),
    heroSecondaryCtaEn: clampString(
      raw.heroSecondaryCtaEn,
      d.heroSecondaryCtaEn,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaEn.min,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaEn.max
    ),
    heroSecondaryCtaFa: clampString(
      raw.heroSecondaryCtaFa,
      d.heroSecondaryCtaFa,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaFa.min,
      SITE_SETTINGS_LIMITS.heroSecondaryCtaFa.max
    ),
    availabilityStatus: clampEnum(
      raw.availabilityStatus,
      ['available', 'busy', 'hidden'] as const,
      d.availabilityStatus
    ),
    availabilityLabelEn: clampString(
      raw.availabilityLabelEn,
      d.availabilityLabelEn,
      SITE_SETTINGS_LIMITS.availabilityLabelEn.min,
      SITE_SETTINGS_LIMITS.availabilityLabelEn.max
    ),
    availabilityLabelFa: clampString(
      raw.availabilityLabelFa,
      d.availabilityLabelFa,
      SITE_SETTINGS_LIMITS.availabilityLabelFa.min,
      SITE_SETTINGS_LIMITS.availabilityLabelFa.max
    ),
    showHeroPortrait: clampBool(raw.showHeroPortrait, d.showHeroPortrait),
    showHeroSignature: clampBool(raw.showHeroSignature, d.showHeroSignature),
    showHeroKpis: clampBool(raw.showHeroKpis, d.showHeroKpis),
    showHeroSocials: clampBool(raw.showHeroSocials, d.showHeroSocials),
    showHeroCtaButtons: clampBool(raw.showHeroCtaButtons, d.showHeroCtaButtons),
    showHeroLocationPill: clampBool(
      raw.showHeroLocationPill,
      d.showHeroLocationPill
    ),
    portraitCaptionLeftEn: clampString(
      raw.portraitCaptionLeftEn,
      d.portraitCaptionLeftEn,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftEn.min,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftEn.max
    ),
    portraitCaptionLeftFa: clampString(
      raw.portraitCaptionLeftFa,
      d.portraitCaptionLeftFa,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftFa.min,
      SITE_SETTINGS_LIMITS.portraitCaptionLeftFa.max
    ),
    portraitCaptionRight: clampString(
      raw.portraitCaptionRight,
      d.portraitCaptionRight,
      SITE_SETTINGS_LIMITS.portraitCaptionRight.min,
      SITE_SETTINGS_LIMITS.portraitCaptionRight.max
    ),
    footerCopyrightEn: clampString(
      raw.footerCopyrightEn,
      d.footerCopyrightEn,
      SITE_SETTINGS_LIMITS.footerCopyrightEn.min,
      SITE_SETTINGS_LIMITS.footerCopyrightEn.max
    ),
    footerCopyrightFa: clampString(
      raw.footerCopyrightFa,
      d.footerCopyrightFa,
      SITE_SETTINGS_LIMITS.footerCopyrightFa.min,
      SITE_SETTINGS_LIMITS.footerCopyrightFa.max
    ),
    stickyNavbar: clampBool(raw.stickyNavbar, d.stickyNavbar),
    showNavBrand: clampBool(raw.showNavBrand, d.showNavBrand),
    showNavLangToggle: clampBool(raw.showNavLangToggle, d.showNavLangToggle),
    showNavThemeToggle: clampBool(raw.showNavThemeToggle, d.showNavThemeToggle),
    showNavViewSwitch: clampBool(raw.showNavViewSwitch, d.showNavViewSwitch),
    showNavCvButton: clampBool(raw.showNavCvButton, d.showNavCvButton),
    showFooterSocials: clampBool(raw.showFooterSocials, d.showFooterSocials),
    showFooterContact: clampBool(raw.showFooterContact, d.showFooterContact),
    showFooterBackToTop: clampBool(
      raw.showFooterBackToTop,
      d.showFooterBackToTop
    ),
    showLoadingScreen: clampBool(raw.showLoadingScreen, d.showLoadingScreen),
    email: clampString(
      raw.email,
      d.email,
      SITE_SETTINGS_LIMITS.email.min,
      SITE_SETTINGS_LIMITS.email.max
    ),
    phone: clampString(
      raw.phone,
      d.phone,
      SITE_SETTINGS_LIMITS.phone.min,
      SITE_SETTINGS_LIMITS.phone.max
    ),
    phoneDisplay: clampString(
      raw.phoneDisplay,
      d.phoneDisplay,
      SITE_SETTINGS_LIMITS.phoneDisplay.min,
      SITE_SETTINGS_LIMITS.phoneDisplay.max
    ),
    telegram: normalizeSocialLink(
      clampString(
        raw.telegram,
        d.telegram,
        SITE_SETTINGS_LIMITS.telegram.min,
        SITE_SETTINGS_LIMITS.telegram.max
      ),
      'telegram',
      SITE_SETTINGS_LIMITS.telegram.max
    ),
    telegramDisplay: clampString(
      raw.telegramDisplay,
      d.telegramDisplay,
      SITE_SETTINGS_LIMITS.telegramDisplay.min,
      SITE_SETTINGS_LIMITS.telegramDisplay.max
    ),
    instagram: normalizeSocialLink(
      clampString(
        raw.instagram,
        d.instagram,
        SITE_SETTINGS_LIMITS.instagram.min,
        SITE_SETTINGS_LIMITS.instagram.max
      ),
      'instagram',
      SITE_SETTINGS_LIMITS.instagram.max
    ),
    instagramDisplay: clampString(
      raw.instagramDisplay,
      d.instagramDisplay,
      SITE_SETTINGS_LIMITS.instagramDisplay.min,
      SITE_SETTINGS_LIMITS.instagramDisplay.max
    ),
    linkedin: normalizeSocialLink(
      clampString(
        raw.linkedin,
        d.linkedin,
        SITE_SETTINGS_LIMITS.linkedin.min,
        SITE_SETTINGS_LIMITS.linkedin.max
      ),
      'linkedin',
      SITE_SETTINGS_LIMITS.linkedin.max
    ),
    github: normalizeSocialLink(
      clampString(
        raw.github,
        d.github,
        SITE_SETTINGS_LIMITS.github.min,
        SITE_SETTINGS_LIMITS.github.max
      ),
      'github',
      SITE_SETTINGS_LIMITS.github.max
    ),
    githubDisplay: clampString(
      raw.githubDisplay,
      d.githubDisplay,
      SITE_SETTINGS_LIMITS.githubDisplay.min,
      SITE_SETTINGS_LIMITS.githubDisplay.max
    ),
    website: sanitizeSafeHref(
      clampString(
        raw.website,
        d.website,
        SITE_SETTINGS_LIMITS.website.min,
        SITE_SETTINGS_LIMITS.website.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    cvUrl: sanitizeSafeHref(
      clampString(
        raw.cvUrl,
        d.cvUrl,
        SITE_SETTINGS_LIMITS.cvUrl.min,
        SITE_SETTINGS_LIMITS.cvUrl.max
      ),
      { allowRelative: true, allowHash: false }
    ),
    whatsappUrl: sanitizeSafeHref(
      clampString(
        raw.whatsappUrl,
        d.whatsappUrl,
        SITE_SETTINGS_LIMITS.whatsappUrl.min,
        SITE_SETTINGS_LIMITS.whatsappUrl.max
      ),
      { allowRelative: false, allowHash: false }
    ),
    youtubeUrl: normalizeSocialLink(
      clampString(
        raw.youtubeUrl,
        d.youtubeUrl,
        SITE_SETTINGS_LIMITS.youtubeUrl.min,
        SITE_SETTINGS_LIMITS.youtubeUrl.max
      ),
      'youtube',
      SITE_SETTINGS_LIMITS.youtubeUrl.max
    ),
    xUrl: normalizeSocialLink(
      clampString(
        raw.xUrl,
        d.xUrl,
        SITE_SETTINGS_LIMITS.xUrl.min,
        SITE_SETTINGS_LIMITS.xUrl.max
      ),
      'x',
      SITE_SETTINGS_LIMITS.xUrl.max
    ),
    showEmail: clampBool(raw.showEmail, d.showEmail),
    showPhone: clampBool(raw.showPhone, d.showPhone),
    showTelegram: clampBool(raw.showTelegram, d.showTelegram),
    showInstagram: clampBool(raw.showInstagram, d.showInstagram),
    showLinkedin: clampBool(raw.showLinkedin, d.showLinkedin),
    showGithub: clampBool(raw.showGithub, d.showGithub),
    showWebsite: clampBool(raw.showWebsite, d.showWebsite),
    showCvDownload: clampBool(raw.showCvDownload, d.showCvDownload),
    enableContactForm: clampBool(raw.enableContactForm, d.enableContactForm),
    contactShowBudgetTimeline: clampBool(
      raw.contactShowBudgetTimeline,
      d.contactShowBudgetTimeline
    ),
    contactDefaultInquiryType: clampEnum(
      raw.contactDefaultInquiryType,
      ['project', 'collaboration', 'consultation', 'support', 'general'] as const,
      d.contactDefaultInquiryType
    ),
    contactFormTitleEn: clampString(
      raw.contactFormTitleEn,
      d.contactFormTitleEn,
      SITE_SETTINGS_LIMITS.contactFormTitleEn.min,
      SITE_SETTINGS_LIMITS.contactFormTitleEn.max
    ),
    contactFormTitleFa: clampString(
      raw.contactFormTitleFa,
      d.contactFormTitleFa,
      SITE_SETTINGS_LIMITS.contactFormTitleFa.min,
      SITE_SETTINGS_LIMITS.contactFormTitleFa.max
    ),
    contactSuccessMsgEn: clampString(
      raw.contactSuccessMsgEn,
      d.contactSuccessMsgEn,
      SITE_SETTINGS_LIMITS.contactSuccessMsgEn.min,
      SITE_SETTINGS_LIMITS.contactSuccessMsgEn.max
    ),
    contactSuccessMsgFa: clampString(
      raw.contactSuccessMsgFa,
      d.contactSuccessMsgFa,
      SITE_SETTINGS_LIMITS.contactSuccessMsgFa.min,
      SITE_SETTINGS_LIMITS.contactSuccessMsgFa.max
    ),
    guestbookAllowPublicLink: clampBool(
      raw.guestbookAllowPublicLink,
      d.guestbookAllowPublicLink
    ),
    guestbookTitleEn: clampString(
      raw.guestbookTitleEn,
      d.guestbookTitleEn,
      SITE_SETTINGS_LIMITS.guestbookTitleEn.min,
      SITE_SETTINGS_LIMITS.guestbookTitleEn.max
    ),
    guestbookTitleFa: clampString(
      raw.guestbookTitleFa,
      d.guestbookTitleFa,
      SITE_SETTINGS_LIMITS.guestbookTitleFa.min,
      SITE_SETTINGS_LIMITS.guestbookTitleFa.max
    ),
    guestbookIntroEn: clampString(
      raw.guestbookIntroEn,
      d.guestbookIntroEn,
      SITE_SETTINGS_LIMITS.guestbookIntroEn.min,
      SITE_SETTINGS_LIMITS.guestbookIntroEn.max
    ),
    guestbookIntroFa: clampString(
      raw.guestbookIntroFa,
      d.guestbookIntroFa,
      SITE_SETTINGS_LIMITS.guestbookIntroFa.min,
      SITE_SETTINGS_LIMITS.guestbookIntroFa.max
    ),
  };
}
