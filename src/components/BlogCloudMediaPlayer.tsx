import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Music,
  Play,
} from 'lucide-react';
import type { BlogMediaAttachment } from '../blog/blogTypes';
import { resolveCloudMediaUrl } from '../blog/cloudMedia';

interface BlogCloudMediaPlayerProps {
  item: BlogMediaAttachment;
  isFa: boolean;
}

export const BlogCloudMediaPlayer: React.FC<BlogCloudMediaPlayerProps> = ({
  item,
  isFa,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [embedLoaded, setEmbedLoaded] = useState(
    item.kind === 'audio' || item.provider === 'soundcloud' || item.provider === 'spotify'
  );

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

  return (
    <div className="lg-tile--adaptive overflow-hidden rounded-2xl border border-slate-200/80 bg-white/75 p-4 dark:border-white/10 dark:bg-slate-900/60">
      {/* Header metadata row (clean unboxed text, zero pill clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <KindIcon className="h-4 w-4" />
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

        <div className="flex shrink-0 items-center gap-2">
          {resolved.downloadUrl && (
            <a
              href={resolved.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lg-btn--adaptive inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isFa ? 'دانلود' : 'Download'}</span>
            </a>
          )}
          <a
            href={resolved.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-btn--adaptive inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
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
      ) : kind === 'audio' && resolved.directStreamUrl ? (
        <div className="rounded-xl border border-slate-200/70 bg-slate-100/80 p-3 dark:border-white/10 dark:bg-slate-950/70">
          <audio
            controls
            preload="none"
            src={resolved.directStreamUrl}
            className="w-full"
          />
        </div>
      ) : kind === 'video' && resolved.directStreamUrl ? (
        <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-black dark:border-white/10">
          <video
            controls
            preload="metadata"
            src={resolved.directStreamUrl}
            className="aspect-video w-full"
          />
        </div>
      ) : resolved.embedUrl ? (
        embedLoaded ? (
          <div
            className={`overflow-hidden rounded-xl border border-slate-200/70 bg-slate-950 dark:border-white/10 ${
              kind === 'audio'
                ? resolved.provider === 'google-drive'
                  ? 'h-[110px]'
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
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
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
      ) : null}

      {caption && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {caption}
        </p>
      )}
    </div>
  );
};
