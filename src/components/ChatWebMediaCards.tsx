import React, { useState } from 'react';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';
import {
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Link2,
  Play,
  X,
} from 'lucide-react';
import type {
  ChatWebImage,
  ChatWebMedia,
  ChatWebVideo,
} from '../utils/chatHistoryStorage';

/**
 * Validates that an external link uses strictly http: or https:.
 */
export function isSafeWebHref(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates that an external image URL uses https: (CSP img-src compliant)
 * or root-relative `/...` while blocking data/javascript/svg URIs.
 */
export function isSafeWebImageUrl(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (/\.svg(?:$|\?)/i.test(u.pathname + u.search)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Strict CSP-aligned allowlist for safe inline video iframes
 * (matches frame-src in securityHelpers.ts).
 */
export function isSafeAllowedVideoEmbed(url: string | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:') return false;
    if (
      u.hostname === 'www.youtube-nocookie.com' &&
      /^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)
    ) {
      return true;
    }
    if (
      u.hostname === 'player.vimeo.com' &&
      /^\/video\/\d{6,12}$/.test(u.pathname)
    ) {
      return true;
    }
    if (
      u.hostname === 'www.aparat.com' &&
      /^\/video\/video\/embed\/videohash\/[A-Za-z0-9_-]{4,16}\/vt\/frame$/i.test(
        u.pathname
      )
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface LightboxImageState {
  url: string;
  alt: string;
  sourceUrl?: string;
  sourceTitle?: string;
}

/**
 * Safe inline Markdown image renderer for react-markdown.
 * Uses no-referrer to bypass hotlink blocks and silently hides on load error
 * so broken external images never disrupt the chat stream.
 */
export const SafeMarkdownImage: React.FC<{
  src?: string;
  alt?: string;
  onOpenLightbox?: (img: LightboxImageState) => void;
}> = ({ src, alt, onOpenLightbox }) => {
  const [failed, setFailed] = useState(false);
  if (failed || !isSafeWebImageUrl(src)) return null;

  const caption = (alt || '').trim();
  return (
    <figure className="my-2.5 overflow-hidden rounded-xl border border-[#3E4451]/80 bg-[#161B22]">
      <button
        type="button"
        onClick={() =>
          onOpenLightbox?.({
            url: src,
            alt: caption,
          })
        }
        className="block w-full cursor-zoom-in overflow-hidden bg-black/30 text-center"
      >
        <img
          src={src}
          alt={caption}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="mx-auto max-h-60 w-full object-contain transition-transform duration-200 hover:scale-[1.01]"
        />
      </button>
      {caption && (
        <figcaption className="border-t border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

function isSvgDiagramThumbnailUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /\.svg(?:\/\d+px-[^/?#]+)?(?:$|\?)/i.test(url);
}

const ScrapedImageTile: React.FC<{
  image: ChatWebImage;
  onOpenLightbox: (img: LightboxImageState) => void;
}> = ({ image, onOpenLightbox }) => {
  const [failed, setFailed] = useState(false);
  if (failed || !isSafeWebImageUrl(image.url)) return null;
  const isDiagram = isSvgDiagramThumbnailUrl(image.url);

  return (
    <button
      type="button"
      onClick={() =>
        onOpenLightbox({
          url: image.url,
          alt: image.alt,
          sourceUrl: image.sourceUrl,
          sourceTitle: image.sourceTitle,
        })
      }
      className="group relative overflow-hidden rounded-xl border border-[#3E4451] bg-[#161B22] text-start transition-colors hover:border-cyan-400/60"
    >
      <div
        className={`aspect-[16/10] w-full overflow-hidden ${
          isDiagram ? 'bg-[#F8FAFC] p-1.5' : 'bg-[#0D1117]'
        }`}
      >
        <img
          src={image.url}
          alt={image.alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full transition-transform duration-300 group-hover:scale-105 ${
            isDiagram ? 'object-contain' : 'object-cover'
          }`}
        />
      </div>
      <div className="px-2 py-1.5">
        <p className="truncate text-[10px] font-medium text-slate-200">
          {image.alt || image.sourceTitle}
        </p>
      </div>
    </button>
  );
};

const ScrapedVideoCard: React.FC<{
  video: ChatWebVideo;
  isRtl: boolean;
}> = ({ video, isRtl }) => {
  const [playing, setPlaying] = useState(false);
  const [directFailed, setDirectFailed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  const canEmbedIframe =
    video.kind !== 'direct' && isSafeAllowedVideoEmbed(video.embedUrl);
  const canPlayDirect =
    video.kind === 'direct' &&
    !directFailed &&
    typeof video.srcUrl === 'string' &&
    video.srcUrl.startsWith('https://');
  const safeWatchUrl = isSafeWebHref(video.watchUrl) ? video.watchUrl : undefined;
  const safeThumb =
    !thumbFailed && isSafeWebImageUrl(video.thumbnailUrl)
      ? video.thumbnailUrl
      : undefined;

  return (
    <div className="overflow-hidden rounded-xl border border-[#3E4451] bg-[#161B22]">
      {canPlayDirect ? (
        <div className="bg-black">
          <video
            src={video.srcUrl}
            poster={safeThumb}
            controls
            playsInline
            preload="metadata"
            onError={() => setDirectFailed(true)}
            className="max-h-64 w-full"
          />
        </div>
      ) : canEmbedIframe && playing ? (
        <div className="relative aspect-video w-full bg-black">
          <iframe
            src={video.embedUrl}
            title={video.title}
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (canEmbedIframe) {
              setPlaying(true);
            }
          }}
          disabled={!canEmbedIframe}
          className="group relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[#0D1117] text-white disabled:cursor-default"
        >
          {safeThumb ? (
            <img
              src={safeThumb}
              alt={video.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setThumbFailed(true)}
              className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-95"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-400">
              <Film className="h-8 w-8 text-cyan-400/75" />
              <span className="text-[11px]">{video.provider}</span>
            </div>
          )}
          {canEmbedIframe && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/20">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-cyan-500/90 text-slate-950 shadow-lg transition-transform group-hover:scale-110">
                <Play className="h-5 w-5 fill-current" />
              </span>
            </span>
          )}
          <span className="absolute top-2 left-2 rounded-md border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
            {video.provider}
          </span>
        </button>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2.5 py-2 text-[11px]">
        <span className="min-w-0 flex-1 truncate font-medium text-slate-200">
          {video.title}
        </span>
        {safeWatchUrl && (
          <a
            href={safeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/8 px-2 py-1 text-[10px] font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 hover:text-cyan-200"
          >
            <span>{isRtl ? 'باز کردن' : 'Open'}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
};

const SourceFavicon: React.FC<{ src?: string }> = ({ src }) => {
  const [failed, setFailed] = useState(false);
  if (failed || !isSafeWebImageUrl(src)) {
    return <Globe className="h-3.5 w-3.5 shrink-0 text-cyan-400" />;
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
    />
  );
};

export const ChatWebMediaCards: React.FC<{
  media: ChatWebMedia;
  isRtl: boolean;
  onOpenLightbox: (img: LightboxImageState) => void;
}> = ({ media, isRtl, onOpenLightbox }) => {
  const safeImages = (media.images || []).filter((img) => isSafeWebImageUrl(img.url));
  const safeVideos = (media.videos || []).filter((v) => isSafeWebHref(v.watchUrl));
  const safeSources = (media.sources || []).filter((s) => isSafeWebHref(s.url));
  const safeLinks = (media.links || []).filter((l) => isSafeWebHref(l.url));

  if (
    safeImages.length === 0 &&
    safeVideos.length === 0 &&
    safeSources.length === 0 &&
    safeLinks.length === 0
  ) {
    return null;
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="mt-3 space-y-3 border-t border-white/10 pt-3">
      {/* Verified Scraped Images Gallery */}
      {safeImages.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-300">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{isRtl ? 'تصاویر برگزیده مرتبط' : 'Featured Images'}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {safeImages.slice(0, 6).map((img) => (
              <ScrapedImageTile
                key={img.url}
                image={img}
                onOpenLightbox={onOpenLightbox}
              />
            ))}
          </div>
        </div>
      )}

      {/* Playable CSP-Safe Videos */}
      {safeVideos.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
            <Film className="h-3.5 w-3.5" />
            <span>{isRtl ? 'ویدیوهای یافت‌شده' : 'Found Videos'}</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {safeVideos.slice(0, 3).map((vid) => (
              <ScrapedVideoCard
                key={vid.embedUrl || vid.srcUrl || vid.watchUrl}
                video={vid}
                isRtl={isRtl}
              />
            ))}
          </div>
        </div>
      )}

      {/* Verified Web Sources */}
      {safeSources.length > 0 && (
        <div className="space-y-1.5" data-testid="ai-grounding-sources">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-sky-300">
            <Globe className="h-3.5 w-3.5" />
            <span>{isRtl ? 'منابع بررسی شده' : 'Verified Sources'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {safeSources.slice(0, 6).map((src) => {
              const cleanDomain =
                src.domain &&
                !/vertexaisearch|grounding-api-redirect|googleusercontent/i.test(src.domain) &&
                src.domain.toLowerCase() !== src.title.trim().toLowerCase()
                  ? src.domain
                  : '';
              return (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={src.description || src.title}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#3E4451] bg-[#161B22] px-2.5 py-1.5 text-[11px] text-slate-200 transition-colors hover:border-cyan-400/60 hover:bg-[#1E242E] hover:text-white"
                >
                  <SourceFavicon src={src.favicon} />
                  <span className="max-w-[180px] truncate font-medium">{src.title}</span>
                  {cleanDomain && (
                    <span className="hidden rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-slate-300 sm:inline">
                      {cleanDomain}
                    </span>
                  )}
                  <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* Additional Related Page Links */}
      {safeLinks.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
            <Link2 className="h-3 w-3" />
            <span>{isRtl ? 'لینک‌های مرتبط در صفحه' : 'Related Page Links'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {safeLinks.slice(0, 4).map((lnk) => (
              <a
                key={lnk.url}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-cyan-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-200"
              >
                <span className="max-w-[180px] truncate">{lnk.title}</span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const WebImageLightbox: React.FC<{
  image: LightboxImageState | null;
  isRtl: boolean;
  onClose: () => void;
}> = ({ image, isRtl, onClose }) => {
  const dialogRef = useAccessibleDialog(Boolean(image && isSafeWebImageUrl(image.url)), onClose);
  if (!image || !isSafeWebImageUrl(image.url)) return null;
  const safeSource = isSafeWebHref(image.sourceUrl) ? image.sourceUrl : undefined;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'پیش‌نمایش تصویر' : 'Image preview'}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90dvh] max-w-4xl overflow-hidden rounded-2xl border border-[#3E4451] bg-[#0D1117] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={isRtl ? 'بستن پیش‌نمایش' : 'Close preview'}
          className="absolute top-3 right-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-white transition-colors hover:bg-black"
        >
          <X className="h-4 w-4" />
        </button>
        <img
          src={image.url}
          alt={image.alt}
          referrerPolicy="no-referrer"
          className={`max-h-[76dvh] w-auto max-w-full object-contain ${
            isSvgDiagramThumbnailUrl(image.url) ? 'bg-[#F8FAFC] p-3' : ''
          }`}
        />
        {(image.alt || safeSource) && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#161B22] px-4 py-2.5 text-xs text-slate-200"
          >
            <span className="min-w-0 flex-1 truncate">{image.alt || image.sourceTitle}</span>
            {safeSource && (
              <a
                href={safeSource}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-cyan-500/20 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition-colors hover:bg-cyan-500/30"
              >
                <span>{isRtl ? 'مشاهده منبع' : 'Open Source'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
