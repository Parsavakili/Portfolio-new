import {
  CERTIFICATIONS,
  EDUCATION,
  EXPERIENCES,
  HERO_KPIS,
  IMAGES,
  LANGUAGES,
  PROFILE,
  PROJECTS,
  SKILL_GROUPS,
  TESTIMONIAL,
  WORKSHOPS,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type HeroKpi,
  type ImageAsset,
  type LanguageItem,
  type ProjectCategory,
  type ProjectItem,
  type SkillGroup,
  type WorkshopItem,
} from '../data/portfolio';
import {
  buildDefaultCmsItems,
  materializePortfolioBundle,
  mergeCmsItems,
  type MaterializedTestimonial,
} from '../cms/cmsMerger';
import type { CmsItemRecord, CustomSectionItem } from '../cms/cmsTypes';
import {
  useSpaceStore,
  type ArtifactMeta,
  type Language,
  type SectorIndex,
} from '../store/useSpaceStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

export interface SectionMetaItem {
  number: string;
  label: string;
  subtitle: string;
}

export interface PortfolioDataBundle {
  profile: Omit<typeof PROFILE, 'profileImage'> & { profileImage: ImageAsset };
  heroKpis: HeroKpi[];
  projects: ProjectItem[];
  experiences: ExperienceItem[];
  workshops: WorkshopItem[];
  education: EducationItem[];
  skillGroups: SkillGroup[];
  certifications: CertificationItem[];
  testimonial: Omit<typeof TESTIMONIAL, 'logo'> & { logo: ImageAsset };
  testimonials?: MaterializedTestimonial[];
  languages: LanguageItem[];
  customSections?: CustomSectionItem[];
}

export const CATEGORY_LABELS: Record<Language, Record<ProjectCategory, string>> = {
  en: {
    All: 'All',
    'Hardware & Automotive': 'Hardware & Automotive',
    'Embedded & Robotics': 'Embedded & Robotics',
    'Software & AI': 'Software & AI',
  },
  fa: {
    All: 'همه',
    'Hardware & Automotive': 'سخت‌افزار و خودرو',
    'Embedded & Robotics': 'نهفته و رباتیک',
    'Software & AI': 'نرم‌افزار و هوش مصنوعی',
  },
};

export const UI_STRINGS = {
  en: {
    documentTitle: 'Parsa Vakili — Embedded Systems & Automotive Hardware Engineer',
    loadingSimpleView: 'Loading Simple View...',
    loading3DScene: 'Loading 3D Scene',
    switchLangShort: 'فارسی',
    switchLangAria: 'Switch language to Persian',
    switchLangTitle: 'تغییر زبان به فارسی (Persian)',
    adminLabel: 'Admin',
    adminAria: 'Open Admin Settings Panel',
    adminTitle: 'Admin Panel — Site Settings',
    hud: {
      brandSubtitle: 'Embedded & Hardware Engineer',
      goToAboutAria: 'Go to About section',
      navAria: 'Portfolio sections',
      mobileNavAria: 'Mobile sections',
      stepperAria: 'Quick section jump',
      sections: {
        0: {
          number: '01',
          label: 'About',
          subtitle: 'Embedded Systems & Automotive Hardware Engineer',
        },
        1: {
          number: '02',
          label: 'Experience',
          subtitle: 'CROUSE PJS Co., Metable, IUST (7 TA Courses) & FardAmaan',
        },
        2: {
          number: '03',
          label: 'Projects',
          subtitle: 'Click any 3D model or card below to inspect details',
        },
        3: {
          number: '04',
          label: 'Skills & Edu',
          subtitle: 'Technical Stack, IUST Education & Languages',
        },
        4: {
          number: '05',
          label: 'Credentials',
          subtitle: 'Certifications, IUST Workshops & Manager Recommendation',
        },
        5: {
          number: '06',
          label: 'Contact',
          subtitle: 'Phone, Email, Telegram, Instagram & LinkedIn',
        },
      } as Record<SectorIndex, SectionMetaItem>,
      resetView: 'Reset View',
      resetViewAria: 'Reset 3D camera view',
      resetViewTitle: 'Reset 3D camera angle',
      orbitMap: 'Orbit Map',
      orbitMapAria: 'Orbit Map overview',
      orbitMapTitle: 'Zoom out to view the full 3D overview',
      free3D: 'Free 3D',
      flyOn: '3D Fly: ON',
      flyShortOn: 'Fly',
      flyShortOff: '3D',
      free3DAriaOn: 'Disable Free 3D Move',
      free3DAriaOff: 'Enable Free 3D Move',
      free3DTitleOn: 'Free 3D Move active (WASD, Wheel Fly, 360° Orbit, Pan & 3D Pad)',
      free3DTitleOff: 'Enable Free 3D Move controls (fly freely in 3D space)',
      hidePanel: 'Hide Panel',
      showInfo: 'Show Info',
      hidePanelAria: 'Hide info panel',
      showInfoAria: 'Show section details',
      hidePanelTitle: 'Hide info panel for full 3D view',
      showInfoTitle: 'Show section details',
      simpleView: 'Simple View',
      simpleViewShort: '2D',
      simpleViewAria: 'Switch to Simple View',
      simpleViewTitle: 'Switch to classic scrollable portfolio layout',
      cvShort: 'CV',
      dpadAria: '3D Free Movement Controls',
      moveForward: 'Move Forward (W)',
      moveLeft: 'Move Left (A)',
      moveRight: 'Move Right (D)',
      moveBackward: 'Move Backward (S)',
      moveUp: 'Move Up (E)',
      moveDown: 'Move Down (Q)',
      resetPos: 'Reset 3D Position',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      guideDrag: 'Drag to rotate · Right-drag or 2-finger to move',
      guideZoom: 'Pinch or +/− to zoom',
      guideClick: 'Click any 3D model to inspect',
      dismissGuide: 'Dismiss guide',
      detailsAria: 'Section details',
      hideDetailsAria: 'Hide details panel',
      sectionPrefix: 'SECTION',
      focusedPrefix: 'Focused:',
      reset: 'Reset',
      viewProjects: 'View Projects →',
      contactMe: 'Contact Me',
      downloadCv: 'Download CV',
      taCoursesHeader: (count: number) => `IUST TA COURSES (${count} CORE COURSES)`,
      openCard: 'Open →',
      moonsLabel: (count: number) => `${count} Skills`,
      educationHeader: (count: number) => `EDUCATION (${count})`,
      languagesHeader: (count: number) => `LANGUAGES (${count})`,
      certsTab: (count: number) => `Certs (${count})`,
      workshopsTab: 'Workshops',
      reviewTab: 'Review',
      instructorLabel: 'Instructor:',
      viewBtn: 'View',
      verifyCredential: 'Verify Credential',
      nextSection: 'Next Section:',
      jumpToPrefix: 'Jump to',
      footerHintFly: '3D Fly: WASD/QE · Wheel Fly · Drag to rotate · Right-drag to move',
      footerHintOrbit: 'Drag to rotate · Right-drag to move · Pinch / +− to zoom · Scroll sections',
      previous: 'Previous',
      next: 'Next',
    },
    reticle: {
      lockText: 'CLICK TO INSPECT',
    },
    contact: {
      kicker: 'Collaboration & Engineering Inquiries',
      title: 'Get in Touch',
      subtitle:
        'Open to embedded systems, automotive electronics, PCB design, and hardware R&D opportunities. Reach out via the form or any channel below.',
      hudIntro:
        'Open to embedded systems, automotive electronics, PCB design, and hardware R&D opportunities.',
      email: 'Email',
      phone: 'Phone',
      location: 'Location',
      copy: 'Copy',
      copied: 'Copied',
      copyUpper: 'COPY',
      copiedUpper: 'COPIED',
      sendEmail: 'Send Email',
      emailDirectly: 'EMAIL DIRECTLY',
      callNow: 'Call Now',
      callNowUpper: 'CALL NOW',
      downloadCv: 'Download CV',
      downloadResumePdf: 'DOWNLOAD RESUME (PDF)',
      telegram: 'Telegram',
      instagram: 'Instagram',
      linkedin: 'LinkedIn',
      github: 'GitHub',
      website: 'Website',
      personalWebsiteAria: 'Personal Website',
    },
    navbar: {
      primaryAria: 'Primary navigation',
      mobileAria: 'Mobile navigation',
      links: [
        { label: 'About', href: '#about' },
        { label: 'Projects', href: '#projects' },
        { label: 'Shop', href: '#shop' },
        { label: 'Blog', href: '#blog' },
        { label: 'Experience', href: '#experience' },
        { label: 'Teaching', href: '#teaching' },
        { label: 'Certifications', href: '#certifications' },
        { label: 'Testimonials', href: '#testimonials' },
        { label: 'Contact', href: '#contact' },
      ],
      cartAria: 'Open shopping cart',
      shopShort: 'Store',
      view3D: '3D View',
      disable3D: 'Disable 3D effects',
      enable3D: 'Enable 3D effects',
      scene3DOn: '3D Scene: On',
      scene3DOff: '3D Scene: Off',
      switchToLight: 'Switch to light mode',
      switchToDark: 'Switch to dark mode',
      downloadCv: 'Download CV',
      toggleMenu: 'Toggle navigation menu',
      sendEmailAria: 'Send Email',
      linkedinAria: 'LinkedIn Profile',
    },
    hero: {
      viewProjects: 'View Projects',
      contactMe: 'Contact Me',
      portraitLeft: 'B.Sc. Electrical Eng. · IUST',
      portraitRight: 'STM32 · CAN · PCB',
    },
    projects: {
      kicker: 'Selected Hardware & Systems Engineering',
      title: 'Featured Engineering Projects',
      subtitle:
        'End-to-end builds spanning automotive CAN diagnostics, Altium PCB layout, STM32 bare-metal firmware, autonomous robotics, and offline software tools.',
      filterAria: 'Filter projects by category',
      demo: 'Demo',
      viewMedia: (label?: string, idx?: number) =>
        label ? `View ${label}` : `View media ${(idx ?? 0) + 1}`,
      fullSpecs: 'Full Specifications',
      moreSpecs: (count: number) => `+${count} more specs`,
      modalPrefix: 'PROJECT INSPECTION //',
      closeModalAria: 'Close project details',
      videoLabel: 'Video',
      photoLabel: 'Photo',
      openFullscreen: 'Open Fullscreen',
      highlightsTitle: 'Engineering Highlights',
      stackTitle: 'Hardware & Software Stack',
    },
    experience: {
      kicker: 'Career & Academic Track',
      title: 'Professional Experience',
      subtitle:
        'Automotive infotainment hardware R&D, industrial board-level troubleshooting, PCB engineering, university teaching, and back-end systems.',
    },
    workshops: {
      kicker: 'Community Instruction & Technical Mentorship',
      title: 'Workshops & Technical Teaching',
      subtitle:
        'Beyond university teaching assistantships, I design and instruct practical engineering workshops hosted by the Electrical Engineering Scientific Association at IUST.',
      inspectPoster: 'Inspect Workshop Poster',
    },
    skillsEdu: {
      skillsKicker: 'Engineering Stack & Tooling',
      skillsTitle: 'Technical Skills',
      eduKicker: 'Academic Foundation',
      eduTitle: 'Education',
      langKicker: 'Communication',
      langTitle: 'Languages',
    },
    certifications: {
      kicker: 'Verified Credentials & Honors',
      title: 'Licenses, Certifications & Honors',
      subtitle:
        'Specialized training in STM32 CAN protocols, Altium Designer PCB engineering, embedded systems, competitive programming, and quantum computing.',
      instructor: 'Instructor:',
      credentialId: 'Credential ID:',
      preview: 'Preview',
      verifyCredential: 'Verify Credential',
    },
    testimonial: {
      kicker: 'Direct Engineering Endorsement',
      title: 'Recommendation',
    },
    footer: {
      copyright: '© 2026 Parsa Vakili',
      email: 'Email',
      top: 'Top',
    },
    rail: {
      aria: 'Section scroll rail',
      waypoints: [
        { id: 'about', label: 'About' },
        { id: 'projects', label: 'Projects' },
        { id: 'experience', label: 'Experience' },
        { id: 'teaching', label: 'Teaching' },
        { id: 'skills', label: 'Skills' },
        { id: 'certifications', label: 'Certs' },
        { id: 'testimonials', label: 'Review' },
        { id: 'contact', label: 'Contact' },
      ],
    },
    shop: {
      kicker: 'Hardware & Engineering Storefront',
      title: 'Hardware & Projects Store',
      subtitle:
        'Order custom-built hardware modules and selected engineering kits directly.',
      storefrontBadge: 'STOREFRONT',
      backToPortfolio: 'Portfolio',
      backToUniverse: '3D Universe',
      portfolioShort: '2D Portfolio',
      loadingStoreTitle: 'Loading Storefront...',
      emptyStoreTitle: 'No products are published in the store yet',
      emptyStoreDesc:
        'Selected hardware boards, modules, and engineering kits will appear here as they become available.',
      searchPlaceholder: 'Search boards, CAN adapters, SKU...',
      inStockOnly: 'In stock only',
      trackOrderBtn: 'Track Order',
      cartBtn: 'Cart',
      inStockLabel: (count: number) => `In Stock (${count})`,
      outOfStockLabel: 'Out of Stock',
      quickView: 'Specs & Details',
      addToCart: 'Add to Cart',
      addedFeedback: 'Added',
      emptyFiltered: 'No hardware items matched your search or filter.',
      resetFilters: 'Show All Hardware',
      specsTitle: 'Technical Specifications',
      variantTitle: 'Configuration / Option',
      leadTimeLabel: 'Dispatch',
      warrantyLabel: 'Warranty',
      quantityLabel: 'Quantity',
      cartTitle: 'Shopping Cart',
      checkoutTitle: 'Checkout & Shipping',
      receiptTitle: 'Order Confirmed',
      trackTitle: 'Track Your Order',
      emptyCart: 'Your cart is empty. Browse available hardware to add items.',
      browseStore: 'Browse Store',
      subtotal: 'Subtotal',
      shipping: 'Shipping',
      freeLabel: 'Free',
      total: 'Total',
      freeShippingUnlocked: 'Free standard shipping unlocked for this order.',
      freeShippingRemaining: (amt: string) => `Add ${amt} more for free standard shipping.`,
      proceedCheckout: 'Proceed to Checkout',
      backToCart: 'Back to Cart',
      placeOrder: 'Confirm & Place Order',
      placingOrder: 'Submitting Order...',
      customerName: 'Full Name',
      phone: 'Phone / Telegram Number',
      email: 'Email Address',
      city: 'City / Province',
      postalCode: 'Postal Code',
      address: 'Full Delivery Address',
      shippingMethod: 'Delivery Method',
      paymentMethod: 'Payment Preference',
      orderNotes: 'Technical / Delivery Notes (optional)',
      orderCodeLabel: 'Tracking Code',
      copyCode: 'Copy Code',
      copied: 'Copied',
      trackCodePlaceholder: 'Order code (e.g. PV-XXXXXX)',
      trackPhonePlaceholder: 'Phone number or last 4 digits',
      trackSubmit: 'Check Status',
      trackingBusy: 'Searching...',
      newOrderMore: 'Continue Shopping',
      viewTracking: 'Track This Order',
      wishlistAdd: 'Save to Wishlist',
      wishlistRemove: 'Remove from Wishlist',
      savedChip: (count: number) => `Saved (${count})`,
      shareBtn: 'Share',
      linkCopied: 'Link Copied',
      sortRating: 'Top Rated',
      lowStockLabel: (count: number) => `Only ${count} left`,
      recentlyViewedTitle: 'Recently Viewed',
      relatedProductsTitle: 'Related Hardware & Modules',
      reviewsTitle: 'Customer Reviews & Ratings',
      reviewsCountLabel: (count: number) =>
        count === 1 ? '1 review' : `${count} reviews`,
      noReviewsYet: 'No customer reviews yet. Be the first to share your experience.',
      writeReviewBtn: 'Write a Review',
      verifiedBuyerBadge: 'Verified Purchase',
      sellerReplyLabel: 'Seller Response',
    },
    lightbox: {
      closeViewer: 'Close image viewer',
      prevImage: 'Previous image',
      nextImage: 'Next image',
      inspectAlt: (alt: string) => `Inspect ${alt}`,
      openFullscreenAlt: (alt: string) => `Open fullscreen ${alt}`,
    },
  },
  fa: {
    documentTitle: 'پارسا وکیلی — مهندس سیستم‌های نهفته و سخت‌افزار خودرو',
    loadingSimpleView: 'در حال بارگذاری نمای ساده...',
    loading3DScene: 'در حال بارگذاری صحنه سه‌بعدی',
    switchLangShort: 'EN',
    switchLangAria: 'تغییر زبان به انگلیسی',
    switchLangTitle: 'Switch language to English',
    adminLabel: 'ادمین',
    adminAria: 'باز کردن پنل تنظیمات ادمین',
    adminTitle: 'پنل ادمین — تنظیمات سایت',
    hud: {
      brandSubtitle: 'مهندس سیستم‌های نهفته و سخت‌افزار',
      goToAboutAria: 'رفتن به بخش درباره من',
      navAria: 'بخش‌های پورتفولیو',
      mobileNavAria: 'بخش‌های موبایل',
      stepperAria: 'پرش سریع به بخش‌ها',
      sections: {
        0: {
          number: '۰۱',
          label: 'درباره من',
          subtitle: 'مهندس سیستم‌های نهفته و سخت‌افزار الکترونیک خودرو',
        },
        1: {
          number: '۰۲',
          label: 'تجربه کاری',
          subtitle: 'کروز، متابل، دانشگاه علم و صنعت (۷ درس حل تمرین) و فردامان',
        },
        2: {
          number: '۰۳',
          label: 'پروژه‌ها',
          subtitle: 'برای مشاهده جزئیات، روی هر مدل سه‌بعدی یا کارت زیر کلیک کنید',
        },
        3: {
          number: '۰۴',
          label: 'مهارت و تحصیل',
          subtitle: 'تخصص‌های فنی، تحصیلات در علم و صنعت و زبان‌ها',
        },
        4: {
          number: '۰۵',
          label: 'مدارک و تدریس',
          subtitle: 'گواهینامه‌ها، کارگاه‌های علمی و توصیه‌نامه مدیر مستقیم',
        },
        5: {
          number: '۰۶',
          label: 'تماس با من',
          subtitle: 'تلفن، ایمیل، تلگرام، اینستاگرام و لینکدین',
        },
      } as Record<SectorIndex, SectionMetaItem>,
      resetView: 'بازنشانی دید',
      resetViewAria: 'بازنشانی زاویه دوربین سه‌بعدی',
      resetViewTitle: 'بازنشانی زاویه دوربین سه‌بعدی',
      orbitMap: 'نمای کلی مدار',
      orbitMapAria: 'نمای کلی مدار سه‌بعدی',
      orbitMapTitle: 'مشاهده نمای کلی همه بخش‌ها در فضای سه‌بعدی',
      free3D: 'حرکت آزاد',
      flyOn: 'حرکت آزاد: فعال',
      flyShortOn: 'آزاد',
      flyShortOff: 'سه‌بعدی',
      free3DAriaOn: 'غیرفعال کردن حرکت آزاد سه‌بعدی',
      free3DAriaOff: 'فعال کردن حرکت آزاد سه‌بعدی',
      free3DTitleOn: 'حرکت آزاد فعال است (WASD، اسکرول، چرخش ۳۶۰ درجه و کنترلر روی صفحه)',
      free3DTitleOff: 'فعال‌سازی حرکت آزاد در فضای سه‌بعدی',
      hidePanel: 'بستن پنل',
      showInfo: 'نمایش اطلاعات',
      hidePanelAria: 'پنهان کردن پنل اطلاعات',
      showInfoAria: 'نمایش جزئیات بخش',
      hidePanelTitle: 'بستن پنل برای دید کامل سه‌بعدی',
      showInfoTitle: 'باز کردن پنل اطلاعات بخش',
      simpleView: 'نمای ساده',
      simpleViewShort: 'دوبعدی',
      simpleViewAria: 'تغییر به نمای ساده دوبعدی',
      simpleViewTitle: 'نمایش کلاسیک و اسکرول‌پذیر پورتفولیو',
      cvShort: 'رزومه',
      dpadAria: 'کنترل‌های حرکت آزاد سه‌بعدی',
      moveForward: 'حرکت به جلو (W)',
      moveLeft: 'حرکت به چپ (A)',
      moveRight: 'حرکت به راست (D)',
      moveBackward: 'حرکت به عقب (S)',
      moveUp: 'حرکت به بالا (E)',
      moveDown: 'حرکت به پایین (Q)',
      resetPos: 'بازنشانی موقعیت سه‌بعدی',
      zoomIn: 'بزرگ‌نمایی',
      zoomOut: 'کوچک‌نمایی',
      guideDrag: 'برای چرخش بکشید · کلیک راست یا دو انگشت برای جابه‌جایی',
      guideZoom: 'بزرگ‌نمایی با دو انگشت یا +/−',
      guideClick: 'روی هر مدل سه‌بعدی کلیک کنید',
      dismissGuide: 'بستن راهنما',
      detailsAria: 'جزئیات بخش',
      hideDetailsAria: 'بستن پنل جزئیات',
      sectionPrefix: 'بخش',
      focusedPrefix: 'متمرکز روی:',
      reset: 'بازنشانی',
      viewProjects: 'مشاهده پروژه‌ها ←',
      contactMe: 'تماس با من',
      downloadCv: 'دانلود رزومه',
      taCoursesHeader: (count: number) => `دروس حل تمرین در دانشگاه علم و صنعت (${count} درس اصلی)`,
      openCard: 'مشاهده ←',
      moonsLabel: (count: number) => `${count} مهارت`,
      educationHeader: (count: number) => `تحصیلات (${count} مقطع)`,
      languagesHeader: (count: number) => `زبان‌ها (${count} زبان)`,
      certsTab: (count: number) => `مدارک (${count})`,
      workshopsTab: 'کارگاه‌ها',
      reviewTab: 'توصیه‌نامه',
      instructorLabel: 'مدرس:',
      viewBtn: 'نمایش',
      verifyCredential: 'استعلام مدرک',
      nextSection: 'بخش بعدی:',
      jumpToPrefix: 'پرش به',
      footerHintFly: 'حرکت آزاد: WASD/QE · اسکرول · کشیدن برای چرخش · کلیک راست برای جابه‌جایی',
      footerHintOrbit: 'برای چرخش بکشید · کلیک راست برای جابه‌جایی · بزرگ‌نمایی با +/− · اسکرول بین بخش‌ها',
      previous: 'قبلی',
      next: 'بعدی',
    },
    reticle: {
      lockText: 'برای مشاهده جزئیات کلیک کنید',
    },
    contact: {
      kicker: 'همکاری و پروژه‌های مهندسی',
      title: 'ارتباط با من',
      subtitle:
        'برای همکاری در پروژه‌های سیستم‌های نهفته، الکترونیک خودرو، طراحی PCB و تحقیق و توسعه سخت‌افزار، از طریق فرم یا راه‌های زیر در ارتباط باشید.',
      hudIntro:
        'برای همکاری در سیستم‌های نهفته، الکترونیک خودرو و طراحی PCB می‌توانید از راه‌های زیر در ارتباط باشید.',
      email: 'ایمیل',
      phone: 'شماره تماس',
      location: 'موقعیت مکانی',
      copy: 'کپی',
      copied: 'کپی شد',
      copyUpper: 'کپی',
      copiedUpper: 'کپی شد',
      sendEmail: 'ارسال ایمیل',
      emailDirectly: 'ارسال ایمیل مستقیم',
      callNow: 'تماس مستقیم',
      callNowUpper: 'تماس مستقیم',
      downloadCv: 'دانلود رزومه',
      downloadResumePdf: 'دانلود فایل رزومه (PDF)',
      telegram: 'تلگرام',
      instagram: 'اینستاگرام',
      linkedin: 'لینکدین',
      github: 'گیت‌هاب',
      website: 'وب‌سایت',
      personalWebsiteAria: 'وب‌سایت شخصی',
    },
    navbar: {
      primaryAria: 'منوی اصلی',
      mobileAria: 'منوی موبایل',
      links: [
        { label: 'درباره من', href: '#about' },
        { label: 'پروژه‌ها', href: '#projects' },
        { label: 'فروشگاه', href: '#shop' },
        { label: 'وبلاگ', href: '#blog' },
        { label: 'تجربه کاری', href: '#experience' },
        { label: 'کارگاه‌ها', href: '#teaching' },
        { label: 'مدارک', href: '#certifications' },
        { label: 'توصیه‌نامه', href: '#testimonials' },
        { label: 'تماس', href: '#contact' },
      ],
      cartAria: 'باز کردن سبد خرید',
      shopShort: 'فروشگاه',
      view3D: 'نمای سه‌بعدی',
      disable3D: 'غیرفعال کردن افکت‌های سه‌بعدی',
      enable3D: 'فعال کردن افکت‌های سه‌بعدی',
      scene3DOn: 'نمای سه‌بعدی: روشن',
      scene3DOff: 'نمای سه‌بعدی: خاموش',
      switchToLight: 'تغییر به تم روشن',
      switchToDark: 'تغییر به تم تیره',
      downloadCv: 'دانلود رزومه',
      toggleMenu: 'باز و بسته کردن منو',
      sendEmailAria: 'ارسال ایمیل',
      linkedinAria: 'پروفایل لینکدین',
    },
    hero: {
      viewProjects: 'مشاهده پروژه‌ها',
      contactMe: 'تماس با من',
      portraitLeft: 'کارشناسی مهندسی برق · علم و صنعت',
      portraitRight: 'STM32 · CAN · PCB',
    },
    projects: {
      kicker: 'گزیده پروژه‌های سخت‌افزاری و سیستم‌ها',
      title: 'پروژه‌های شاخص مهندسی',
      subtitle:
        'طراحی و پیاده‌سازی صفر تا صد در حوزه عیب‌یابی شبکه CAN خودرو، طراحی PCB با آلتیوم، فریم‌ور STM32، رباتیک خودران و ابزارهای نرم‌افزاری آفلاین.',
      filterAria: 'فیلتر پروژه‌ها بر اساس دسته‌بندی',
      demo: 'دمو',
      viewMedia: (label?: string, idx?: number) =>
        label ? `مشاهده ${label}` : `مشاهده رسانه ${(idx ?? 0) + 1}`,
      fullSpecs: 'مشخصات کامل',
      moreSpecs: (count: number) => `+${count} ویژگی دیگر`,
      modalPrefix: 'بررسی پروژه //',
      closeModalAria: 'بستن جزئیات پروژه',
      videoLabel: 'ویدیو',
      photoLabel: 'تصویر',
      openFullscreen: 'نمایش تمام‌صفحه',
      highlightsTitle: 'ویژگی‌ها و دستاوردهای مهندسی',
      stackTitle: 'تکنولوژی‌های سخت‌افزاری و نرم‌افزاری',
    },
    experience: {
      kicker: 'مسیر حرفه‌ای و دانشگاهی',
      title: 'سوابق کاری و آموزشی',
      subtitle:
        'تحقیق و توسعه سخت‌افزار مالتی‌مدیا خودرو، عیب‌یابی بردهای صنعتی در سطح قطعه، طراحی PCB، تدریس دانشگاهی و توسعه بک‌اند.',
    },
    workshops: {
      kicker: 'تدریس تخصصی و آموزش در انجمن علمی',
      title: 'کارگاه‌ها و تدریس فنی',
      subtitle:
        'علاوه بر دستیاری آموزشی در دانشگاه، طراحی و تدریس کارگاه‌های عملی مهندسی را با همکاری انجمن علمی مهندسی برق دانشگاه علم و صنعت ایران بر عهده داشته‌ام.',
      inspectPoster: 'مشاهده پوستر کارگاه',
    },
    skillsEdu: {
      skillsKicker: 'ابزارها و مهارت‌های تخصصی',
      skillsTitle: 'مهارت‌های فنی',
      eduKicker: 'پایه علمی و دانشگاهی',
      eduTitle: 'تحصیلات',
      langKicker: 'مهارت‌های ارتباطی',
      langTitle: 'زبان‌ها',
    },
    certifications: {
      kicker: 'گواهینامه‌ها و افتخارات معتبر',
      title: 'مدارک، دوره‌ها و افتخارات',
      subtitle:
        'دوره‌های تخصصی پروتکل CAN روی STM32، طراحی پیشرفته PCB با Altium Designer، سیستم‌های نهفته، برنامه‌نویسی رقابتی و رایانش کوانتومی.',
      instructor: 'مدرس:',
      credentialId: 'شناسه مدرک:',
      preview: 'پیش‌نمایش',
      verifyCredential: 'استعلام مدرک',
    },
    testimonial: {
      kicker: 'تأییدیه مستقیم مهندسی',
      title: 'توصیه‌نامه',
    },
    footer: {
      copyright: '© ۲۰۲۶ پارسا وکیلی',
      email: 'ایمیل',
      top: 'بالای صفحه',
    },
    rail: {
      aria: 'نوار پیمایش بخش‌ها',
      waypoints: [
        { id: 'about', label: 'درباره' },
        { id: 'projects', label: 'پروژه‌ها' },
        { id: 'experience', label: 'تجربه' },
        { id: 'teaching', label: 'کارگاه‌ها' },
        { id: 'skills', label: 'مهارت‌ها' },
        { id: 'certifications', label: 'مدارک' },
        { id: 'testimonials', label: 'توصیه‌نامه' },
        { id: 'contact', label: 'تماس' },
      ],
    },
    shop: {
      kicker: 'فروشگاه سخت‌افزار و پروژه‌ها',
      title: 'فروشگاه پروژه‌ها و محصولات مهندسی',
      subtitle:
        'سفارش مستقیم سخت‌افزارها، بردها و کیت‌های مهندسی منتخب.',
      storefrontBadge: 'فروشگاه اختصاصی',
      backToPortfolio: 'بازگشت به پورتفولیو',
      backToUniverse: 'بازگشت به منظومه',
      portfolioShort: 'نمای پورتفولیو',
      loadingStoreTitle: 'در حال بارگذاری فروشگاه...',
      emptyStoreTitle: 'هنوز محصولی در فروشگاه ثبت نشده است',
      emptyStoreDesc:
        'بردها، ماژول‌ها و کیت‌های مهندسی منتخب پس از آماده‌سازی در این بخش عرضه خواهند شد.',
      searchPlaceholder: 'جستجو در محصولات، کد کالا یا ویژگی...',
      inStockOnly: 'فقط موجودها',
      trackOrderBtn: 'پیگیری سفارش',
      cartBtn: 'سبد خرید',
      inStockLabel: (count: number) => `موجود (${count})`,
      outOfStockLabel: 'ناموجود',
      quickView: 'مشخصات و بررسی',
      addToCart: 'افزودن به سبد',
      addedFeedback: 'اضافه شد',
      emptyFiltered: 'محصولی با فیلتر یا عبارت جستجوی شما پیدا نشد.',
      resetFilters: 'نمایش همه محصولات',
      specsTitle: 'مشخصات فنی و سخت‌افزاری',
      variantTitle: 'انتخاب پیکربندی / نسخه',
      leadTimeLabel: 'زمان ارسال',
      warrantyLabel: 'پشتیبانی و ضمانت',
      quantityLabel: 'تعداد',
      cartTitle: 'سبد خرید',
      checkoutTitle: 'تکمیل اطلاعات و ثبت سفارش',
      receiptTitle: 'سفارش با موفقیت ثبت شد',
      trackTitle: 'پیگیری وضعیت سفارش',
      emptyCart: 'سبد خرید شما خالی است.',
      browseStore: 'مشاهده محصولات',
      subtotal: 'جمع کالاها',
      shipping: 'هزینه ارسال',
      freeLabel: 'رایگان',
      total: 'مبلغ قابل پرداخت',
      freeShippingUnlocked: 'ارسال پستی استاندارد برای این سفارش رایگان شد.',
      freeShippingRemaining: (amt: string) =>
        `با افزودن ${amt} دیگر، ارسال پستی استاندارد رایگان می‌شود.`,
      proceedCheckout: 'ادامه و ثبت سفارش',
      backToCart: 'بازگشت به سبد خرید',
      placeOrder: 'تأیید و ثبت نهایی سفارش',
      placingOrder: 'در حال ثبت سفارش...',
      customerName: 'نام و نام خانوادگی',
      phone: 'شماره تماس / تلگرام',
      email: 'آدرس ایمیل',
      city: 'شهر / استان',
      postalCode: 'کد پستی',
      address: 'نشانی کامل تحویل',
      shippingMethod: 'روش ارسال',
      paymentMethod: 'روش پرداخت / تسویه',
      orderNotes: 'توضیحات فنی یا زمان تحویل (اختیاری)',
      orderCodeLabel: 'کد رهگیری سفارش',
      copyCode: 'کپی کد',
      copied: 'کپی شد',
      trackCodePlaceholder: 'کد رهگیری (مثلاً PV-XXXXXX)',
      trackPhonePlaceholder: 'شماره تماس یا ۴ رقم آخر شماره',
      trackSubmit: 'بررسی وضعیت',
      trackingBusy: 'در حال استعلام...',
      newOrderMore: 'بازگشت به فروشگاه',
      viewTracking: 'پیگیری این سفارش',
      wishlistAdd: 'افزودن به علاقه‌مندی‌ها',
      wishlistRemove: 'حذف از علاقه‌مندی‌ها',
      savedChip: (count: number) => `علاقه‌مندی (${count})`,
      shareBtn: 'اشتراک‌گذاری',
      linkCopied: 'لینک کپی شد',
      sortRating: 'بیشترین امتیاز',
      lowStockLabel: (count: number) => `تنها ${count} عدد باقی‌مانده`,
      recentlyViewedTitle: 'محصولات دیده‌شده اخیر',
      relatedProductsTitle: 'محصولات مرتبط و مکمل',
      reviewsTitle: 'نظرات و امتیازدهی مشتریان',
      reviewsCountLabel: (count: number) => `${count} نظر`,
      noReviewsYet: 'هنوز نظری ثبت نشده است. اولین نفری باشید که دیدگاه خود را ثبت می‌کند.',
      writeReviewBtn: 'ثبت نظر و امتیاز',
      verifiedBuyerBadge: 'خریدار تأییدشده',
      sellerReplyLabel: 'پاسخ فروشنده',
    },
    lightbox: {
      closeViewer: 'بستن نمایشگر تصویر',
      prevImage: 'تصویر قبلی',
      nextImage: 'تصویر بعدی',
      inspectAlt: (alt: string) => `بزرگ‌نمایی ${alt}`,
      openFullscreenAlt: (alt: string) => `نمایش تمام‌صفحه ${alt}`,
    },
  },
} as const;

const FA_DATA: PortfolioDataBundle = {
  profile: {
    ...PROFILE,
    name: 'پارسا وکیلی',
    headline:
      'توسعه‌دهنده سیستم‌های نهفته و سخت‌افزار | الکترونیک خودرو (CAN / STM32) • طراحی PCB (آلتیوم) • برنامه‌نویسی Bare-Metal C/C++',
    bio: 'دانشجوی کارشناسی مهندسی برق (گرایش الکترونیک) در دانشگاه علم و صنعت ایران و مهندس سابق تحقیق و توسعه سیستم‌های مالتی‌مدیای خودرو در شرکت کروز هستم. در طراحی و راه‌اندازی کامل سیستم‌های سخت‌افزاری و نهفته—از شماتیک، بردهای PCB دولایه و چندلایه با استاندارد DFM و مدارهای حفاظتی صنعتی تا فریم‌ور Bare-Metal روی ARM/STM32، عیب‌یابی شبکه CAN و ابزارهای نرم‌افزاری آفلاین—فعالیت می‌کنم.',
    location: 'تهران، ایران',
    profileImage: {
      ...PROFILE.profileImage,
      alt: 'پارسا وکیلی — توسعه‌دهنده سیستم‌های نهفته و سخت‌افزار',
      caption: 'پارسا وکیلی — تهران، ایران',
    },
  },
  heroKpis: [
    {
      metric: '+۳.۵ سال',
      title: 'دستیار آموزشی (TA) در علم و صنعت',
      detail: 'تدریس حل تمرین و مدیریت ۷ درس اصلی کارشناسی برق و کامپیوتر',
    },
    {
      metric: 'شرکت کروز',
      title: 'تحقیق و توسعه مالتی‌مدیا خودرو',
      detail: 'عیب‌یابی شبکه CAN، کلاسترهای دیجیتال STM32 و تست سخت‌افزار',
    },
    {
      metric: 'صفر تا صد',
      title: 'فرآیند کامل راه‌اندازی سخت‌افزار',
      detail: 'شماتیک ← طراحی PCB ← فریم‌ور Bare-Metal ← تست و اعتبارسنجی',
    },
  ],
  projects: [
    {
      ...PROJECTS[0],
      title: 'MiniCCS — مبدل جیبی صنعتی USB به CAN و رابط عیب‌یابی خودرو',
      organization: 'شرکت صنایع تولیدی کروز (CROUSE PJS Co.)',
      tagline:
        'ابزار کامل عیب‌یابی و پایش شبکه CAN در ابعاد یک فلش‌مموری برای لپ‌تاپ و گوشی‌های OTG.',
      highlights: [
        {
          label: 'ارتباط دوطرفه کامل CAN',
          text: 'پایش فعال گذرگاه، شنود بسته‌های خام، تزریق دقیق فریم و شبیه‌سازی ECU.',
        },
        {
          label: 'پشتیبانی دوگانه PHY',
          text: 'ترنسیورهای سخت‌افزاری مجتمع برای هر دو استاندارد High-Speed CAN و Fault-Tolerant Low-Speed CAN.',
        },
        {
          label: 'حفاظت سطح صنعتی',
          text: 'دیودهای TVS برای حفاظت در برابر تخلیه الکترواستاتیک (ESD) و مقاومت‌های ترمینیشن پرتوان ۱۲۰۶ برای تحمل نویزهای گذرا و اتصال کوتاه به باتری.',
        },
        {
          label: 'طراحی برای تولید (DFM) و پایداری',
          text: 'طراحی برد دولایه در Altium Designer، بهینه‌شده برای تولید داخلی با بازده بالا و صفحه زمین یکپارچه (معماری STM32F103 / Geehy F103 و مبدل CH340).',
        },
        {
          label: 'فریم‌ور Bare-Metal',
          text: 'درایورهای سطح رجیستر UART با تأخیر بسیار کم، بافر حلقوی (Ring Buffer) و زمان‌بند دوره‌ای قطعی برای ارسال بدون خطای فریم‌ها.',
        },
        {
          label: 'اجرای کامل صفر تا صد',
          text: 'طراحی شماتیک، چیدمان PCB، راه‌اندازی اولیه برد، عیب‌یابی و آزمون آزمایشگاهی.',
        },
      ],
      images: [
        {
          ...PROJECTS[0].images[0],
          label: 'رندر سه‌بعدی PCB',
          alt: 'رندر سه‌بعدی برد MiniCCS نسخه ۱ در Altium Designer شامل کانکتور USB-A، میکروکنترلر STM32 و ترمینال ۴ پین CAN',
          caption: 'MiniCCS نسخه ۱ — نمای سه‌بعدی مونتاژ PCB در آلتیوم (USB-A، STM32، LEDهای وضعیت و ترمینال CAN)',
        },
        {
          ...PROJECTS[0].images[1],
          label: 'لایه رویی PCB',
          alt: 'چیدمان لایه رویی برد MiniCCS در Altium Designer شامل STM32 چرخیده، پدهای SWD و جامپر CANRES',
          caption: 'MiniCCS نسخه ۱ — لایه رویی برد (STM32، هدر دیباگ SWD، BOOT0، CANRES و حفاظت DO-214AC)',
        },
        {
          ...PROJECTS[0].images[2],
          label: 'لایه زیرین PCB',
          alt: 'چیدمان لایه زیرین برد MiniCCS شامل ترنسیور CAN، سلف تغذیه، مقاومت ترمینیشن و دیودهای ESD',
          caption: 'MiniCCS نسخه ۱ — لایه زیرین برد (ترنسیور U2 CAN، مقاومت RCAN، سلف L1 و دیودهای حفاظتی ESD)',
        },
      ],
    },
    {
      ...PROJECTS[1],
      title: 'کلاستر دیجیتال خودرو (Automotive Digital Instrument Cluster)',
      organization: 'شرکت صنایع تولیدی کروز (CROUSE PJS Co.)',
      tagline:
        'صفحه کیلومتر دیجیتال خودرو مبتنی بر میکروکنترلر ARM با اتصال مستقیم به شبکه CAN و گرافیک بی‌درنگ LCD.',
      highlights: [
        {
          text: 'برنامه‌نویسی میکروکنترلرهای ARM (STM32) برای ارتباط با شبکه‌های CAN خودرو و راه‌اندازی نمایشگرهای LCD با فریم‌ورک TouchGFX.',
        },
        {
          text: 'شبیه‌سازی، اعتبارسنجی و تست پیام‌های CAN و سناریوهای عیب‌یابی خودرویی با استفاده از Vector CANoe و Simulink.',
        },
      ],
      images: [
        {
          ...PROJECTS[1].images[0],
          label: 'چیدمان تست آزمایشگاهی',
          alt: 'کلاستر دیجیتال خودرو روشن روی میز تست تحقیق و توسعه کروز همراه با STM32F103 و Vector CANoe',
          caption: 'میز تست R&D کروز — کلاستر خودرو متصل به STM32F103، برد رابط CAN اختصاصی و Vector CANoe',
        },
        {
          ...PROJECTS[1].images[1],
          label: 'ویدیوی دموی زنده',
          alt: 'ویدیوی دموی زنده کنترل عقربه‌ها، چراغ‌های هشدار و نمایشگر کلاستر خودرو روی شبکه CAN',
          caption: 'دموی زنده شبکه CAN — کنترل چراغ‌ها، آمپرها و LCD کلاستر از طریق STM32F103 و Vector CANoe',
        },
      ],
    },
    {
      ...PROJECTS[2],
      title: 'Magma Agent — دستیار صوتی آفلاین برای ویندوز',
      organization: 'پروژه شخصی — magma.co',
      tagline:
        'دستیار صوتی سبک، آفلاین و حافظ حریم خصوصی برای سیستم‌های ویندوزی.',
      highlights: [
        {
          text: 'فعال‌سازی با عبارت «Magma» برای کنترل صوتی رسانه و صدا (پخش، توقف، قطعه بعدی و قبلی، تنظیم بلندی صدا) بدون تغییر پنجره یا نیاز به اینترنت.',
        },
        {
          text: 'دارای تنظیم آستانه تشخیص گوینده، زمان‌بندی حالت آماده، انتخاب میکروفون ورودی و گزارش زنده فعالیت‌ها در قالب یک فایل نصبی سبک برای ویندوز.',
        },
      ],
      images: [
        {
          ...PROJECTS[2].images[0],
          label: 'نمای دسکتاپ',
          alt: 'اجرای نرم‌افزار Magma Music Agent روی لپ‌تاپ ویندوزی در بخش کنترل',
          caption: 'Magma Music Agent — اجرای زنده روی ویندوز با کنترل صوتی بدون دست و عبارت فعال‌سازی magma',
        },
        {
          ...PROJECTS[2].images[1],
          label: 'ویدیوی دموی زنده',
          alt: 'ویدیوی تست زنده دستورات صوتی Magma Music Agent',
          caption: 'Magma Music Agent — دموی زنده دستورات صوتی (پخش، بعدی، قبلی، صدای ۵۰ و توقف)',
        },
        {
          ...PROJECTS[2].images[2],
          label: 'بخش کنترل',
          alt: 'رابط کاربری بخش کنترل در Magma Music Agent با دکمه‌های شروع و توقف و فهرست دستورات',
          caption: 'Magma Music Agent — پنل کنترل با مدیریت موتور پردازش، راهنمای دستورات و حالت System Tray',
        },
        {
          ...PROJECTS[2].images[3],
          label: 'بخش تنظیمات',
          alt: 'بخش تنظیمات در Magma Music Agent شامل آستانه تشخیص گوینده و انتخاب میکروفون',
          caption: 'Magma Music Agent — پنل تنظیمات (آستانه تأیید گوینده، زمان آماده‌باش و انتخاب ورودی صدا)',
        },
        {
          ...PROJECTS[2].images[4],
          label: 'پروفایل صوتی',
          alt: 'بخش پروفایل صوتی Magma Music Agent برای ثبت و مدیریت صدای کاربر',
          caption: 'Magma Music Agent — ثبت پروفایل صوتی برای احراز هویت خصوصی گوینده',
        },
      ],
    },
    {
      ...PROJECTS[3],
      title: 'ربات هوشمند مسیریاب با کنترل PID و تشخیص مانع',
      organization: 'برگزیده نمایشگاه سیزدهمین جشنواره حرکت دانشگاه علم و صنعت',
      tagline:
        'ربات خودران مبتنی بر میکروکنترلر با قابلیت دنبال کردن مسیر و اجتناب از موانع.',
      highlights: [
        {
          text: 'پیاده‌سازی کنترل حلقه‌بسته PID برای حرکت نرم روی مسیر، تشخیص مانع با حسگر اولتراسونیک و تنظیم زنده سرعت از طریق بلوتوث.',
        },
        {
          text: 'رفع چالش‌های تغذیه (راه‌اندازی موتورهای ۱۲ ولتی با باتری ۸.۲ ولتی) و عیب‌یابی پروتکل ارتباطی بلوتوث.',
        },
      ],
      images: [
        {
          ...PROJECTS[3].images[0],
          label: 'شاسی سخت‌افزار',
          alt: 'شاسی ربات مسیریاب هوشمند مجهز به Arduino Mega 2560، حسگر اولتراسونیک و آرایه حسگر مادون‌قرمز',
          caption: 'ربات هوشمند مسیریاب — آردوینو مگا ۲۵۶۰، آرایه حسگر IR و ماژول اولتراسونیک در سیزدهمین جشنواره حرکت',
        },
        {
          ...PROJECTS[3].images[1],
          label: 'تست بلوتوث و مانع',
          alt: 'تست ربات مسیریاب هوشمند با اپلیکیشن ترمینال بلوتوث موبایل و حسگر تشخیص مانع',
          caption: 'تست زنده کنترل از طریق ترمینال بلوتوث، تنظیم سرعت و اجتناب از مانع با حسگر اولتراسونیک',
        },
      ],
    },
    {
      ...PROJECTS[4],
      title: 'سیستم تشخیص چهره بی‌درنگ (Real-Time Face Recognition)',
      organization: 'پروژه بینایی ماشین',
      tagline:
        'شناسایی، تطبیق و ثبت خودکار چهره‌ها از طریق وب‌کم در لحظه با فیلتر خودکار کیفیت تصویر.',
      highlights: [
        {
          text: 'تشخیص و تطبیق بی‌درنگ چهره‌ها با پایگاه داده کدگذاری‌شده از طریق OpenCV و کتابخانه face_recognition.',
        },
        {
          text: 'ثبت خودکار چهره‌های جدید با فیلتر سنجش وضوح برای حذف فریم‌های تار و کاهش مقیاس تصویر جهت اجرای روان و بی‌درنگ.',
        },
      ],
      images: [
        {
          ...PROJECTS[4].images[0],
          label: 'دموی تشخیص زنده',
          alt: 'سیستم تشخیص چهره زنده در OpenCV با تشخیص هم‌زمان چند چهره و کادرگذاری',
          caption: 'تشخیص چهره بی‌درنگ — شناسایی هم‌زمان چند چهره در OpenCV و ثبت خودکار در known_faces',
        },
      ],
    },
    {
      ...PROJECTS[5],
      title: 'میکروفون استریوی ماژولار کلاسی (تولید بیش از ۵۰ دستگاه)',
      organization: 'اولین محصول سخت‌افزاری — پایه دهم دبیرستان',
      tagline:
        'سخت‌افزار میکروفون استریوی دوکپسوله مقاوم و قابل تعمیر برای حل مشکل افت کیفیت صدای کلاس‌های آنلاین دوران کرونا.',
      highlights: [
        {
          text: 'تحلیل نقاط ضعف میکروفون‌های یقه‌ای معمولی (پارگی سیم، صدای ضعیف مونو و قطعات غیرقابل تعویض) و طراحی میکروفون استریوی مقاوم با ماژول تقویت‌کننده و جک ۳.۵ میلی‌متری قابل تعویض.',
        },
        {
          text: 'تأمین سفارش اولیه ۵۰ دستگاه برای دبیرستان علامه جعفری (سمپاد) و گسترش فروش به مدارس و دبیران دیگر.',
        },
      ],
      images: [
        {
          ...PROJECTS[5].images[0],
          label: 'میکروفون استریو و جک AUX',
          alt: 'بدنه میکروفون استریوی ماژولار کلاسی شامل کلید پاور و جک ۳.۵ میلی‌متری AUX قابل تعویض',
          caption: 'میکروفون استریوی ماژولار کلاسی — بدنه جمع‌وجور با کلید پاور و جک AUX قابل تعویض (تولید +۵۰ دستگاه)',
        },
      ],
    },
  ],
  experiences: [
    {
      ...EXPERIENCES[0],
      company: 'شرکت صنایع تولیدی کروز (CROUSE PJS Co.)',
      role: 'مهندس تحقیق و توسعه مالتی‌مدیا خودرو (تیم سیستم واحد Infotainment)',
      duration: 'تیر ۱۴۰۵ – مهر ۱۴۰۵ (۴ ماه)',
      location: 'تهران، ایران',
      summaryPoints: [
        'طراحی مدارهای الکترونیکی و معماری سخت‌افزار برای سیستم‌های مالتی‌مدیا و Infotainment خودرو.',
        'توسعه و یکپارچه‌سازی سیستم‌های دیجیتال، میکروکنترلرهای ARM/STM32 و راهکارهای مبتنی بر FPGA برای نمایشگرهای هوشمند و پنل‌های کنترلی خودرو.',
        'طراحی و اعتبارسنجی مبدل شبکه CAN (پروژه MiniCCS) و سیستم‌های کلاستر دیجیتال با Altium Designer، Vector CANoe، TouchGFX و زبان Bare-Metal Embedded C.',
      ],
    },
    {
      ...EXPERIENCES[1],
      company: 'شرکت صنایع تولیدی کروز (CROUSE PJS Co.)',
      role: 'واحد فنی و نگهداری (تعمیر و عیب‌یابی سخت‌افزار صنعتی)',
      duration: 'خرداد ۱۴۰۵ (۱ ماه)',
      location: 'تهران، ایران',
      summaryPoints: [
        'طراحی، عیب‌یابی و نگهداری مدارهای الکترونیکی پیشرفته و بردهای کنترل صنعتی.',
        'برنامه‌ریزی و پیکربندی سیستم‌های دیجیتال پیچیده.',
        'انجام تعمیرات سخت‌افزاری در سطح قطعه (Component-Level) با تمرکز بر FPGAها، لحیم‌کاری دقیق SMD و آی‌سی‌های پیشرفته.',
      ],
    },
    {
      ...EXPERIENCES[2],
      company: 'متابل (Metable)',
      role: 'مهندس الکترونیک',
      duration: 'فروردین ۱۴۰۴ – مرداد ۱۴۰۵ (۱ سال و ۵ ماه)',
      location: 'تهران، ایران',
      summaryPoints: [
        'طراحی برد مدار چاپی (PCB)، توسعه سیستم‌های مبتنی بر میکروکنترلر و مهندسی سخت‌افزار نهفته.',
      ],
    },
    {
      ...EXPERIENCES[3],
      company: 'دانشگاه علم و صنعت ایران (IUST)',
      role: 'دستیار آموزشی (Teaching Assistant)',
      duration: 'دی ۱۴۰۱ – شهریور ۱۴۰۵ (۳ سال و ۹ ماه)',
      location: 'تهران، ایران',
      summaryPoints: [
        'دستیار آموزشی در ۷ درس اصلی کارشناسی مهندسی برق و کامپیوتر؛ شامل طراحی تمرین، برگزاری کلاس‌های حل تمرین، تصحیح و مدیریت سامانه Quera.',
      ],
      taCourses: [
        {
          course: 'مدارهای الکترونیکی ۲',
          period: 'شهریور ۱۴۰۴ – شهریور ۱۴۰۵',
          instructor: 'دکتر ابوذر غفاری',
        },
        {
          course: 'الکترومغناطیس',
          period: 'شهریور ۱۴۰۴ – مرداد ۱۴۰۵',
          instructor: 'دکتر الف. نورامین',
        },
        {
          course: 'طراحی مدارهای الکتریکی',
          period: 'بهمن ۱۴۰۳ – مرداد ۱۴۰۵',
          instructor: 'دکتر عارف اسکندری و دکتر عبدالعلی',
        },
        {
          course: 'برنامه‌نویسی پیشرفته / پایتون',
          period: 'دی ۱۴۰۳ – مرداد ۱۴۰۵',
          instructor: 'مهندس م.ا. داوودآبادی',
        },
        {
          course: 'ریاضیات مهندسی و عمومی',
          period: 'دی ۱۴۰۲ – مرداد ۱۴۰۵',
          instructor: 'استاد ح. فلاح',
        },
        {
          course: 'مبانی برنامه‌نویسی (پایتون)',
          period: 'دی ۱۴۰۲ – مهر ۱۴۰۴',
          instructor: 'مهندس م.ا. داوودآبادی',
        },
        {
          course: 'زبان برنامه‌نویسی C++',
          period: 'دی ۱۴۰۱ – مرداد ۱۴۰۵',
          instructor: 'دکتر رفیعی',
        },
      ],
    },
    {
      ...EXPERIENCES[4],
      company: 'فردامان (FardAmaan)',
      role: 'توسعه‌دهنده بک‌اند (Back-End Developer)',
      duration: 'دی ۱۴۰۲ – دی ۱۴۰۳ (۱ سال و ۱ ماه)',
      location: 'تمام‌وقت',
      summaryPoints: [
        'توسعه وب سمت سرور، طراحی معماری API و مدیریت عملیات سرور با Python، Django و Django REST Framework (DRF).',
        'طراحی ساختار پایگاه‌داده رابطه‌ای و سرویس‌های RESTful برای تبادل مطمئن داده میان دستگاه‌های متصل و کلاینت‌های وب.',
      ],
    },
  ],
  workshops: [
    {
      ...WORKSHOPS[0],
      title: 'کارگاه آنلاین صفر تا صد Altium Designer',
      role: 'مدرس',
      host: 'انجمن علمی مهندسی برق، دانشگاه علم و صنعت ایران',
      format: '۴.۵ ساعت در ۳ جلسه · همراه با گواهی دوزبانه معتبر',
      description:
        'کارگاه عملی طراحی PCB شامل آموزش رسم شماتیک، بررسی فوت‌پرینت قطعات، مسیریابی برد دولایه، بررسی قواعد طراحی (DRC) و خروجی گرفتن فایل‌های Gerber آماده ساخت.',
      image: {
        ...WORKSHOPS[0].image,
        label: 'پوستر کارگاه',
        alt: 'پوستر کارگاه آنلاین صفر تا صد Altium Designer — مدرس: پارسا وکیلی، انجمن علمی برق علم و صنعت',
        caption: 'کارگاه آنلاین صفر تا صد Altium Designer — انجمن علمی مهندسی برق دانشگاه علم و صنعت',
      },
    },
    {
      ...WORKSHOPS[1],
      title: 'کارگاه جمع‌بندی و حل تمرین مدارهای الکتریکی ۱',
      role: 'مدرس',
      host: 'انجمن علمی مهندسی برق، دانشگاه علم و صنعت ایران',
      format: 'کارگاه آزاد ۳ ساعته · همراه با جزوه و ویدیوی ضبط‌شده',
      description:
        'دوره فشرده آمادگی امتحان و حل مسئله شامل قضایای شبکه، تحلیل گره و مش، مدارهای مرتبه اول RC/RL و تکنیک‌های نظام‌مند ساده‌سازی مدار.',
      image: {
        ...WORKSHOPS[1].image,
        label: 'پوستر کارگاه',
        alt: 'پوستر کارگاه جمع‌بندی و حل تمرین مدارهای الکتریکی ۱ — مدرس: پارسا وکیلی، انجمن علمی برق علم و صنعت',
        caption: 'کارگاه جمع‌بندی و حل تمرین مدارهای الکتریکی ۱ — انجمن علمی برق دانشگاه علم و صنعت',
      },
    },
  ],
  education: [
    {
      institution: 'دانشگاه علم و صنعت ایران (IUST)',
      degree: 'کارشناسی مهندسی برق و الکترونیک (گرایش الکترونیک)',
      timeline: '۱۴۰۲ – ۱۴۰۶ (در حال تحصیل)',
      detail:
        'تمرکز تخصصی بر سیستم‌های نهفته (Embedded Systems)، طراحی مدارهای آنالوگ و دیجیتال، الکترومغناطیس و الکترونیک خودرو.',
    },
    {
      institution: 'سازمان ملی پرورش استعدادهای درخشان (سمپاد)',
      subInstitution: 'دبیرستان علامه جعفری',
      degree: 'دیپلم ریاضی و فیزیک',
      timeline: 'معدل: ۱۹.۶۸ از ۲۰',
      detail:
        'طراحی و تولید نخستین محصول تجاری سخت‌افزاری (بیش از ۵۰ دستگاه میکروفون استریوی ماژولار کلاسی).',
    },
  ],
  skillGroups: [
    {
      ...SKILL_GROUPS[0],
      title: 'سیستم‌های نهفته و خودرو',
      subtitle: 'فریم‌ور، شبکه‌های خودرویی و کنترل بی‌درنگ',
    },
    {
      ...SKILL_GROUPS[1],
      title: 'سخت‌افزار، PCB و طراحی دیجیتال',
      subtitle: 'رسم شماتیک، طراحی DFM و راه‌اندازی آزمایشگاهی',
    },
    {
      ...SKILL_GROUPS[2],
      title: 'نرم‌افزار، هوش مصنوعی و وب',
      subtitle: 'بینایی ماشین، ابزارهای آفلاین دسکتاپ و API بک‌اند',
    },
  ],
  certifications: [
    {
      ...CERTIFICATIONS[0],
      title: 'اصول و مبانی پروتکل CAN با میکروکنترلر STM32',
      issuer: 'فرادرس (FaraDars)',
      issued: 'صدور ۱۱ شهریور ۱۴۰۵',
      instructor: 'محمد حسینی',
      image: {
        ...CERTIFICATIONS[0].image,
        alt: 'گواهینامه اصول پروتکل CAN با میکروکنترلر STM32',
        caption: 'فرادرس — اصول پروتکل CAN با میکروکنترلر STM32 (شناسه: 78BF6865)',
      },
    },
    {
      ...CERTIFICATIONS[1],
      title: 'دوره جامع طراحی PCB با Altium Designer 2025',
      issuer: 'مکتب‌خونه (Maktabkhooneh)',
      issued: '۱۴۰۴',
      image: {
        ...CERTIFICATIONS[1].image,
        alt: 'گواهینامه دوره جامع Altium Designer 2025',
        caption: 'مکتب‌خونه — دوره جامع Altium Designer 2025',
      },
    },
    {
      ...CERTIFICATIONS[2],
      title: 'طراحی و پیاده‌سازی سیستم با آردوینو (Arduino)',
      issuer: 'مکتب‌خونه (Maktabkhooneh)',
      issued: '۱۴۰۴',
      image: {
        ...CERTIFICATIONS[2].image,
        alt: 'گواهینامه طراحی و پیاده‌سازی سیستم با آردوینو',
        caption: 'مکتب‌خونه — طراحی و پیاده‌سازی سیستم با آردوینو',
      },
    },
    {
      ...CERTIFICATIONS[3],
      title: 'مسابقات بین‌المللی برنامه‌نویسی دانشجویی (ICPC غرب آسیا — تهران)',
      issuer: 'دانشگاه صنعتی شریف',
      issued: '۱۴۰۳',
      image: {
        ...CERTIFICATIONS[3].image,
        alt: 'گواهینامه مسابقات ICPC منطقه تهران از دانشگاه صنعتی شریف',
        caption: 'مسابقات ICPC منطقه تهران — دانشگاه صنعتی شریف (۱۴۰۳)',
      },
    },
    {
      ...CERTIFICATIONS[4],
      title: 'کارگاه رایانش و برنامه‌نویسی کوانتومی QBronze178',
      issuer: 'QIran / QUST / دانشگاه علم و صنعت',
      issued: 'آبان–آذر ۱۴۰۴',
      image: {
        ...CERTIFICATIONS[4].image,
        alt: 'گواهینامه کارگاه رایانش کوانتومی QBronze178',
        caption: 'کارگاه رایانش و برنامه‌نویسی کوانتومی QBronze178 — QIran / علم و صنعت',
      },
    },
  ],
  testimonial: {
    paragraphs: [
      'در طول دوره کارآموزی افتخار راهنمایی و سرپرستی پارسا را داشتم؛ او همواره با اشتیاق، تعهد و انگیزه بالای یادگیری عملکرد چشمگیری از خود نشان داد.',
      'در طول این دوره، پارسا تسلط بسیار خوبی بر ارتباطات شبکه CAN و نرم‌افزار Vector CANoe پیدا کرد و این دانش را در پروژه‌های مهندسی عملی—از جمله برنامه‌نویسی میکروکنترلرهای ARM برای ارتباط با شبکه‌های CAN و نمایشگرهای LCD جهت توسعه کلاستر دیجیتال خودرو—به کار گرفت.',
      'او همچنین یک ابزار رابط CAN را از صفر تا صد، شامل شماتیک، چیدمان PCB و نرم‌افزار نهفته، طراحی و پیاده‌سازی کرد. هدف این ابزار برقراری ارتباط میان رایانه و شبکه CAN برای ارسال پیام و عیب‌یابی بود. توانایی او در کار هم‌زمان با سخت‌افزار و نرم‌افزار و ترکیب دانش نظری با اجرای عملی بسیار تحسین‌برانگیز بود.',
      'فراتر از توانمندی‌های فنی، پارسا به دلیل پشتکار، پیگیری دقیق، کنجکاوی و علاقه واقعی به مهندسی متمایز است. او مؤدب، باانگیزه، پیش‌قدم در یادگیری فناوری‌های جدید و مشتاق به کارگیری ابزارها و روش‌های مدرن است. تجربه عملی و بلوغ فنی او در این مرحله از مسیر حرفه‌ای واقعاً قابل‌توجه است.',
      'اطمینان دارم پارسا ظرفیت تبدیل شدن به یک مهندس بسیار توانمند و چندبعدی را دارد و او را با قاطعیت به تیم‌هایی که به دنبال فردی باانگیزه، یادگیرنده و علاقه‌مند واقعی به سیستم‌های نهفته و الکترونیک خودرو هستند توصیه می‌کنم.',
    ],
    author: 'بهروز نوریان',
    role: 'رئیس سیستم‌های مالتی‌مدیا (Infotainment) در شرکت کروز (CROUSE)',
    relationship: 'مدیر مستقیم',
    date: '۲۸ مهر ۱۴۰۵',
    logo: {
      src: IMAGES.crouseLogo,
      alt: 'لوگوی شرکت صنایع تولیدی کروز',
      caption: 'شرکت صنایع تولیدی کروز (CROUSE P.J.S. Co.)',
      slotLabel: 'SLOT 11 · /images/crouse-logo.png',
      blueprint: 'logo' as const,
    },
  },
  languages: [
    { name: 'فارسی', proficiency: 'زبان مادری', level: 5 },
    { name: 'انگلیسی', proficiency: 'تسلط کامل کاری و تخصصی', level: 4 },
    { name: 'ترکی استانبولی', proficiency: 'سطح کاربردی', level: 3 },
    { name: 'ترکی آذربایجانی', proficiency: 'سطح مکالمه محدود', level: 2 },
    { name: 'عربی', proficiency: 'سطح مقدماتی', level: 1 },
  ],
};

const EN_DATA: PortfolioDataBundle = {
  profile: PROFILE,
  heroKpis: HERO_KPIS,
  projects: PROJECTS,
  experiences: EXPERIENCES,
  workshops: WORKSHOPS,
  education: EDUCATION,
  skillGroups: SKILL_GROUPS,
  certifications: CERTIFICATIONS,
  testimonial: TESTIMONIAL,
  languages: LANGUAGES,
};

export function getPortfolioData(lang: Language): PortfolioDataBundle {
  return lang === 'fa' ? FA_DATA : EN_DATA;
}

let cachedDefaultCmsItems: CmsItemRecord[] | null = null;

export function getDefaultCmsItems(): CmsItemRecord[] {
  if (!cachedDefaultCmsItems) {
    cachedDefaultCmsItems = buildDefaultCmsItems(EN_DATA, FA_DATA);
  }
  return cachedDefaultCmsItems;
}

export function getCategoryLabel(category: ProjectCategory, lang: Language): string {
  return CATEGORY_LABELS[lang][category] ?? category;
}

/**
 * Resolves the visitor-facing label for a project category using the admin's
 * edited category list, falling back to the built-in labels.
 */
export function resolveCategoryLabel(
  category: string,
  lang: Language,
  categories: Array<{ name: string; labelEn: string; labelFa: string }>
): string {
  if (category === 'All') return lang === 'fa' ? 'همه' : 'All';
  const match = categories.find((c) => c.name === category);
  if (!match) return category;
  return (lang === 'fa' ? match.labelFa : match.labelEn) || match.name;
}

/**
 * Translates 3D scene hover/focus artifact callouts into Persian when FA is active.
 */
export function translateArtifactMeta(
  meta: ArtifactMeta,
  lang: Language
): { label: string; subtitle?: string } {
  if (lang === 'en') {
    return { label: meta.label, subtitle: meta.subtitle };
  }

  if (meta.kind === 'core') {
    return {
      label: 'پارسا وکیلی',
      subtitle: 'مهندس سیستم‌های نهفته و سخت‌افزار خودرو',
    };
  }

  if (meta.kind === 'store') {
    return {
      label: 'فروشگاه پروژه‌ها و سخت‌افزار',
      subtitle: 'برای ورود به صفحه فروشگاه کلیک کنید',
    };
  }

  if (meta.kind === 'blog') {
    return {
      label: 'وبلاگ و گپ‌وگفت',
      subtitle: 'برای خوندن نوشته‌ها، شنیدن موزیک‌ها و گپ‌وگفت کلیک کنید',
    };
  }

  if (meta.kind === 'ai') {
    return {
      label: 'رصدخانه هوش مصنوعی',
      subtitle: 'برای گفتگو درباره علم، مقالات وبلاگ و سایت کلیک کنید',
    };
  }

  if (meta.kind === 'comms') {
    return {
      label: 'تلفن ارتباط مستقیم',
      subtitle: '+98 914 402 0676 · ایمیل، تلگرام و اینستاگرام',
    };
  }

  if (meta.kind === 'testimonial') {
    return {
      label: 'توصیه‌نامه بهروز نوریان',
      subtitle: 'رئیس سیستم‌های مالتی‌مدیا — شرکت کروز',
    };
  }

  if (meta.kind === 'project') {
    const slug = meta.id.replace('project:', '');
    const match = FA_DATA.projects.find((p) => p.id === slug);
    if (match) {
      return {
        label: match.title,
        subtitle: `${CATEGORY_LABELS.fa[match.category]} · ${match.organization}`,
      };
    }
  }

  if (meta.kind === 'experience') {
    const slug = meta.id.replace('exp:', '');
    const match = FA_DATA.experiences.find((e) => e.id === slug);
    if (match) {
      return {
        label: match.company,
        subtitle: `${match.role} · ${match.duration}`,
      };
    }
  }

  if (meta.kind === 'certification') {
    const slug = meta.id.replace('cert:', '');
    const match = FA_DATA.certifications.find((c) => c.id === slug);
    if (match) {
      return {
        label: match.title,
        subtitle: `${match.issuer} · ${match.issued}`,
      };
    }
  }

  if (meta.kind === 'workshop') {
    const slug = meta.id.replace('workshop:', '');
    const match = FA_DATA.workshops.find((w) => w.id === slug);
    if (match) {
      return {
        label: match.title,
        subtitle: `${match.role} · ${match.host}`,
      };
    }
  }

  if (meta.kind === 'skill') {
    if (meta.id === 'education-languages') {
      return {
        label: 'تحصیلات و زبان‌ها',
        subtitle: 'دانشگاه علم و صنعت، سمپاد و ۵ زبان',
      };
    }
    if (meta.id.startsWith('skill:')) {
      const groupId = meta.id.slice('skill:'.length);
      const group = FA_DATA.skillGroups.find((g) => g.id === groupId);
      if (group) {
        return { label: group.title, subtitle: group.subtitle };
      }
    }
    if (meta.id.startsWith('skill-moon:')) {
      const parts = meta.id.split(':');
      if (parts[1] === 'education') {
        const edu = FA_DATA.education[Number(parts[2])];
        if (edu) return { label: edu.institution, subtitle: edu.degree };
      } else if (parts[1] === 'language') {
        const lng = FA_DATA.languages[Number(parts[2])];
        if (lng) return { label: lng.name, subtitle: lng.proficiency };
      } else {
        const group = FA_DATA.skillGroups.find((g) => g.id === parts[1]);
        const skillName = group?.skills[Number(parts[2])];
        if (group && skillName) {
          return { label: skillName, subtitle: group.title };
        }
      }
    }
  }

  return { label: meta.label, subtitle: meta.subtitle };
}

export function usePortfolioI18n() {
  const language = useSpaceStore((s) => s.language);
  const setLanguage = useSpaceStore((s) => s.setLanguage);
  const toggleLanguage = useSpaceStore((s) => s.toggleLanguage);
  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const cmsItemsMap = useSiteSettingsStore((s) => s.cmsItemsMap);

  const baseData = getPortfolioData(language);
  const isFa = language === 'fa';

  const websiteDisplay = siteSettings.website
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  const customProfileSrc = siteSettings.profileImageUrl.trim();
  const mergedProfile = {
    ...baseData.profile,
    name: isFa ? siteSettings.nameFa : siteSettings.nameEn,
    shortMark: siteSettings.shortMark || baseData.profile.shortMark,
    headline: isFa ? siteSettings.headlineFa : siteSettings.headlineEn,
    bio: isFa ? siteSettings.summaryFa : siteSettings.summaryEn,
    location: isFa ? siteSettings.locationFa : siteSettings.locationEn,
    email: siteSettings.email,
    phone: siteSettings.phone,
    phoneDisplay: siteSettings.phoneDisplay,
    telegram: siteSettings.telegram,
    telegramDisplay: siteSettings.telegramDisplay,
    instagram: siteSettings.instagram,
    instagramDisplay: siteSettings.instagramDisplay,
    linkedin: siteSettings.linkedin,
    github: siteSettings.github,
    githubDisplay: siteSettings.githubDisplay,
    website: siteSettings.website,
    websiteDisplay: websiteDisplay || baseData.profile.websiteDisplay,
    cvUrl: siteSettings.cvUrl || baseData.profile.cvUrl,
    cvFilename: siteSettings.cvFilename || baseData.profile.cvFilename,
    profileImage: customProfileSrc
      ? {
          ...baseData.profile.profileImage,
          src: customProfileSrc,
        }
      : baseData.profile.profileImage,
  };

  const mergedPublicItems = mergeCmsItems(
    getDefaultCmsItems(),
    cmsItemsMap,
    false
  );
  const materialized = materializePortfolioBundle(
    language,
    baseData,
    mergedPublicItems,
    siteSettings.hiddenProjectIds,
    siteSettings.projectCategories.map((c) => c.name)
  );

  const data: PortfolioDataBundle & {
    testimonials: MaterializedTestimonial[];
    customSections: CustomSectionItem[];
  } = {
    profile: mergedProfile,
    heroKpis: materialized.heroKpis,
    projects: materialized.projects,
    experiences: materialized.experiences,
    workshops: materialized.workshops,
    education: materialized.education,
    skillGroups: materialized.skillGroups,
    certifications: materialized.certifications,
    testimonial: materialized.testimonial,
    testimonials: materialized.testimonials,
    languages: materialized.languages,
    customSections: materialized.customSections,
  };

  const announcement = siteSettings.showAnnouncement
    ? (isFa ? siteSettings.announcementFa : siteSettings.announcementEn).trim()
    : '';

  const footerCopyright =
    (isFa
      ? siteSettings.footerCopyrightFa
      : siteSettings.footerCopyrightEn
    ).trim() || UI_STRINGS[language].footer.copyright;

  return {
    language,
    isRtl: isFa,
    setLanguage,
    toggleLanguage,
    t: UI_STRINGS[language],
    data,
    siteSettings,
    announcement,
    footerCopyright,
    getCategoryLabel: (cat: ProjectCategory) => getCategoryLabel(cat, language),
    projectCategories: siteSettings.projectCategories,
    getProjectCategoryLabel: (cat: string) =>
      resolveCategoryLabel(cat, language, siteSettings.projectCategories),
    translateArtifact: (meta: ArtifactMeta) => translateArtifactMeta(meta, language),
  };
}
