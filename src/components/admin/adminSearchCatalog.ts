export type AdminTabId =
  | 'profile'
  | 'navigation'
  | 'contact'
  | 'appearance'
  | 'scene3d'
  | 'sections'
  | 'seo'
  | 'ai_assistant'
  | 'ai_studio'
  | 'security'
  | 'backup'
  | 'cms_projects'
  | 'cms_experience'
  | 'cms_credentials'
  | 'cms_skills_edu'
  | 'cms_kpis_reviews'
  | 'cms_custom'
  | 'messages'
  | 'guestbook'
  | 'blog'
  | 'shop_analytics'
  | 'shop_products'
  | 'shop_orders'
  | 'shop_customers'
  | 'shop_behavior'
  | 'shop_alerts'
  | 'site_health_tree'
  | 'traffic_capacity'
  | 'model_discovery';

export interface AdminSettingSearchEntry {
  id: string;
  tab: AdminTabId;
  labelEn: string;
  labelFa: string;
  groupEn: string;
  groupFa: string;
  keywords: string[];
}

export const ADMIN_SETTINGS_CATALOG: AdminSettingSearchEntry[] = [
  // Profile & Hero
  {
    id: 'profile-identity',
    tab: 'profile',
    labelEn: 'Brand Name, Headline & Bio',
    labelFa: 'نام برند، عنوان تخصصی و بیوگرافی',
    groupEn: 'Profile & Brand',
    groupFa: 'پروفایل و برند',
    keywords: ['name', 'headline', 'bio', 'summary', 'avatar', 'photo', 'نام', 'پروفایل', 'بیوگرافی', 'عکس'],
  },
  {
    id: 'hero-announcement',
    tab: 'profile',
    labelEn: 'Announcement Banner, Tone & Link',
    labelFa: 'نوار اعلان بالا، رنگ و لینک کلیک',
    groupEn: 'Profile & Brand',
    groupFa: 'پروفایل و برند',
    keywords: ['announcement', 'banner', 'tone', 'link', 'اعلان', 'بنر', 'اطلاعیه'],
  },
  {
    id: 'hero-availability',
    tab: 'profile',
    labelEn: 'Availability Badge (Available / Busy)',
    labelFa: 'نشان وضعیت همکاری (آماده / محدود)',
    groupEn: 'Profile & Brand',
    groupFa: 'پروفایل و برند',
    keywords: ['availability', 'status', 'badge', 'hire', 'available', 'busy', 'همکاری', 'وضعیت', 'مشغول'],
  },
  {
    id: 'hero-tagline-cta',
    tab: 'profile',
    labelEn: 'Hero Tagline, Signature & CTA Labels',
    labelFa: 'شعار صفحه اول، امضا و متن دکمه‌ها',
    groupEn: 'Profile & Brand',
    groupFa: 'پروفایل و برند',
    keywords: ['tagline', 'motto', 'signature', 'cta', 'button', 'portrait', 'kpi', 'شعار', 'امضا', 'دکمه', 'پرتره'],
  },

  // Navigation & Footer
  {
    id: 'nav-bar',
    tab: 'navigation',
    labelEn: 'Sticky Navbar & Toolbar Buttons',
    labelFa: 'چسبندگی نوار ناوبری و دکمه‌های بالا',
    groupEn: 'Navigation & Footer',
    groupFa: 'ناوبری و فوتر',
    keywords: ['navbar', 'sticky', 'brand', 'language', 'theme', 'cv', 'header', 'ناوبری', 'منو', 'چسبان', 'هدر'],
  },
  {
    id: 'footer-controls',
    tab: 'navigation',
    labelEn: 'Footer Links, Contact & Back-to-Top',
    labelFa: 'لینک‌های فوتر، اطلاعات تماس و بازگشت به بالا',
    groupEn: 'Navigation & Footer',
    groupFa: 'ناوبری و فوتر',
    keywords: ['footer', 'social', 'top', 'loading', 'splash', 'فوتر', 'پایین صفحه', 'بارگذاری'],
  },

  // Blog & Community
  {
    id: 'blog-posts-discussions',
    tab: 'blog',
    labelEn: 'Blog Posts, Cloud Drive Media & Discussions',
    labelFa: 'وبلاگ، فایل‌های گوگل درایو و تأیید نظرات',
    groupEn: 'Content Manager',
    groupFa: 'مدیریت محتوا',
    keywords: ['blog', 'news', 'music', 'drive', 'google drive', 'comment', 'discussion', 'وبلاگ', 'اخبار', 'آهنگ', 'گوگل درایو', 'نظرات', 'گفتگو'],
  },

  // Theme, Typography & Effects
  {
    id: 'design-presets',
    tab: 'appearance',
    labelEn: '1-Click Design Presets & Accent Colors',
    labelFa: 'پریست‌های آماده طراحی و رنگ‌های اصلی و ثانویه',
    groupEn: 'Theme & Design',
    groupFa: 'ظاهر و تایپوگرافی',
    keywords: ['preset', 'color', 'accent', 'emerald', 'cyan', 'palette', 'surface', 'رنگ', 'پریست', 'تم', 'پس‌زمینه'],
  },
  {
    id: 'typography-fonts',
    tab: 'appearance',
    labelEn: 'Persian & English Fonts & Global Font Scale',
    labelFa: 'فونت فارسی، فونت انگلیسی و مقیاس اندازه متن',
    groupEn: 'Theme & Design',
    groupFa: 'ظاهر و تایپوگرافی',
    keywords: ['font', 'typography', 'scale', 'size', 'persian', 'english', 'فونت', 'قلم', 'سایز', 'خوانایی'],
  },
  {
    id: 'glass-radius',
    tab: 'appearance',
    labelEn: 'Corner Radius Style & Glass Blur Strength',
    labelFa: 'انحنای گوشه‌ها و میزان تاری شیشه مایع',
    groupEn: 'Theme & Design',
    groupFa: 'ظاهر و تایپوگرافی',
    keywords: ['radius', 'sharp', 'pill', 'glass', 'blur', 'liquid', 'شیشه', 'تاری', 'گوشه', 'گرد'],
  },
  {
    id: 'liquid-wave-effects',
    tab: 'appearance',
    labelEn: 'Liquid Button Wave, Card Tilt & 2D Effects',
    labelFa: 'موج مایع دکمه‌ها، شیب کارت‌ها و افکت‌های دوبعدی',
    groupEn: 'Theme & Design',
    groupFa: 'ظاهر و تایپوگرافی',
    keywords: ['liquid', 'wave', 'ripple', 'tilt', 'orb', 'circuit', 'scroll', 'reveal', 'موج', 'مایع', 'افکت', 'انیمیشن'],
  },

  // 3D Solar System Engine & HUD
  {
    id: 'scene3d-orbits',
    tab: 'scene3d',
    labelEn: 'Planet Orbit Speed & Camera Auto-Orbit',
    labelFa: 'سرعت چرخش سیاره‌ها و چرخش خودکار دوربین',
    groupEn: '3D Solar System & HUD',
    groupFa: 'منظومه سه‌بعدی و HUD',
    keywords: ['planet', 'orbit', 'speed', 'rotation', 'solar', 'camera', 'سیاره', 'مدار', 'چرخش', 'سرعت', 'منظومه'],
  },
  {
    id: 'scene3d-lighting',
    tab: 'scene3d',
    labelEn: 'Exposure, Glow, Fog, Stars & Space Color',
    labelFa: 'نوردهی، درخشش، مه فضایی، ستاره‌ها و رنگ فضا',
    groupEn: '3D Solar System & HUD',
    groupFa: 'منظومه سه‌بعدی و HUD',
    keywords: ['exposure', 'glow', 'fog', 'star', 'density', 'pcb', 'background', 'fov', 'نور', 'ستاره', 'مه', 'درخشش', 'فضا'],
  },
  {
    id: 'scene3d-hud',
    tab: 'scene3d',
    labelEn: '3D Quality Tier, Wheel Nav, Reticle & Stepper',
    labelFa: 'کیفیت گرافیکی، اسکرول ماوس، نشانگر و استپر سه‌بعدی',
    groupEn: '3D Solar System & HUD',
    groupFa: 'منظومه سه‌بعدی و HUD',
    keywords: ['quality', 'gpu', 'fps', 'wheel', 'reticle', 'stepper', 'panel', 'onboarding', 'کیفیت', 'گرافیک', 'اسکرول', 'پنل'],
  },

  // Sections & Projects Layout
  {
    id: 'sections-visibility',
    tab: 'sections',
    labelEn: 'Section Visibility, Ordering & Quick Presets',
    labelFa: 'نمایش و ترتیب بخش‌ها و چیدمان‌های آماده',
    groupEn: 'Sections & Layout',
    groupFa: 'بخش‌ها و چیدمان',
    keywords: ['section', 'order', 'hide', 'show', 'visibility', 'preset', 'بخش', 'ترتیب', 'مخفی', 'چیدمان'],
  },
  {
    id: 'projects-layout',
    tab: 'sections',
    labelEn: 'Projects Grid Columns, Filter & Tech Stack',
    labelFa: 'تعداد ستون پروژه‌ها، فیلتر دسته‌بندی و فناوری‌ها',
    groupEn: 'Sections & Layout',
    groupFa: 'بخش‌ها و چیدمان',
    keywords: ['project', 'grid', 'columns', 'filter', 'category', 'tech', 'highlights', 'پروژه', 'ستون', 'فیلتر', 'دسته‌بندی'],
  },

  // Contact, Socials & Forms
  {
    id: 'contact-channels',
    tab: 'contact',
    labelEn: 'Contact Channels, Extra Socials & Visibility',
    labelFa: 'راه‌های ارتباطی، واتساپ، یوتیوب، X و نمایش کانال‌ها',
    groupEn: 'Contact & Forms',
    groupFa: 'تماس و فرم‌ها',
    keywords: ['email', 'phone', 'telegram', 'instagram', 'linkedin', 'github', 'whatsapp', 'youtube', 'x', 'twitter', 'ایمیل', 'تلفن', 'تلگرام', 'واتساپ', 'یوتیوب'],
  },
  {
    id: 'contact-form-settings',
    tab: 'contact',
    labelEn: 'Contact Inquiry Form & Guestbook Controls',
    labelFa: 'تنظیمات فرم تماس، بودجه و دفتر مهمان',
    groupEn: 'Contact & Forms',
    groupFa: 'تماس و فرم‌ها',
    keywords: ['form', 'inquiry', 'budget', 'timeline', 'success', 'guestbook', 'فرم', 'تماس', 'بودجه', 'دفتر مهمان'],
  },

  // Storefront
  {
    id: 'shop-analytics-coupons',
    tab: 'shop_analytics',
    labelEn: 'Store Analytics, Revenue KPIs, Low-Stock & Promo Coupons',
    labelFa: 'آمار فروش، درآمد، هشدار موجودی و کدهای تخفیف فروشگاه',
    groupEn: 'Storefront & Orders',
    groupFa: 'فروشگاه و سفارش‌ها',
    keywords: ['analytics', 'revenue', 'sales', 'coupon', 'promo', 'discount', 'kpi', 'stock', 'آمار', 'فروش', 'درآمد', 'تخفیف', 'کوپن'],
  },
  {
    id: 'shop-customers',
    tab: 'shop_customers',
    labelEn: 'Registered Store Customers & Account Status',
    labelFa: 'مشتریان عضو فروشگاه، ایمیل‌های تأییدشده و مدیریت حساب‌ها',
    groupEn: 'Storefront & Orders',
    groupFa: 'فروشگاه و سفارش‌ها',
    keywords: ['customer', 'buyer', 'user', 'member', 'account', 'suspend', 'مشتری', 'کاربر', 'عضو', 'حساب'],
  },
  {
    id: 'shop-behavior-controls',
    tab: 'shop_behavior',
    labelEn: 'Storefront Display, Currency, Grid, Express & Customer Reviews',
    labelFa: 'ظاهر فروشگاه، ارز، ستون‌بندی، ارسال اکسپرس و نظرات مشتریان',
    groupEn: 'Storefront Behavior',
    groupFa: 'تنظیمات نمایش فروشگاه',
    keywords: ['shop', 'store', 'currency', 'toman', 'usd', 'spotlight', 'guarantees', 'search', 'stock', 'express', 'reviews', 'rating', 'فروشگاه', 'ارز', 'تومان', 'دلار', 'موجودی', 'اکسپرس', 'نظر', 'امتیاز'],
  },
  {
    id: 'shop-products',
    tab: 'shop_products',
    labelEn: 'Products Catalog, Photo Upload, Batch Actions, Inventory & Reviews',
    labelFa: 'کاتالوگ محصولات، آپلود عکس، ویرایش گروهی، موجودی و مدیریت نظرات',
    groupEn: 'Storefront & Orders',
    groupFa: 'فروشگاه و سفارش‌ها',
    keywords: ['product', 'sku', 'price', 'inventory', 'upload', 'image', 'photo', 'review', 'batch', 'csv', 'محصول', 'قیمت', 'انبار', 'آپلود', 'عکس', 'نظر'],
  },
  {
    id: 'shop-alerts',
    tab: 'shop_alerts',
    labelEn: 'Card-to-Card Payment, Shipping Fees & Alerts',
    labelFa: 'کارت‌به‌کارت، هزینه ارسال و اطلاع‌رسانی سفارش',
    groupEn: 'Storefront & Orders',
    groupFa: 'فروشگاه و سفارش‌ها',
    keywords: ['payment', 'card', 'iban', 'shipping', 'fee', 'email', 'telegram', 'پرداخت', 'کارت', 'شبا', 'ارسال'],
  },

  // SEO & Maintenance
  {
    id: 'seo-meta',
    tab: 'seo',
    labelEn: 'SEO Meta Title, Keywords, OG Image & NoIndex',
    labelFa: 'سئو، کلمات کلیدی، تصویر اشتراک‌گذاری و ایندکس گوگل',
    groupEn: 'SEO & Maintenance',
    groupFa: 'سئو و تعمیرات',
    keywords: ['seo', 'meta', 'keywords', 'og', 'opengraph', 'robots', 'noindex', 'cv', 'سئو', 'کلمات کلیدی', 'گوگل', 'رزومه'],
  },
  {
    id: 'maintenance-mode',
    tab: 'seo',
    labelEn: 'Maintenance Mode Gate (Pause Public Site)',
    labelFa: 'حالت تعمیرات و بروزرسانی (بستن موقت سایت عمومی)',
    groupEn: 'SEO & Maintenance',
    groupFa: 'سئو و تعمیرات',
    keywords: ['maintenance', 'offline', 'pause', 'lock', 'coming soon', 'تعمیرات', 'بروزرسانی', 'موقت', 'قفل'],
  },

  // AI Assistant (Gemini)
  {
    id: 'ai-assistant-core',
    tab: 'ai_assistant',
    labelEn: 'AI Status, Live Gemini Test, Placements & 3D Station',
    labelFa: 'وضعیت سرور AI، تست زنده جمنای، موقعیت نمایش و ایستگاه منظومه',
    groupEn: 'AI Assistant',
    groupFa: 'دستیار هوش مصنوعی',
    keywords: [
      'ai',
      'gemini',
      'chatbot',
      'assistant',
      'solar',
      'orbit',
      'position',
      'color',
      'accent',
      'navbar',
      'blog',
      'test',
      'status',
      'هوش مصنوعی',
      'چت‌بات',
      'جمنای',
      'دستیار',
      'منظومه',
      'مدار',
      'تست زنده',
      'رنگ',
    ],
  },
  {
    id: 'ai-model-quotas',
    tab: 'ai_assistant',
    labelEn: 'AI Model, Thinking Level, Rate Limit & History Window',
    labelFa: 'مدل جمنای، عمق استدلال، سهمیه درخواست و حافظه مکالمه',
    groupEn: 'AI Assistant',
    groupFa: 'دستیار هوش مصنوعی',
    keywords: [
      'model',
      'thinking',
      'reasoning',
      'rate limit',
      'quota',
      'history',
      'length',
      'flash',
      'hydrogen',
      'neon',
      'مدل',
      'استدلال',
      'سهمیه',
      'محدودیت',
      'حافظه',
      'طول پیام',
    ],
  },
  {
    id: 'ai-instructions-optimizer',
    tab: 'ai_assistant',
    labelEn: 'AI Custom Instructions, Blocked Topics & Prompt Optimizer',
    labelFa: 'اینستراکشن اختصاصی، موضوعات ممنوعه و بهینه‌ساز پرامپت بک‌اند',
    groupEn: 'AI Assistant',
    groupFa: 'دستیار هوش مصنوعی',
    keywords: [
      'instruction',
      'prompt',
      'optimizer',
      'scientific',
      'blocked',
      'guardrail',
      'system',
      'پرامپت',
      'اینستراکشن',
      'بهینه‌سازی',
      'علمی',
      'دستورالعمل',
      'ممنوع',
      'خط قرمز',
    ],
  },
  {
    id: 'ai-knowledge-prompts',
    tab: 'ai_assistant',
    labelEn: 'AI Owner Bio, Shop/Blog Context & Quick Prompts',
    labelFa: 'درباره شما، داده‌های فروشگاه و مقالات و سوال‌های آماده',
    groupEn: 'AI Assistant',
    groupFa: 'دستیار هوش مصنوعی',
    keywords: [
      'knowledge',
      'bio',
      'blog',
      'shop',
      'article',
      'quick',
      'prompts',
      'placeholder',
      'دانش',
      'مقاله',
      'فروشگاه',
      'سوال آماده',
      'پارسا',
    ],
  },

  // Security & Backup
  {
    id: 'security-auth',
    tab: 'security',
    labelEn: 'Admin Password & Account Security',
    labelFa: 'رمز عبور ادمین و امنیت حساب',
    groupEn: 'Account Security',
    groupFa: 'امنیت و ورود',
    keywords: ['password', 'username', 'security', 'login', 'رمز', 'امنیت', 'ورود'],
  },
  {
    id: 'backup-restore',
    tab: 'backup',
    labelEn: 'JSON Backup Export, Import & Factory Reset',
    labelFa: 'بکاپ JSON، بازیابی و بازنشانی تنظیمات',
    groupEn: 'Backup & Reset',
    groupFa: 'بکاپ و بازنشانی',
    keywords: ['backup', 'export', 'import', 'reset', 'json', 'بکاپ', 'پشتیبان', 'بازنشانی'],
  },
  {
    id: 'site-health-tree',
    tab: 'site_health_tree',
    labelEn: 'Full-Site Health Tree & Debug Inspector',
    labelFa: 'درخت سلامت کل سایت و عیب‌یابی زنده',
    groupEn: 'Health & Diagnostics',
    groupFa: 'سلامت و عیب‌یابی',
    keywords: [
      'health',
      'tree',
      'debug',
      'diagnostics',
      'render',
      'vercel',
      'firestore',
      'smtp',
      'failover',
      'ram',
      'rss',
      'درخت',
      'سلامت',
      'دیباگ',
      'خطایابی',
      'رندر',
      'فایربیس',
      'ایمیل',
    ],
  },
  {
    id: 'traffic-capacity-control',
    tab: 'traffic_capacity',
    labelEn: 'Traffic, Concurrency & Capacity Control',
    labelFa: 'مدیریت ترافیک، صف و ظرفیت زنده',
    groupEn: 'AI Studio',
    groupFa: 'استودیو هوش مصنوعی',
    keywords: [
      'traffic',
      'capacity',
      'concurrency',
      'queue',
      'rate limit',
      'rpm',
      'quota',
      'breaker',
      'circuit breaker',
      'cache',
      'swr',
      'ban',
      'block',
      'vip',
      'maintenance',
      'ram',
      'shedding',
      'ترافیک',
      'ظرفیت',
      'صف',
      'سهمیه',
      'محدودیت',
      'مدارشکن',
      'کش',
      'مسدود',
      'نگهداری',
    ],
  },
  {
    id: 'model-discovery-catalog',
    tab: 'model_discovery',
    labelEn: 'Free Model Discovery, Ranking & Debug Trace',
    labelFa: 'کشف خودکار مدل‌های رایگان و دیباگ پروایدرها',
    groupEn: 'AI Studio',
    groupFa: 'استودیو هوش مصنوعی',
    keywords: [
      'model',
      'discovery',
      'catalog',
      'free',
      'openrouter',
      'nvidia',
      'gemini',
      'mistral',
      'github',
      'sync',
      'rank',
      'pin',
      'hide',
      'کشف مدل',
      'کاتالوگ',
      'رایگان',
      'مدل‌ها',
      'همگام‌سازی',
    ],
  },
];

/**
 * Pure bilingual search over all admin console controls and tabs.
 */
export function searchAdminSettings(
  query: string,
  limit = 8
): AdminSettingSearchEntry[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const scored: Array<{ entry: AdminSettingSearchEntry; score: number }> = [];

  for (const entry of ADMIN_SETTINGS_CATALOG) {
    const haystack = [
      entry.labelEn,
      entry.labelFa,
      entry.groupEn,
      entry.groupFa,
      ...entry.keywords,
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    let matchedAll = true;
    for (const token of tokens) {
      if (!haystack.includes(token)) {
        matchedAll = false;
        break;
      }
      if (
        entry.labelEn.toLowerCase().includes(token) ||
        entry.labelFa.toLowerCase().includes(token)
      ) {
        score += 3;
      } else if (entry.keywords.some((k) => k.toLowerCase().startsWith(token))) {
        score += 2;
      } else {
        score += 1;
      }
    }

    if (matchedAll) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, limit)).map((item) => item.entry);
}
