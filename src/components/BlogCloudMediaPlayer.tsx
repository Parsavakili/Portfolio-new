import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Music,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { BlogMediaAttachment } from '../blog/blogTypes';
import { resolveBlogTheme, type BlogThemeConfig } from '../blog/blogThemes';
import { resolveCloudMediaUrl } from '../blog/cloudMedia';

interface BlogCloudMediaPlayerProps {
  item: BlogMediaAttachment;
  isFa: boolean;
  themeConfig?: BlogThemeConfig;
}

export const BlogCloudMediaPlayer: React.FC<BlogCloudMediaPlayerProps> = ({
  item,
  isFa,
  themeConfig,
}) => {
  const activeTheme = themeConfig ?? resolveBlogTheme(undefined);
  const [imgFailed, setImgFailed] = useState(false);
  // 0 = primary directStreamUrl, 1 = fallbackStreamUrl, 2 = embedUrl, 3 = all failed
  const [sourceStage, setSourceStage] = useState<0 | 1 | 2 | 3>(0);
  const [embedLoaded, setEmbedLoaded] = useState(
    item.kind === 'audio' || item.provider === 'soundcloud' || item.provider === 'spotify'
  );

  // Reset fallback state cleanly when the attachment URL changes
  useEffect(() => {
    setImgFailed(false);
    setSourceStage(0);
    setEmbedLoaded(
      item.kind === 'audio' || item.provider === 'soundcloud' || item.provider === 'spotify'
    );
  }, [item.url, item.kind, item.provider]);

  const resolved = useMemo(
    () => resolveCloudMediaUrl(item.url, item.kind),
    [item.url, item.kind]
  );

  if (!resolved.safe) {
    return null;
  }

  const title = (isFa ? item.titleFa : item.titleEn) || item.titleEn || item.titleFa;
  const caption = isFa ? item.captionFa : item.captionEn;
  const kind = resolved.inferredKind;
  const kindLabel =
    kind === 'audio'
      ? isFa
        ? 'آهنگ / صوتی'
        : 'Audio'
      : kind === 'video'
        ? isFa
          ? 'ویدیو'
          : 'Video'
        : kind === 'image'
          ? isFa
            ? 'تصویر'
            : 'Photo'
          : kind === 'document'
            ? isFa
              ? 'فایل پیوست'
              : 'Document'
            : isFa
              ? 'لینک'
              : 'Link';

  const KindIcon =
    kind === 'audio'
      ? Music
      : kind === 'video'
        ? Film
        : kind === 'image'
          ? ImageIcon
          : kind === 'document'
            ? FileText
            : Link2;

  const hasPrimaryStream = Boolean(resolved.directStreamUrl);
  const hasFallbackStream =
    Boolean(resolved.fallbackStreamUrl) &&
    resolved.fallbackStreamUrl !== resolved.directStreamUrl;
  const hasEmbed = Boolean(resolved.embedUrl);

  const activeStreamUrl =
    sourceStage === 0 && hasPrimaryStream
      ? resolved.directStreamUrl
      : sourceStage === 1 && hasFallbackStream
        ? resolved.fallbackStreamUrl
        : undefined;

  const advanceOnStreamError = () => {
    if (sourceStage === 0 && hasFallbackStream) {
      setSourceStage(1);
    } else if (sourceStage < 2 && hasEmbed) {
      setSourceStage(2);
      setEmbedLoaded(true);
    } else {
      setSourceStage(3);
    }
  };

  const handleToggleAlternatePlayer = () => {
    if (sourceStage === 0) {
      if (hasFallbackStream) {
        setSourceStage(1);
      } else if (hasEmbed) {
        setSourceStage(2);
        setEmbedLoaded(true);
      }
      return;
    }
    if (sourceStage === 1 && hasEmbed) {
      setSourceStage(2);
      setEmbedLoaded(true);
      return;
    }
    setSourceStage(0);
  };

  const showDirectAudio = kind === 'audio' && Boolean(activeStreamUrl);
  const showDirectVideo = kind === 'video' && Boolean(activeStreamUrl);
  const showEmbed = hasEmbed && (!hasPrimaryStream || sourceStage === 2);
  const showPlaybackRecovery =
    (kind === 'audio' || kind === 'video') &&
    sourceStage === 3 &&
    !showDirectAudio &&
    !showDirectVideo &&
    !showEmbed;

  const canSwitchPlayer =
    (kind === 'audio' || kind === 'video') &&
    hasPrimaryStream &&
    (hasFallbackStream || hasEmbed);

  return (
    <div
      data-testid={`blog-media-player-${item.id}`}
      className={`lg-tile--adaptive overflow-hidden rounded-2xl border p-4 transition-colors ${activeTheme.mediaCardClass}`}
    >
      {/* Header metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${activeTheme.mediaIconBoxClass}`}
          >
            <KindIcon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">
              {title}
            </h4>
            <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{kindLabel}</span>
              {item.duration && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{item.duration}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {canSwitchPlayer && (
            <button
              type="button"
              onClick={handleToggleAlternatePlayer}
              className="lg-btn--adaptive inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-semibold"
            >
              <RefreshCw className="h-3 w-3" />
              <span>
                {sourceStage > 0
                  ? isFa
                    ? 'پخش اصلی'
                    : 'Primary Player'
                  : isFa
                    ? 'پخش جایگزین'
                    : 'Alt Player'}
              </span>
            </button>
          )}
          {resolved.downloadUrl && (
            <a
              href={resolved.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lg-btn--adaptive inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isFa ? 'دانلود' : 'Download'}</span>
            </a>
          )}
          <a
            href={resolved.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-btn--adaptive inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{isFa ? 'باز کردن' : 'Open'}</span>
          </a>
        </div>
      </div>

      {/* Media Surface */}
      {kind === 'image' && (resolved.directStreamUrl || resolved.thumbnailUrl) && !imgFailed ? (
        <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-slate-100 dark:border-white/10 dark:bg-slate-950">
          <img
            src={resolved.directStreamUrl || resolved.thumbnailUrl}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="max-h-[480px] w-full object-contain"
          />
        </div>
      ) : showDirectAudio ? (
        <div
          className={`rounded-xl border p-3 ${activeTheme.mediaAudioShellClass}`}
        >
          <audio
            key={`${item.id}-${sourceStage}-${activeStreamUrl}`}
            controls
            preload="metadata"
            controlsList="nodownload"
            src={activeStreamUrl}
            onError={advanceOnStreamError}
            className="w-full"
          />
        </div>
      ) : showDirectVideo ? (
        <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-black dark:border-white/10">
          <video
            key={`${item.id}-${sourceStage}-${activeStreamUrl}`}
            controls
            preload="metadata"
            playsInline
            src={activeStreamUrl}
            onError={advanceOnStreamError}
            className="aspect-video w-full"
          />
        </div>
      ) : showEmbed && resolved.embedUrl ? (
        embedLoaded ? (
          <div
            className={`overflow-hidden rounded-xl border border-slate-200/70 bg-slate-950 dark:border-white/10 ${
              kind === 'audio'
                ? resolved.provider === 'google-drive'
                  ? 'h-[140px]'
                  : 'h-[166px]'
                : kind === 'document'
                  ? 'h-[440px]'
                  : 'aspect-video'
            }`}
          >
            <iframe
              src={resolved.embedUrl}
              title={title}
              loading="lazy"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              referrerPolicy="no-referrer"
              className="h-full w-full border-0"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEmbedLoaded(true)}
            className="group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-900/90 px-4 py-8 text-white transition hover:bg-slate-900 dark:border-white/10"
          >
            {resolved.thumbnailUrl && !imgFailed && (
              <img
                src={resolved.thumbnailUrl}
                alt={title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 transition group-hover:scale-[1.02]"
              />
            )}
            <div className="relative z-10 flex items-center gap-3 rounded-xl bg-slate-950/75 px-4 py-2.5 backdrop-blur-md">
              <Play className="h-4 w-4 fill-emerald-400 text-emerald-400" />
              <span className="text-xs font-bold">
                {isFa ? `پخش ${kindLabel}` : `Play ${kindLabel}`}
              </span>
            </div>
          </button>
        )
      ) : showPlaybackRecovery ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-xs ${activeTheme.mediaAudioShellClass}`}
        >
          <span className="text-slate-600 dark:text-slate-300">
            {isFa
              ? 'پخش مستقیم در این لحظه آماده نشد؛ می‌توانید دوباره امتحان کنید یا فایل را مستقیم باز کنید.'
              : 'Direct playback could not load right now — try again or open the file directly.'}
          </span>
          <button
            type="button"
            onClick={() => setSourceStage(0)}
            className="lg-btn--adaptive inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isFa ? 'تلاش مجدد' : 'Retry'}</span>
          </button>
        </div>
      ) : null}

      {caption && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {caption}
        </p>
      )}
    </div>
  );
};
