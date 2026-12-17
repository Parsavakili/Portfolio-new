import type { ShopProduct } from '../../shop/shopTypes';

export const SHOP_ADMIN_INPUT_CLASS =
  'w-full rounded-xl border border-slate-700/80 bg-[#050914] px-3 py-2 text-base text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:text-xs';

export const MAX_GALLERY_PHOTOS = 6;

export function makeEmptyProduct(nextOrder: number): ShopProduct {
  const slug = `hw-${Date.now().toString(36)}`;
  return {
    id: slug,
    sku: `PV-${slug.slice(-4).toUpperCase()}`,
    category: 'pcb-modules',
    titleEn: '',
    titleFa: '',
    subtitleEn: '',
    subtitleFa: '',
    descriptionEn: '',
    descriptionFa: '',
    specsEn: [],
    specsFa: [],
    tags: [],
    priceToman: 1_500_000,
    priceUsd: 25,
    compareAtToman: undefined,
    compareAtUsd: undefined,
    stockCount: 5,
    leadTimeEn: 'Ships within 2–3 business days',
    leadTimeFa: 'ارسال ظرف ۲ تا ۳ روز کاری',
    warrantyEn: '6-month hardware warranty',
    warrantyFa: '۶ ماه ضمانت سخت‌افزار',
    badgeEn: '',
    badgeFa: '',
    allowReviews: true,
    imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
    galleryUrls: ['/assets/aistudio/image.png__1__fe8edbf3.jpeg'],
    blueprint: 'pcb',
    variants: [],
    isPublic: true,
    featured: false,
    sortOrder: nextOrder,
  };
}

export function slugifyTitle(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export const BADGE_PRESETS = [
  { en: 'New', fa: 'جدید' },
  { en: 'Best Seller', fa: 'پرفروش' },
  { en: 'Limited', fa: 'موجودی محدود' },
  { en: 'Lab Edition', fa: 'نسخه آزمایشگاهی' },
];

export const LEAD_TIME_PRESETS = [
  { en: 'Ready to ship (Same day)', fa: 'آماده ارسال (ارسال فوری)' },
  { en: 'Ships within 2–3 business days', fa: 'ارسال ظرف ۲ تا ۳ روز کاری' },
  { en: 'Custom build: 5–7 business days', fa: 'ساخت سفارشی: ۵ تا ۷ روز کاری' },
];

export const WARRANTY_PRESETS = [
  { en: '6-month hardware warranty', fa: '۶ ماه ضمانت سخت‌افزار' },
  { en: '1-year lab replacement warranty', fa: '۱ سال گارانتی تعویض آزمایشگاهی' },
  { en: 'Lifetime direct engineer support', fa: 'پشتیبانی مادام‌العمر طراح' },
];

export const BUILTIN_GALLERY_ASSETS = [
  '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
  '/assets/aistudio/image.png__2__4bac2a0f.jpeg',
  '/assets/aistudio/image.png__5__760629ab.jpeg',
  '/assets/aistudio/image.png__6__4bac2a0f.jpeg',
  '/assets/aistudio/image.png__8__280c1a5e.jpeg',
  '/assets/aistudio/instrument-cluster-bench.jpg',
  '/assets/aistudio/robot-hardware-cropped.jpg',
  '/assets/aistudio/robot-bluetooth-test-cropped.jpg',
  '/assets/aistudio/altium-workshop-cropped.jpg',
  '/assets/aistudio/face-recognition-cropped.jpg',
];
