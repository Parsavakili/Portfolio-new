import React from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Compass,
  Cpu,
  CreditCard,
  Database,
  Eye,
  FolderKanban,
  Gauge,
  Globe,
  GraduationCap,
  Inbox,
  KeyRound,
  Layers,
  Link2,
  MessagesSquare,
  Network,
  Orbit,
  Package,
  ReceiptText,
  Sliders,
  Sparkles,
  Store,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { SectionOrderId, SiteSettings } from '../../../store/useSiteSettingsStore';
import type { AdminTabId } from '../adminSearchCatalog';

export type AdminTab = AdminTabId;

export const INPUT_CLASS =
  'lg-input w-full px-3 py-2 text-base text-slate-100 placeholder:text-slate-400/75 sm:text-xs';

export type SliderFieldKey =
  | 'pcbBackgroundIntensity'
  | 'starfieldOpacity'
  | 'autoOrbitSpeed'
  | 'glowIntensity'
  | 'fontScale'
  | 'glassBlurStrength'
  | 'liquidWaveIntensity'
  | 'planetOrbitSpeed'
  | 'sceneExposure'
  | 'fogDensityScale'
  | 'starDensityScale'
  | 'cameraFov';

export function roundToTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

export const SETTINGS_TABS_SET = new Set<AdminTab>([
  'profile',
  'navigation',
  'contact',
  'appearance',
  'scene3d',
  'sections',
  'shop_behavior',
  'seo',
  'ai_assistant',
]);

export const TAB_SETTINGS_KEYS: Partial<Record<AdminTab, Array<keyof SiteSettings>>> = {
  profile: [
    'nameEn',
    'nameFa',
    'shortMark',
    'profileImageUrl',
    'headlineEn',
    'headlineFa',
    'summaryEn',
    'summaryFa',
    'locationEn',
    'locationFa',
    'announcementEn',
    'announcementFa',
    'showAnnouncement',
    'announcementTone',
    'announcementLinkUrl',
    'heroTaglineEn',
    'heroTaglineFa',
    'heroPrimaryCtaEn',
    'heroPrimaryCtaFa',
    'heroSecondaryCtaEn',
    'heroSecondaryCtaFa',
    'availabilityStatus',
    'availabilityLabelEn',
    'availabilityLabelFa',
    'showHeroPortrait',
    'showHeroSignature',
    'showHeroKpis',
    'showHeroSocials',
    'showHeroCtaButtons',
    'showHeroLocationPill',
    'portraitCaptionLeftEn',
    'portraitCaptionLeftFa',
    'portraitCaptionRight',
    'footerCopyrightEn',
    'footerCopyrightFa',
  ],
  navigation: [
    'stickyNavbar',
    'showNavBrand',
    'showNavLangToggle',
    'showNavThemeToggle',
    'showNavViewSwitch',
    'showNavCvButton',
    'showFooterSocials',
    'showFooterContact',
    'showFooterBackToTop',
    'showLoadingScreen',
  ],
  contact: [
    'email',
    'cvUrl',
    'phone',
    'phoneDisplay',
    'telegram',
    'telegramDisplay',
    'instagram',
    'instagramDisplay',
    'linkedin',
    'website',
    'github',
    'githubDisplay',
    'whatsappUrl',
    'youtubeUrl',
    'xUrl',
    'showEmail',
    'showPhone',
    'showTelegram',
    'showInstagram',
    'showLinkedin',
    'showGithub',
    'showWebsite',
    'showCvDownload',
    'enableContactForm',
    'contactShowBudgetTimeline',
    'contactDefaultInquiryType',
    'contactFormTitleEn',
    'contactFormTitleFa',
    'contactSuccessMsgEn',
    'contactSuccessMsgFa',
    'guestbookAllowPublicLink',
    'guestbookTitleEn',
    'guestbookTitleFa',
    'guestbookIntroEn',
    'guestbookIntroFa',
  ],
  appearance: [
    'defaultLanguage',
    'defaultViewMode',
    'defaultTheme',
    'accentColor',
    'secondaryAccentColor',
    'surfacePreset',
    'fontPresetFa',
    'fontPresetEn',
    'fontScale',
    'borderRadiusStyle',
    'glassBlurStrength',
    'enableLiquidButtonWave',
    'liquidWaveIntensity',
    'enableCardTilt',
    'showScrollCircuitRail',
    'showAmbientOrbs',
    'enable2dBgScene',
    'enableScrollReveal',
  ],
  scene3d: [
    'pcbBackgroundIntensity',
    'starfieldOpacity',
    'autoOrbitSpeed',
    'glowIntensity',
    'planetOrbitSpeed',
    'sceneExposure',
    'fogDensityScale',
    'spaceBgColor',
    'starDensityScale',
    'cameraFov',
    'enableWheelSectorNav',
    'showTargetingReticle',
    'show3dStepper',
    'hudDefaultPanelOpen',
    'preferredQualityTier',
    'showOnboardingGuide',
  ],
  sections: [
    'showProjects',
    'showShop',
    'showExperience',
    'showWorkshops',
    'showSkillsEdu',
    'showCertifications',
    'showTestimonials',
    'showGuestbook',
    'showContact',
    'showCustomSections',
    'sectionOrder',
    'hiddenProjectIds',
    'projectsGridColumns',
    'showProjectCategoryFilter',
    'showProjectTechStack',
    'showProjectHighlights',
    'projectsDefaultCategory',
  ],
  shop_behavior: [
    'shopDefaultCurrency',
    'shopAllowCurrencySwitch',
    'shopShowFeaturedSpotlight',
    'shopShowGuaranteesStrip',
    'shopShowSearchAndSort',
    'shopShowOutOfStock',
    'shopGridColumns',
    'shopTitleEn',
    'shopTitleFa',
    'shopSubtitleEn',
    'shopSubtitleFa',
    'shopEnableExpressShipping',
    'shopEnableReviews',
    'shopAutoApproveReviews',
  ],
  seo: [
    'metaTitleEn',
    'metaTitleFa',
    'metaDescriptionEn',
    'metaDescriptionFa',
    'metaKeywordsEn',
    'metaKeywordsFa',
    'ogImageUrl',
    'robotsNoIndex',
    'maintenanceMode',
    'maintenanceTitleEn',
    'maintenanceTitleFa',
    'maintenanceMessageEn',
    'maintenanceMessageFa',
    'cvUrl',
    'cvFilename',
    'shopPaymentInstructionsEn',
    'shopPaymentInstructionsFa',
  ],
  cms_projects: ['projectCategories'],
  ai_assistant: [
    'aiEnabled',
    'aiShowInSolarSystem',
    'aiShowFloatingLauncher',
    'aiShowInNavbar',
    'aiShowInBlogArticles',
    'aiShowStarterPrompts',
    'aiShowIntentBadge',
    'aiWidgetPosition',
    'aiAccentColor',
    'aiOrbitSpeedMultiplier',
    'aiSolarStationTitleFa',
    'aiModel',
    'aiThinkingLevel',
    'aiRateLimitPer5Min',
    'aiMaxPromptLength',
    'aiMaxHistoryTurns',
    'aiAssistantNameEn',
    'aiAssistantNameFa',
    'aiWelcomeMessageEn',
    'aiWelcomeMessageFa',
    'aiPlaceholderEn',
    'aiPlaceholderFa',
    'aiPersonaTone',
    'aiReplyLanguage',
    'aiResponseDetail',
    'aiPromptOptimizerEnabled',
    'aiAllowScientificQuestions',
    'aiIncludeLiveBlogContext',
    'aiIncludeLiveProjectsContext',
    'aiIncludeLiveShopContext',
    'aiSystemInstructionsEn',
    'aiSystemInstructionsFa',
    'aiScientificScopeEn',
    'aiScientificScopeFa',
    'aiSiteOwnerContextEn',
    'aiSiteOwnerContextFa',
    'aiBlockedTopics',
    'aiKnowledgeBase',
    'aiQuickPromptsEn',
    'aiQuickPromptsFa',
  ],
};

export const IMMEDIATE_PERSIST_KEYS = new Set<keyof SiteSettings>([
  'showProjects',
  'showShop',
  'showExperience',
  'showWorkshops',
  'showSkillsEdu',
  'showCertifications',
  'showTestimonials',
  'showGuestbook',
  'showContact',
  'showCustomSections',
  'showOnboardingGuide',
  'showAnnouncement',
  'announcementTone',
  'availabilityStatus',
  'showHeroPortrait',
  'showHeroSignature',
  'showHeroKpis',
  'showHeroSocials',
  'showHeroCtaButtons',
  'showHeroLocationPill',
  'stickyNavbar',
  'showNavBrand',
  'showNavLangToggle',
  'showNavThemeToggle',
  'showNavViewSwitch',
  'showNavCvButton',
  'showFooterSocials',
  'showFooterContact',
  'showFooterBackToTop',
  'showLoadingScreen',
  'showEmail',
  'showPhone',
  'showTelegram',
  'showInstagram',
  'showLinkedin',
  'showGithub',
  'showWebsite',
  'showCvDownload',
  'enableContactForm',
  'contactShowBudgetTimeline',
  'contactDefaultInquiryType',
  'guestbookAllowPublicLink',
  'defaultLanguage',
  'defaultViewMode',
  'defaultTheme',
  'surfacePreset',
  'fontPresetFa',
  'fontPresetEn',
  'borderRadiusStyle',
  'enableLiquidButtonWave',
  'enableCardTilt',
  'showScrollCircuitRail',
  'showAmbientOrbs',
  'enable2dBgScene',
  'enableScrollReveal',
  'enableWheelSectorNav',
  'showTargetingReticle',
  'show3dStepper',
  'hudDefaultPanelOpen',
  'preferredQualityTier',
  'projectsGridColumns',
  'showProjectCategoryFilter',
  'showProjectTechStack',
  'showProjectHighlights',
  'projectsDefaultCategory',
  'shopDefaultCurrency',
  'shopAllowCurrencySwitch',
  'shopShowFeaturedSpotlight',
  'shopShowGuaranteesStrip',
  'shopShowSearchAndSort',
  'shopShowOutOfStock',
  'shopGridColumns',
  'shopEnableExpressShipping',
  'shopEnableReviews',
  'shopAutoApproveReviews',
  'robotsNoIndex',
  'maintenanceMode',
  'aiEnabled',
  'aiShowInSolarSystem',
  'aiShowFloatingLauncher',
  'aiShowInNavbar',
  'aiShowInBlogArticles',
  'aiShowStarterPrompts',
  'aiShowIntentBadge',
  'aiWidgetPosition',
  'aiAccentColor',
  'aiOrbitSpeedMultiplier',
  'aiModel',
  'aiThinkingLevel',
  'aiRateLimitPer5Min',
  'aiMaxPromptLength',
  'aiMaxHistoryTurns',
  'aiPromptOptimizerEnabled',
  'aiAllowScientificQuestions',
  'aiIncludeLiveBlogContext',
  'aiIncludeLiveProjectsContext',
  'aiIncludeLiveShopContext',
  'aiPersonaTone',
  'aiReplyLanguage',
  'aiResponseDetail',
]);

export const SECTION_ORDER_META: Record<SectionOrderId, { en: string; fa: string }> = {
  projects: { en: 'Projects Showcase', fa: 'پروژه‌ها' },
  experience: { en: 'Work Experience & TA', fa: 'سوابق کاری و تدریس' },
  workshops: { en: 'Workshops & Teaching', fa: 'کارگاه‌های آموزشی' },
  skillsEdu: { en: 'Skills, Education & Languages', fa: 'مهارت، تحصیل و زبان' },
  certifications: { en: 'Certifications & Honors', fa: 'مدارک و گواهینامه‌ها' },
  testimonials: { en: 'Recommendations / Reviews', fa: 'توصیه‌نامه‌ها' },
  customSections: { en: 'Custom Sections', fa: 'بخش‌های سفارشی' },
  contact: { en: 'Contact Channels', fa: 'تماس با من' },
};

export const SECTION_TOGGLE_ROWS: Array<{
  key: keyof SiteSettings;
  en: string;
  fa: string;
}> = [
  { key: 'showProjects', en: 'Projects Showcase', fa: 'بخش پروژه‌ها' },
  { key: 'showShop', en: 'Hardware & Projects Store', fa: 'فروشگاه سخت‌افزار و محصولات' },
  { key: 'showExperience', en: 'Work Experience & TA', fa: 'سوابق کاری و تدریس' },
  { key: 'showWorkshops', en: 'Workshops & Teaching', fa: 'کارگاه‌های آموزشی' },
  { key: 'showSkillsEdu', en: 'Skills, Education & Languages', fa: 'مهارت‌ها، تحصیلات و زبان‌ها' },
  { key: 'showCertifications', en: 'Certifications & Honors', fa: 'مدارک و گواهینامه‌ها' },
  { key: 'showTestimonials', en: 'Recommendations / Reviews', fa: 'توصیه‌نامه‌ها' },
  { key: 'showGuestbook', en: 'Guestbook / Anonymous Messages', fa: 'دفتر مهمان‌ها / پیام‌های ناشناس' },
  { key: 'showCustomSections', en: 'Custom Sections', fa: 'بخش‌های سفارشی ادمین' },
  { key: 'showContact', en: 'Contact Channels', fa: 'بخش تماس با من' },
];

export interface AdminTabItem {
  id: AdminTab;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export interface AdminTabGroup {
  id: 'settings' | 'cms' | 'store' | 'ai_studio';
  title: string;
  accent: 'cyan' | 'emerald' | 'amber';
  items: AdminTabItem[];
}

export interface AdminTabBadgeCounts {
  unreadMessagesCount: number;
  pendingGuestbookCount: number;
  pendingBlogCommentsCount: number;
  pendingReviewsCount: number;
  pendingOrdersCount: number;
}

export function buildAdminTabGroups(
  isFa: boolean,
  activeTab: AdminTab,
  badges: AdminTabBadgeCounts
) {
  const settingsTabs: AdminTabItem[] = [
    { id: 'profile', label: isFa ? 'پروفایل و صفحه اول' : 'Profile & Hero', icon: <UserIcon className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'navigation', label: isFa ? 'ناوبری و فوتر' : 'Navigation & Footer', icon: <Compass className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'contact', label: isFa ? 'تماس، شبکه‌ها و فرم‌ها' : 'Contact & Forms', icon: <Link2 className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'appearance', label: isFa ? 'ظاهر، فونت و افکت‌ها' : 'Theme, Fonts & FX', icon: <Sliders className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'scene3d', label: isFa ? 'منظومه سه‌بعدی و HUD' : '3D Solar System & HUD', icon: <Orbit className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'sections', label: isFa ? 'بخش‌ها و چیدمان' : 'Sections & Layout', icon: <Eye className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'seo', label: isFa ? 'سئو، رزومه و تعمیرات' : 'SEO, CV & Maintenance', icon: <Globe className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'ai_assistant', label: isFa ? 'دستیار هوش مصنوعی (Gemini)' : 'AI Assistant (Gemini)', icon: <Bot className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'security', label: isFa ? 'امنیت و ورود' : 'Account Security', icon: <KeyRound className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'backup', label: isFa ? 'بکاپ و بازنشانی' : 'Backup & Reset', icon: <Database className="h-3.5 w-3.5 shrink-0" /> },
  ];

  const cmsTabs: AdminTabItem[] = [
    { id: 'cms_projects', label: isFa ? 'پروژه‌ها' : 'Projects', icon: <FolderKanban className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'cms_experience', label: isFa ? 'سوابق کاری' : 'Experience', icon: <Briefcase className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'cms_credentials', label: isFa ? 'کارگاه و مدارک' : 'Workshops & Certs', icon: <Award className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'cms_skills_edu', label: isFa ? 'مهارت، تحصیل، زبان' : 'Skills, Edu & Langs', icon: <GraduationCap className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'cms_kpis_reviews', label: isFa ? 'آمارها و توصیه‌نامه' : 'KPIs & Reviews', icon: <Sparkles className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'cms_custom', label: isFa ? 'بخش‌های سفارشی' : 'Custom Sections', icon: <Layers className="h-3.5 w-3.5 shrink-0" /> },
    {
      id: 'messages',
      label: isFa ? 'صندوق پیام‌ها' : 'Messages Inbox',
      icon: <Inbox className="h-3.5 w-3.5 shrink-0" />,
      badge: badges.unreadMessagesCount > 0 ? badges.unreadMessagesCount : undefined,
    },
    {
      id: 'guestbook',
      label: isFa ? 'دفتر مهمان‌ها' : 'Guestbook',
      icon: <MessagesSquare className="h-3.5 w-3.5 shrink-0" />,
      badge: badges.pendingGuestbookCount > 0 ? badges.pendingGuestbookCount : undefined,
    },
    {
      id: 'blog',
      label: isFa ? 'وبلاگ و گفت‌وگو' : 'Blog & Discussions',
      icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />,
      badge: badges.pendingBlogCommentsCount > 0 ? badges.pendingBlogCommentsCount : undefined,
    },
  ];

  const storeTabs: AdminTabItem[] = [
    { id: 'shop_analytics', label: isFa ? 'آمار فروش و کد تخفیف' : 'Analytics & Coupons', icon: <BarChart3 className="h-3.5 w-3.5 shrink-0" /> },
    {
      id: 'shop_products',
      label: isFa ? 'محصولات و نظرات فروشگاه' : 'Store Products & Reviews',
      icon: <Package className="h-3.5 w-3.5 shrink-0" />,
      badge: badges.pendingReviewsCount > 0 ? badges.pendingReviewsCount : undefined,
    },
    {
      id: 'shop_orders',
      label: isFa ? 'سفارش‌های مشتریان' : 'Customer Orders',
      icon: <ReceiptText className="h-3.5 w-3.5 shrink-0" />,
      badge: badges.pendingOrdersCount > 0 ? badges.pendingOrdersCount : undefined,
    },
    { id: 'shop_customers', label: isFa ? 'مشتریان فروشگاه' : 'Store Customers', icon: <Users className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'shop_behavior', label: isFa ? 'تنظیمات نمایش فروشگاه' : 'Storefront Display', icon: <Store className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'shop_alerts', label: isFa ? 'پرداخت و اطلاع‌رسانی' : 'Payment & Alerts', icon: <CreditCard className="h-3.5 w-3.5 shrink-0" /> },
  ];

  const aiStudioTabs: AdminTabItem[] = [
    { id: 'ai_studio', label: isFa ? 'استودیو هوش مصنوعی پارسا' : "Parsa's AI Studio", icon: <Sparkles className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'model_discovery', label: isFa ? 'کشف مدل‌های رایگان' : 'Model Discovery', icon: <Cpu className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'site_health_tree', label: isFa ? 'درخت سلامت کل سایت' : 'Site Health Tree', icon: <Network className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'traffic_capacity', label: isFa ? 'مدیریت ترافیک و ظرفیت' : 'Traffic & Capacity', icon: <Gauge className="h-3.5 w-3.5 shrink-0" /> },
  ];

  const tabGroups: AdminTabGroup[] = [
    { id: 'settings', title: isFa ? 'تنظیمات سایت' : 'SITE SETTINGS', accent: 'cyan', items: settingsTabs },
    { id: 'cms', title: isFa ? 'مدیریت محتوا' : 'CONTENT MANAGER', accent: 'emerald', items: cmsTabs },
    { id: 'store', title: isFa ? 'فروشگاه و سفارش‌ها' : 'STOREFRONT & ORDERS', accent: 'amber', items: storeTabs },
    { id: 'ai_studio', title: isFa ? 'استودیو هوش مصنوعی' : 'AI STUDIO', accent: 'cyan', items: aiStudioTabs },
  ];

  const activeTabMeta =
    [...settingsTabs, ...cmsTabs, ...storeTabs, ...aiStudioTabs].find(
      (item) => item.id === activeTab
    ) ?? settingsTabs[0];
  const activeGroupMeta =
    tabGroups.find((g) => g.items.some((i) => i.id === activeTab)) ?? tabGroups[0];

  return { tabGroups, activeTabMeta, activeGroupMeta };
}
