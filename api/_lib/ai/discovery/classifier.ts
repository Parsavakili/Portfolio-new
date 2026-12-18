import {
  CODING_MODEL_RE,
  FAST_MODEL_RE,
  REASONING_MODEL_RE,
  VISION_MODEL_RE,
} from './constants';
import type {
  CatalogOverrides,
  ModelCategory,
  RawDiscoveredModel,
} from './types';

export interface ClassifiedModelInfo {
  primaryCategory: ModelCategory;
  secondaryCategories: ModelCategory[];
  useCaseFa: string;
  useCaseEn: string;
}

const USE_CASE_COPY: Record<
  ModelCategory,
  {
    fa: string;
    en: string;
    visionFa?: string;
    visionEn?: string;
  }
> = {
  coding: {
    fa: 'کدنویسی، دیباگ و معماری نرم‌افزار',
    en: 'Coding, debugging & software architecture',
    visionFa: 'کدنویسی چندرسانه‌ای و تحلیل رابط کاربری',
    visionEn: 'Multimodal coding & UI screenshot debugging',
  },
  reasoning: {
    fa: 'استدلال عمیق، ریاضی و حل مسائل پیچیده',
    en: 'Deep reasoning, math & complex problem solving',
    visionFa: 'استدلال عمیق چندرسانه‌ای و تحلیل نمودار',
    visionEn: 'Multimodal deep reasoning & diagram analysis',
  },
  vision: {
    fa: 'تحلیل تصویر، اسناد و نمودارها',
    en: 'Image understanding, OCR & visual analysis',
  },
  fast: {
    fa: 'پاسخ‌دهی فوری و سبک برای کارهای روزمره',
    en: 'Ultra-fast, low-latency everyday responses',
    visionFa: 'پاسخ سریع با پشتیبانی تحلیل تصویر',
    visionEn: 'Fast low-latency answers with vision support',
  },
  general: {
    fa: 'گفت‌وگوی عمومی، نگارش و خلاصه‌سازی',
    en: 'General conversation, writing & synthesis',
    visionFa: 'گفت‌وگوی همه‌کاره با تحلیل متن و تصویر',
    visionEn: 'All-around assistant for text and images',
  },
};

/**
 * Pure, side-effect-free model classifier.
 * Assigns a primary category, secondary capability categories (preserving `'vision'`
 * as a secondary tag on multimodal coding/reasoning models), and concise bilingual
 * use-case copy.
 */
export function classifyDiscoveredModel(
  model: RawDiscoveredModel,
  overrides?: Pick<CatalogOverrides, 'categoryOverrides'>
): ClassifiedModelInfo {
  const idAndName = `${model.id} ${model.displayName}`;
  const isCoding = CODING_MODEL_RE.test(idAndName);
  const isReasoning = model.supportsReasoning || REASONING_MODEL_RE.test(idAndName);
  const isVision = model.supportsVision || VISION_MODEL_RE.test(idAndName);
  const isFast = FAST_MODEL_RE.test(idAndName);

  const secondarySet = new Set<ModelCategory>();
  let primaryCategory: ModelCategory;

  const adminOverride = overrides?.categoryOverrides?.[model.id];
  if (
    adminOverride === 'coding' ||
    adminOverride === 'reasoning' ||
    adminOverride === 'vision' ||
    adminOverride === 'fast' ||
    adminOverride === 'general'
  ) {
    primaryCategory = adminOverride;
  } else if (isCoding) {
    primaryCategory = 'coding';
  } else if (isReasoning && !isFast) {
    primaryCategory = 'reasoning';
  } else if (isVision && !isFast && !isReasoning) {
    primaryCategory = 'vision';
  } else if (isFast) {
    primaryCategory = 'fast';
  } else if (isVision) {
    primaryCategory = 'vision';
  } else if (isReasoning) {
    primaryCategory = 'reasoning';
  } else {
    primaryCategory = 'general';
  }

  if (isCoding && primaryCategory !== 'coding') secondarySet.add('coding');
  if (isReasoning && primaryCategory !== 'reasoning') secondarySet.add('reasoning');
  if (isVision && primaryCategory !== 'vision') secondarySet.add('vision');
  if (isFast && primaryCategory !== 'fast') secondarySet.add('fast');

  const copy = USE_CASE_COPY[primaryCategory];
  const hasVisionSecondary = isVision && primaryCategory !== 'vision';

  return {
    primaryCategory,
    secondaryCategories: Array.from(secondarySet),
    useCaseFa: hasVisionSecondary && copy.visionFa ? copy.visionFa : copy.fa,
    useCaseEn: hasVisionSecondary && copy.visionEn ? copy.visionEn : copy.en,
  };
}
