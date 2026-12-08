const ALLOWED_RASTER_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export async function compressReceiptImageFile(
  file: File,
  isFa = false
): Promise<string> {
  if (!ALLOWED_RASTER_MIME.has(file.type.toLowerCase())) {
    throw new Error(
      isFa
        ? 'فقط فرمت‌های عکس JPG، PNG یا WebP مجاز هستند.'
        : 'Only JPG, PNG, or WebP receipt images are allowed.'
    );
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error(
      isFa ? 'حجم فایل نباید بیشتر از ۱۲ مگابایت باشد.' : 'File size exceeds 12 MB.'
    );
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image data.'));
    el.src = rawDataUrl;
  });

  const maxDim = 1280;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL('image/jpeg', 0.82);
  if (compressed.length > 780_000) {
    compressed = canvas.toDataURL('image/jpeg', 0.65);
  }
  if (compressed.length > 940_000) {
    throw new Error(
      isFa
        ? 'حجم تصویر پس از فشرده‌سازی همچنان زیاد است. لطفاً عکس واضح‌تری با حجم کمتر انتخاب کنید.'
        : 'Compressed image still exceeds size limit.'
    );
  }
  return compressed;
}
