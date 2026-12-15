import type { ChatAttachmentMeta } from './chatHistoryStorage';

export interface PendingChatAttachment extends ChatAttachmentMeta {
  /** Base64 string (without data URL prefix) for image uploads */
  base64Data?: string;
  /** Cleaned UTF-8 text content for text/code uploads */
  textContent?: string;
}

export const MAX_CHAT_ATTACHMENTS = 3;
export const MAX_TEXT_FILE_BYTES = 200 * 1024; // 200 KB raw text file
export const MAX_TEXT_CHARS = 24_000;
export const MAX_IMAGE_INPUT_BYTES = 12 * 1024 * 1024; // Accept up to 12 MB raw image and compress if needed
export const TARGET_IMAGE_UPLOAD_BYTES = 1.9 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const SUPPORTED_TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.py',
  '.c',
  '.cpp',
  '.cc',
  '.h',
  '.hpp',
  '.ino',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cfg',
  '.conf',
  '.log',
  '.sql',
  '.sh',
  '.bash',
  '.env',
]);

export const CHAT_FILE_INPUT_ACCEPT = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.c',
  '.cpp',
  '.h',
  '.hpp',
  '.ino',
  '.html',
  '.css',
  '.xml',
  '.yaml',
  '.yml',
  '.log',
  '.sql',
  '.sh',
].join(',');

export function formatAttachmentSize(bytes: number, isRtl: boolean): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return isRtl ? '۰ بایت' : '0 B';
  }
  if (bytes < 1024) {
    return isRtl ? `${bytes.toLocaleString('fa-IR')} بایت` : `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    const rounded = Math.max(1, Math.round(kb));
    return isRtl ? `${rounded.toLocaleString('fa-IR')} کیلوبایت` : `${rounded} KB`;
  }
  const mb = (kb / 1024).toFixed(1);
  return isRtl ? `${mb} مگابایت` : `${mb} MB`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx < 0) return '';
  return name.slice(idx).toLowerCase();
}

function isSupportedTextFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/typescript'
  ) {
    return true;
  }
  return SUPPORTED_TEXT_EXTENSIONS.has(getFileExtension(file.name));
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function readAsUtf8Text(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read text file'));
    reader.readAsText(file, 'utf-8');
  });
}

function compressRasterImage(
  dataUrl: string,
  mimeType: string
): Promise<{ dataUrl: string; mimeType: string; base64Data: string; byteLength: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          const ratio = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const targetMime = mimeType === 'image/png' ? 'image/webp' : 'image/jpeg';
        let quality = 0.85;
        let outUrl = canvas.toDataURL(targetMime, quality);
        let actualMime = outUrl.startsWith('data:image/webp')
          ? 'image/webp'
          : 'image/jpeg';

        // Step down quality slightly if still above target budget
        for (let attempt = 0; attempt < 3; attempt++) {
          const b64 = outUrl.split(',')[1] || '';
          const approxBytes = Math.floor((b64.length * 3) / 4);
          if (approxBytes <= TARGET_IMAGE_UPLOAD_BYTES) {
            resolve({
              dataUrl: outUrl,
              mimeType: actualMime,
              base64Data: b64,
              byteLength: approxBytes,
            });
            return;
          }
          quality = Math.max(0.5, quality - 0.14);
          outUrl = canvas.toDataURL('image/jpeg', quality);
          actualMime = 'image/jpeg';
        }

        const finalB64 = outUrl.split(',')[1] || '';
        resolve({
          dataUrl: outUrl,
          mimeType: actualMime,
          base64Data: finalB64,
          byteLength: Math.floor((finalB64.length * 3) / 4),
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = dataUrl;
  });
}

export async function processUploadedChatFile(
  file: File,
  isRtl: boolean
): Promise<{ attachment?: PendingChatAttachment; error?: string }> {
  const safeName = file.name.trim().slice(0, 80) || (isRtl ? 'فایل-پیوست' : 'attachment');
  const mime = (file.type || '').toLowerCase();

  // 1. Raster Image Upload
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    if (file.size > MAX_IMAGE_INPUT_BYTES) {
      return {
        error: isRtl
          ? `حجم تصویر «${safeName}» خیلی زیاد است (حداکثر ۱۲ مگابایت).`
          : `Image "${safeName}" is too large (max 12 MB).`,
      };
    }

    try {
      const rawDataUrl = await readAsDataUrl(file);
      const rawBase64 = rawDataUrl.split(',')[1] || '';
      const rawByteLen = Math.floor((rawBase64.length * 3) / 4);

      let finalUrl = rawDataUrl;
      let finalMime = mime;
      let finalBase64 = rawBase64;
      let finalBytes = rawByteLen;

      // Compress non-GIF images if over 850 KB for fast, reliable upload
      if (mime !== 'image/gif' && rawByteLen > 850 * 1024) {
        const compressed = await compressRasterImage(rawDataUrl, mime);
        finalUrl = compressed.dataUrl;
        finalMime = compressed.mimeType;
        finalBase64 = compressed.base64Data;
        finalBytes = compressed.byteLength;
      }

      if (finalBytes > 2.1 * 1024 * 1024) {
        return {
          error: isRtl
            ? `حجم تصویر «${safeName}» پس از فشرده‌سازی هنوز بیشتر از ۲ مگابایت است.`
            : `Image "${safeName}" still exceeds 2 MB after compression.`,
        };
      }

      return {
        attachment: {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'image',
          name: safeName,
          mimeType: finalMime,
          size: finalBytes,
          previewUrl: finalUrl,
          base64Data: finalBase64,
        },
      };
    } catch {
      return {
        error: isRtl
          ? `خواندن تصویر «${safeName}» ممکن نشد.`
          : `Could not read image "${safeName}".`,
      };
    }
  }

  // 2. Text / Code File Upload
  if (isSupportedTextFile(file)) {
    if (file.size > MAX_TEXT_FILE_BYTES) {
      return {
        error: isRtl
          ? `حجم فایل متنی «${safeName}» بیشتر از ۲۰۰ کیلوبایت است.`
          : `Text file "${safeName}" exceeds the 200 KB limit.`,
      };
    }

    try {
      const rawText = await readAsUtf8Text(file);
      // Guard against misnamed binary files containing NUL bytes
      if (rawText.includes('\u0000')) {
        return {
          error: isRtl
            ? `فایل «${safeName}» یک فایل متنی معتبر نیست.`
            : `File "${safeName}" is not a valid plain text file.`,
        };
      }
      const normalized = rawText.replace(/\r\n?/g, '\n');
      if (!normalized.trim()) {
        return {
          error: isRtl
            ? `فایل «${safeName}» خالی است.`
            : `File "${safeName}" is empty.`,
        };
      }

      const clipped =
        normalized.length > MAX_TEXT_CHARS
          ? normalized.slice(0, MAX_TEXT_CHARS)
          : normalized;
      const preview = clipped.replace(/\s+/g, ' ').trim().slice(0, 110);

      return {
        attachment: {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'text',
          name: safeName,
          mimeType: mime || 'text/plain',
          size: file.size,
          textContent: clipped,
          textPreview: preview,
        },
      };
    } catch {
      return {
        error: isRtl
          ? `خواندن فایل متنی «${safeName}» ممکن نشد.`
          : `Could not read text file "${safeName}".`,
      };
    }
  }

  return {
    error: isRtl
      ? `فرمت فایل «${safeName}» پشتیبانی نمی‌شود. فقط عکس (PNG/JPG/WEBP/GIF) و فایل‌های متنی/کد مجاز هستند.`
      : `Unsupported file "${safeName}". Only PNG/JPG/WEBP/GIF images and text/code files are supported.`,
  };
}
