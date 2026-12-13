export const MAX_PRODUCT_SAFE_BYTES = 850_000;
export const MAX_SINGLE_PHOTO_CHARS = 240_000;

export function estimateUtf8Bytes(input: string): number {
  if (!input) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).length;
  }
  let bytes = 0;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Mirrors the serialized Firestore/SQLite row footprint of a shop product
 * so the Admin editor prevents hitting the ~900 KB per-document ceiling.
 */
export function estimateProductPayloadBytes(product: unknown): number {
  try {
    const rowMirror = {
      id: 'product-doc-id',
      is_public: 1,
      sort_order: 100,
      stock_count: 1,
      payload_json: JSON.stringify(product ?? {}),
      updated_at: '2026-01-01T00:00:00.000Z',
    };
    return estimateUtf8Bytes(JSON.stringify(rowMirror));
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function formatBytesCompact(bytes: number, isFa = false): string {
  if (!Number.isFinite(bytes) || bytes < 0) return isFa ? '۰ بایت' : '0 B';
  if (bytes < 1024) {
    return isFa ? `${Math.round(bytes)} بایت` : `${Math.round(bytes)} B`;
  }
  const kb = Math.round(bytes / 1024);
  if (kb < 1024) {
    return isFa ? `${kb.toLocaleString('fa-IR')} کیلوبایت` : `${kb} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  return isFa ? `${mb} مگابایت` : `${mb} MB`;
}

export interface CompressProductImageOptions {
  maxDimension?: number;
  maxDataUrlChars?: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

/**
 * Resizes and compresses a user-selected image in the browser (never uploading raw
 * multi-megabyte photos) so every photo stays crisp and fits comfortably inside
 * Firestore's per-document size budget.
 */
export async function compressProductImageFile(
  file: File,
  options: CompressProductImageOptions = {}
): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Selected file is not a supported image.');
  }

  const maxDimension = options.maxDimension ?? 1080;
  const maxDataUrlChars = options.maxDataUrlChars ?? 190_000;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;

    const dimensionLadder = [maxDimension, 860, 680, 520];
    const qualityLadder = [0.84, 0.72, 0.6, 0.48];
    const mimeOrder: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas 2D context is unavailable.');
    }

    let bestCandidate = '';

    for (const dim of dimensionLadder) {
      const scale = Math.min(1, dim / Math.max(naturalW, naturalH));
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));
      canvas.width = targetW;
      canvas.height = targetH;

      for (const mime of mimeOrder) {
        ctx.clearRect(0, 0, targetW, targetH);
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        for (const q of qualityLadder) {
          const dataUrl = canvas.toDataURL(mime, q);
          if (!dataUrl.startsWith(`data:${mime};base64,`)) {
            continue;
          }
          if (!bestCandidate || dataUrl.length < bestCandidate.length) {
            bestCandidate = dataUrl;
          }
          if (dataUrl.length <= maxDataUrlChars) {
            return dataUrl;
          }
        }
      }
    }

    if (bestCandidate && bestCandidate.length <= MAX_SINGLE_PHOTO_CHARS) {
      return bestCandidate;
    }

    throw new Error(
      'Image remains too large even after compression. Please choose a smaller photo.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
