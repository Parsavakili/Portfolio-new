const MINICCS_TEXT_PATTERN = /(?:miniccs|mini[\s_-]*ccs|مینی[\s‌-]*سی[\s‌-]*سی[\s‌-]*اس)/i;

const MINICCS_LAYOUT_ASSET_TOKENS = [
  'image.png_760629ab.jpeg',
  'image.png__2__4bac2a0f.jpeg',
];

const MINICCS_ALL_ASSET_TOKENS = [
  'image.png__1__fe8edbf3.jpeg',
  ...MINICCS_LAYOUT_ASSET_TOKENS,
];

export function isMiniCcsText(value?: string | null): boolean {
  if (!value) return false;
  return MINICCS_TEXT_PATTERN.test(value);
}

export function isMiniCcsProject(
  project?: {
    id?: string | null;
    title?: string | null;
    organization?: string | null;
    tagline?: string | null;
  } | null
): boolean {
  if (!project) return false;
  if ((project.id ?? '').trim().toLowerCase() === 'miniccs') return true;
  return isMiniCcsText(project.id) || isMiniCcsText(project.title);
}

export function isMiniCcsAsset(
  asset?: {
    src?: string | null;
    caption?: string | null;
    alt?: string | null;
    slotLabel?: string | null;
    label?: string | null;
  } | null
): boolean {
  if (!asset) return false;
  const src = (asset.src ?? '').toLowerCase();
  if (MINICCS_ALL_ASSET_TOKENS.some((token) => src.includes(token))) {
    return true;
  }
  return (
    isMiniCcsText(asset.caption) ||
    isMiniCcsText(asset.alt) ||
    isMiniCcsText(asset.slotLabel) ||
    isMiniCcsText(asset.label)
  );
}

export function isMiniCcsProduct(
  product?: {
    id?: string | null;
    sku?: string | null;
    titleEn?: string | null;
    titleFa?: string | null;
    tags?: readonly string[] | null;
    imageUrl?: string | null;
    galleryUrls?: readonly string[] | null;
  } | null
): boolean {
  if (!product) return false;
  if (
    isMiniCcsText(product.id) ||
    isMiniCcsText(product.sku) ||
    isMiniCcsText(product.titleEn) ||
    isMiniCcsText(product.titleFa)
  ) {
    return true;
  }
  if (Array.isArray(product.tags) && product.tags.some((t) => isMiniCcsText(t))) {
    return true;
  }
  const urls = [product.imageUrl ?? '', ...(product.galleryUrls ?? [])]
    .join(' ')
    .toLowerCase();
  return MINICCS_LAYOUT_ASSET_TOKENS.some((token) => urls.includes(token));
}

export function isMiniCcsExperience(
  exp?: {
    id?: string | null;
    tags?: readonly string[] | null;
    summaryPoints?: readonly string[] | null;
  } | null
): boolean {
  if (!exp) return false;
  if ((exp.id ?? '').trim().toLowerCase() === 'crouse-rd') return true;
  if (Array.isArray(exp.tags) && exp.tags.some((t) => isMiniCcsText(t))) {
    return true;
  }
  if (
    Array.isArray(exp.summaryPoints) &&
    exp.summaryPoints.some((p) => isMiniCcsText(p))
  ) {
    return true;
  }
  return false;
}
