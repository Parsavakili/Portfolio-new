/**
 * Client & shared URL sanitization helpers that block script/scheme injection
 * (`javascript:`, `vbscript:`, `data:text/html`, control characters) on dynamic
 * `<a href>` links and `<img>` sources.
 */

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;
const SAFE_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i;

export interface SafeHrefOptions {
  allowRelative?: boolean;
  allowHash?: boolean;
  allowMailto?: boolean;
  allowTel?: boolean;
}

/**
 * Returns a sanitized URL string safe to bind to `<a href>`, or `''` if the
 * input uses a disallowed scheme (e.g., `javascript:`, `data:`, `vbscript:`).
 */
export function sanitizeSafeHref(
  raw: unknown,
  options: SafeHrefOptions = {}
): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!cleaned) return '';

  const {
    allowRelative = true,
    allowHash = true,
    allowMailto = false,
    allowTel = false,
  } = options;

  if (allowHash && cleaned.startsWith('#')) {
    return /^#[A-Za-z0-9_-]{1,80}$/.test(cleaned) ? cleaned : '';
  }

  if (allowRelative && cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:') {
      return parsed.toString();
    }
    if (allowMailto && proto === 'mailto:') {
      return cleaned;
    }
    if (allowTel && proto === 'tel:') {
      return /^tel:[+\d\s().-]{3,32}$/i.test(cleaned) ? cleaned : '';
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Returns a sanitized `<img src>` URL allowing `https:`, `http:`, root-relative
 * `/...` assets, or safe raster `data:image/*;base64,...` uploads (blocking SVG
 * data URIs and `javascript:` schemes).
 */
export function sanitizeSafeImageSrc(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!cleaned) return '';

  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }
  if (SAFE_DATA_IMAGE_RE.test(cleaned)) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
