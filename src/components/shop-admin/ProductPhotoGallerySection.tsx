import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Images,
  Loader2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ShopProduct } from '../../shop/shopTypes';
import {
  MAX_PRODUCT_SAFE_BYTES,
  formatBytesCompact,
} from '../../utils/imageUpload';
import {
  BUILTIN_GALLERY_ASSETS,
  MAX_GALLERY_PHOTOS,
  SHOP_ADMIN_INPUT_CLASS,
} from './productEditorConstants';

interface ProductPhotoGallerySectionProps {
  isFa: boolean;
  editing: ShopProduct;
  setEditing: React.Dispatch<React.SetStateAction<ShopProduct | null>>;
  draftPayloadBytes: number;
  payloadOverLimit: boolean;
  uploadBusy: boolean;
  uploadError: string | null;
  dragOver: boolean;
  setDragOver: (val: boolean) => void;
  manualUrlInput: string;
  setManualUrlInput: (val: string) => void;
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  handlePhotoFiles: (files: FileList | File[]) => Promise<void>;
  handleAddManualUrl: () => void;
  setCoverPhoto: (url: string) => void;
  movePhoto: (idx: number, dir: -1 | 1) => void;
  removePhoto: (idx: number) => void;
}

export const ProductPhotoGallerySection: React.FC<
  ProductPhotoGallerySectionProps
> = ({
  isFa,
  editing,
  setEditing,
  draftPayloadBytes,
  payloadOverLimit,
  uploadBusy,
  uploadError,
  dragOver,
  setDragOver,
  manualUrlInput,
  setManualUrlInput,
  photoInputRef,
  handlePhotoFiles,
  handleAddManualUrl,
  setCoverPhoto,
  movePhoto,
  removePhoto,
}) => {
  const sizePct = Math.min(
    100,
    Math.round((draftPayloadBytes / MAX_PRODUCT_SAFE_BYTES) * 100)
  );

  return (
    <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-[#050914] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-bold text-white">
            {isFa
              ? `تصاویر محصول (${editing.galleryUrls.length} از ${MAX_GALLERY_PHOTOS})`
              : `Product Photos (${editing.galleryUrls.length}/${MAX_GALLERY_PHOTOS})`}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span
            className={
              payloadOverLimit
                ? 'font-bold text-rose-400'
                : sizePct > 75
                  ? 'text-amber-300'
                  : 'text-emerald-300'
            }
          >
            {formatBytesCompact(draftPayloadBytes, isFa)} /{' '}
            {formatBytesCompact(MAX_PRODUCT_SAFE_BYTES, isFa)}
          </span>
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${
                payloadOverLimit
                  ? 'bg-rose-500'
                  : sizePct > 75
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${sizePct}%` }}
            />
          </div>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void handlePhotoFiles(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
          dragOver
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-slate-700/80 bg-slate-950/50 hover:border-cyan-500/60'
        }`}
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          data-testid="admin-product-photo-input"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handlePhotoFiles(e.target.files);
            }
            e.target.value = '';
          }}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploadBusy || editing.galleryUrls.length >= MAX_GALLERY_PHOTOS}
          onClick={() => photoInputRef.current?.click()}
          data-testid="admin-upload-photo-btn"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
        >
          {uploadBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          <span>
            {uploadBusy
              ? isFa
                ? 'در حال فشرده‌سازی و ثبت...'
                : 'Compressing & Adding...'
              : isFa
                ? 'آپلود عکس از دستگاه (تکی یا چندتایی)'
                : 'Upload Photos from Device (Multi-select)'}
          </span>
        </button>
        <p className="text-[11px] text-slate-400">
          {isFa
            ? 'فایل‌ها به‌صورت خودکار به WebP/JPEG بهینه‌سازی می‌شوند و نیاز به لینک خارجی نیست.'
            : 'Photos are automatically resized & compressed in your browser before saving.'}
        </p>
      </div>

      {uploadError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Thumbnail Strip with Reorder, Cover & Delete */}
      {editing.galleryUrls.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {editing.galleryUrls.map((url, idx) => {
            const isCover = url === editing.imageUrl || (idx === 0 && !editing.imageUrl);
            return (
              <div
                key={`${url.slice(0, 48)}-${idx}`}
                data-testid={`admin-gallery-item-${idx}`}
                className={`relative overflow-hidden rounded-xl border bg-slate-950 p-1.5 ${
                  isCover ? 'border-cyan-400' : 'border-slate-800'
                }`}
              >
                <img
                  src={url}
                  alt={`Photo ${idx + 1}`}
                  className="aspect-[4/3] w-full rounded-lg object-cover"
                />
                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setCoverPhoto(url)}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-1.5 text-[10px] font-semibold ${
                      isCover
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isCover ? 'fill-cyan-300' : ''}`} />
                    <span>
                      {isCover ? (isFa ? 'اصلی' : 'Cover') : isFa ? 'انتخاب' : 'Set'}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePhoto(idx, -1)}
                      aria-label="Move photo left"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === editing.galleryUrls.length - 1}
                      onClick={() => movePhoto(idx, 1)}
                      aria-label="Move photo right"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      aria-label="Remove photo"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Optional Paste URL */}
      <div className="flex gap-2">
        <input
          aria-label={isFa ? 'نشانی تصویر محصول' : 'Product image URL'}
          type="text"
          dir="ltr"
          value={manualUrlInput}
          onChange={(e) => setManualUrlInput(e.target.value)}
          placeholder={
            isFa
              ? 'یا لینک تصویر (https://... یا /assets/...) را وارد کنید'
              : 'Or paste image URL (https://... or /assets/...)'
          }
          className={SHOP_ADMIN_INPUT_CLASS}
        />
        <button
          type="button"
          onClick={handleAddManualUrl}
          className="min-h-[38px] shrink-0 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:border-cyan-500"
        >
          {isFa ? '+ افزودن لینک' : '+ Add URL'}
        </button>
      </div>

      {/* Built-in Local Gallery Asset Picker */}
      <details className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
        <summary className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
          <Images className="h-3.5 w-3.5" />
          <span>
            {isFa
              ? 'انتخاب سریع از گالری تصاویر داخلی سایت'
              : 'Pick from built-in site image gallery'}
          </span>
        </summary>
        <div className="mt-2.5 grid grid-cols-5 gap-2 sm:grid-cols-5">
          {BUILTIN_GALLERY_ASSETS.map((assetUrl) => {
            const alreadyAdded = editing.galleryUrls.includes(assetUrl);
            return (
              <button
                key={assetUrl}
                type="button"
                disabled={
                  alreadyAdded ||
                  editing.galleryUrls.length >= MAX_GALLERY_PHOTOS
                }
                onClick={() => {
                  const nextGallery = [...editing.galleryUrls, assetUrl].slice(
                    0,
                    MAX_GALLERY_PHOTOS
                  );
                  setEditing({
                    ...editing,
                    galleryUrls: nextGallery,
                    imageUrl: editing.imageUrl || assetUrl,
                  });
                }}
                className={`group relative overflow-hidden rounded-lg border transition-all disabled:opacity-40 ${
                  alreadyAdded
                    ? 'border-emerald-500'
                    : 'border-slate-700 hover:border-cyan-400'
                }`}
              >
                <img
                  src={assetUrl}
                  alt="Gallery preset"
                  className="aspect-square w-full object-cover"
                />
                {alreadyAdded && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-emerald-300">
                    <Check className="h-4 w-4" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </details>
    </div>
  );
};
