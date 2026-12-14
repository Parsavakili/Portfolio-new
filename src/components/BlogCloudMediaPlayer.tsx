import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BlogMediaAttachment, BlogMediaKind } from '../blog/blogTypes';
import { resolveBlogTheme, type BlogThemeConfig } from '../blog/blogThemes';
import { resolveCloudMediaUrl } from '../blog/cloudMedia';

interface BlogCloudMediaPlayerProps {
  item: BlogMediaAttachment;
  isFa: boolean;
  themeConfig?: BlogThemeConfig;
}

interface MediaProbeCacheEntry {
  kind: BlogMediaKind;
  filename: string | null;
}

const CLIENT_MEDIA_PROBE_CACHE = new Map<string, MediaProbeCacheEntry>();

const WAVEFORM_BAR_HEIGHTS = [
  32, 56, 40, 74, 92, 50, 68, 84, 44, 62, 95, 72,
  48, 82, 64, 54, 88, 74, 42, 66, 90, 58, 78, 46,
  70, 86, 52, 64, 76, 44, 60, 48, 68, 84, 52, 74,
];

const GENERIC_ATTACHMENT_TITLES = new Set([
  'فایل پیوست',
  'رسانه پیوست',
  'لینک ابری',
  'attachment',
  'attached media',
  'cloud link',
]);

function formatAudioClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function cleanDisplayFilename(filename: string | null | undefined): string {
  if (!filename) return '';
  return filename
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_+]+/g, ' ')
    .trim();
}

export const BlogCloudMediaPlayer: React.FC<BlogCloudMediaPlayerProps> = ({
  item,
  isFa,
  themeConfig,
}) => {
  const activeTheme = themeConfig ?? resolveBlogTheme(undefined);
  const [imgFailed, setImgFailed] = useState(false);
  // 0 = primary directStreamUrl, 1 = fallbackStreamUrl, 2 = embedUrl, 3 = recovery
  const [sourceStage, setSourceStage] = useState<0 | 1 | 2 | 3>(0);
  const [probedInfo, setProbedInfo] = useState<MediaProbeCacheEntry | null>(() => {
    return CLIENT_MEDIA_PROBE_CACHE.get(item.url) ?? null;
  });
  const [probing, setProbing] = useState(false);

  // Custom HTMLAudioElement state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);

  const initialResolved = useMemo(
    () => resolveCloudMediaUrl(item.url, item.kind),
    [item.url, item.kind]
  );

  // Reset player state whenever URL or explicitly chosen kind changes
  useEffect(() => {
    setImgFailed(false);
    setSourceStage(0);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setProbedInfo(CLIENT_MEDIA_PROBE_CACHE.get(item.url) ?? null);
  }, [item.url, item.kind]);

  // Auto-inspect extensionless cloud drive / generic URLs so any Drive audio, video,
  // image, or document opens inside an on-site Media Player instead of download-only.
  useEffect(() => {
    if (!initialResolved.safe || !initialResolved.needsMediaProbe) {
      setProbing(false);
      return;
    }
    const cached = CLIENT_MEDIA_PROBE_CACHE.get(item.url);
    if (cached) {
      setProbedInfo(cached);
      setProbing(false);
      return;
    }

    const controller = new AbortController();
    setProbing(true);
    fetch(`/api/blog/media/inspect?url=${encodeURIComponent(item.url)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.ok) return;
        const entry: MediaProbeCacheEntry = {
          kind: data.kind,
          filename: typeof data.filename === 'string' ? data.filename : null,
        };
        if (CLIENT_MEDIA_PROBE_CACHE.size >= 100) {
          const oldest = CLIENT_MEDIA_PROBE_CACHE.keys().next().value;
          if (oldest) CLIENT_MEDIA_PROBE_CACHE.delete(oldest);
        }
        CLIENT_MEDIA_PROBE_CACHE.set(item.url, entry);
        setProbedInfo(entry);
      })
      .catch(() => {
        // Keep current resolution gracefully on transient inspect network errors
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProbing(false);
        }
      });

    return () => controller.abort();
  }, [item.url, initialResolved.safe, initialResolved.needsMediaProbe]);

  const effectivePreferredKind: BlogMediaKind =
    probedInfo && probedInfo.kind !== 'link' ? probedInfo.kind : item.kind;

  const resolved = useMemo(
    () => resolveCloudMediaUrl(item.url, effectivePreferredKind),
    [item.url, effectivePreferredKind]
  );

  // Keep audio element playbackRate / volume synchronized
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    el.volume = isMuted ? 0 : volume;
  }, [playbackRate, volume, isMuted, sourceStage]);

  if (!resolved.safe) {
    return null;
  }

  const rawTitle = (isFa ? item.titleFa : item.titleEn) || item.titleEn || item.titleFa;
  const detectedName = cleanDisplayFilename(probedInfo?.filename);
  const title =
    detectedName && GENERIC_ATTACHMENT_TITLES.has(rawTitle.trim().toLowerCase())
      ? detectedName
      : rawTitle;
  const caption = isFa ? item.captionFa : item.captionEn;
  const kind = resolved.inferredKind;

  const kindLabel =
    kind === 'audio'
      ? isFa
        ? 'پخش صوتی'
        : 'Audio Player'
      : kind === 'video'
        ? isFa
          ? 'پخش ویدیو'
          : 'Video Player'
        : kind === 'image'
          ? isFa
            ? 'نمایش تصویر'
            : 'Photo Viewer'
          : kind === 'document'
            ? isFa
              ? 'پیش‌نمایش فایل'
              : 'File Viewer'
            : isFa
              ? 'رسانه ابری'
              : 'Cloud Media';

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
    setIsPlaying(false);
    setIsBuffering(false);
    if (sourceStage === 0 && hasFallbackStream) {
      setSourceStage(1);
    } else if (sourceStage < 2 && hasEmbed) {
      setSourceStage(2);
    } else {
      setSourceStage(3);
    }
  };

  const handleToggleAlternatePlayer = () => {
    setIsPlaying(false);
    setIsBuffering(false);
    if (sourceStage === 0) {
      if (hasFallbackStream) {
        setSourceStage(1);
      } else if (hasEmbed) {
        setSourceStage(2);
      }
      return;
    }
    if (sourceStage === 1 && hasEmbed) {
      setSourceStage(2);
      return;
    }
    setSourceStage(0);
  };

  const toggleAudioPlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    try {
      setIsBuffering(true);
      await el.play();
    } catch {
      setIsBuffering(false);
      // Browser autoplay or upstream decode error triggers onError if fatal
    }
  };

  const seekAudioBy = (deltaSeconds: number) => {
    const el = audioRef.current;
    if (!el) return;
    const maxVal = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : currentTime + 30;
    const next = Math.max(0, Math.min(maxVal, el.currentTime + deltaSeconds));
    el.currentTime = next;
    setCurrentTime(next);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    const next = Number.parseFloat(e.target.value);
    if (!Number.isFinite(next)) return;
    setCurrentTime(next);
    if (el) el.currentTime = next;
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 0.75];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    setPlaybackRate(rates[nextIdx]);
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

  const finiteDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPct =
    finiteDuration > 0 ? Math.min(100, Math.max(0, (currentTime / finiteDuration) * 100)) : 0;

  return (
    <div
      data-testid={`blog-media-player-${item.id}`}
      data-media-kind={kind}
      className={`lg-tile--adaptive overflow-hidden rounded-2xl border p-4 transition-colors ${activeTheme.mediaCardClass}`}
    >
      {/* Header metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${activeTheme.mediaIconBoxClass}`}
          >
            <KindIcon className={`h-4.5 w-4.5 ${isPlaying ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">
              {title}
            </h4>
            <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{kindLabel}</span>
              {(item.duration || finiteDuration > 0) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {finiteDuration > 0 ? formatAudioClock(finiteDuration) : item.duration}
                  </span>
                </>
              )}
              {probing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-300">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {isFa ? 'در حال آماده کردن پخش‌کننده...' : 'Preparing player...'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Quiet secondary utility actions (player itself is primary) */}
        <div className="flex shrink-0 items-center gap-1">
          {canSwitchPlayer && (
            <button
              type="button"
              onClick={handleToggleAlternatePlayer}
              className="lg-btn--adaptive inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-semibold"
              title={isFa ? 'تغییر حالت پخش‌کننده' : 'Switch player mode'}
            >
              <RefreshCw className="h-3 w-3" />
              <span>
                {sourceStage > 0
                  ? isFa
                    ? 'پخش اصلی'
                    : 'Primary'
                  : isFa
                    ? 'پخش جایگزین'
                    : 'Alt Player'}
              </span>
            </button>
          )}
          <a
            href={resolved.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={isFa ? 'باز کردن منبع' : 'Open source'}
            title={isFa ? 'باز کردن منبع' : 'Open source'}
            className="lg-btn--adaptive inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {resolved.downloadUrl && (
            <a
              href={resolved.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={isFa ? 'ذخیره فایل' : 'Save file'}
              title={isFa ? 'ذخیره فایل' : 'Save file'}
              className="lg-btn--adaptive inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          )}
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
          data-testid="blog-custom-audio-deck"
          className={`space-y-3 rounded-xl border p-3.5 ${activeTheme.mediaAudioShellClass}`}
        >
          {/* Real media element kept mounted cleanly for hardware playback & browser compatibility */}
          <audio
            ref={audioRef}
            key={`${item.id}-${sourceStage}-${activeStreamUrl}`}
            preload="metadata"
            src={activeStreamUrl}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(Number.isFinite(d) && d > 0 ? d : 0);
              setIsBuffering(false);
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
              setIsBuffering(false);
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0 && d !== duration) {
                setDuration(d);
              }
            }}
            onPlay={() => {
              setIsPlaying(true);
              setIsBuffering(false);
            }}
            onPlaying={() => {
              setIsPlaying(true);
              setIsBuffering(false);
            }}
            onPause={() => {
              setIsPlaying(false);
              setIsBuffering(false);
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onEnded={() => {
              setIsPlaying(false);
              setIsBuffering(false);
            }}
            onError={advanceOnStreamError}
            className="sr-only"
          />

          {/* Interactive Custom Studio Deck Row (always LTR scrubbing for intuitive timeline math) */}
          <div dir="ltr" className="flex items-center gap-3">
            {/* Play / Pause Primary Action */}
            <button
              type="button"
              data-testid="blog-audio-toggle"
              onClick={toggleAudioPlay}
              aria-label={isPlaying ? (isFa ? 'توقف' : 'Pause') : isFa ? 'پخش' : 'Play'}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-md transition active:scale-95 ${activeTheme.activeTabClass}`}
            >
              {isBuffering ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 translate-x-0.5 fill-current" />
              )}
            </button>

            {/* Scrubbable Harmonic Bar + Time Display */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="relative flex h-8 items-center overflow-hidden">
                {/* Visual Harmonic Equalizer Bars */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex h-7 w-full items-center justify-between gap-[2px] sm:gap-[3px]"
                >
                  {WAVEFORM_BAR_HEIGHTS.map((hPct, idx) => {
                    const barPct = ((idx + 1) / WAVEFORM_BAR_HEIGHTS.length) * 100;
                    const played = barPct <= progressPct;
                    return (
                      <span
                        key={idx}
                        style={{ height: `${isPlaying && played ? Math.min(100, hPct + 12) : hPct}%` }}
                        className={`min-w-[2px] max-w-[4px] flex-1 rounded-full transition-all duration-150 ${
                          played
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-slate-300/80 dark:bg-white/15'
                        }`}
                      />
                    );
                  })}
                </div>
                <input
                  type="range"
                  data-testid="blog-audio-scrubber"
                  aria-label={isFa ? 'نوار پیشرفت پخش' : 'Playback progress'}
                  min={0}
                  max={finiteDuration > 0 ? finiteDuration : Math.max(currentTime + 1, 100)}
                  step={0.1}
                  value={currentTime}
                  onChange={handleScrub}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <span>
                  {formatAudioClock(currentTime)}{' '}
                  <span className="text-slate-400 dark:text-slate-500">/</span>{' '}
                  {finiteDuration > 0 ? formatAudioClock(finiteDuration) : item.duration || '--:--'}
                </span>

                {/* Deck Secondary Controls */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="blog-audio-back-10"
                    onClick={() => seekAudioBy(-10)}
                    aria-label={isFa ? '۱۰ ثانیه به عقب' : 'Back 10 seconds'}
                    title="-10s"
                    className="inline-flex h-7 items-center gap-0.5 rounded-lg px-1.5 text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="text-[10px]">10</span>
                  </button>
                  <button
                    type="button"
                    data-testid="blog-audio-fwd-10"
                    onClick={() => seekAudioBy(10)}
                    aria-label={isFa ? '۱۰ ثانیه به جلو' : 'Forward 10 seconds'}
                    title="+10s"
                    className="inline-flex h-7 items-center gap-0.5 rounded-lg px-1.5 text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    <span className="text-[10px]">10</span>
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="blog-audio-speed"
                    onClick={cyclePlaybackRate}
                    aria-label={isFa ? 'سرعت پخش' : 'Playback speed'}
                    className="inline-flex h-7 min-w-[38px] items-center justify-center rounded-lg px-1.5 text-[10px] font-bold text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    {playbackRate}x
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? (isFa ? 'وصل صدا' : 'Unmute') : isFa ? 'بی‌صدا' : 'Mute'}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label={isFa ? 'میزان صدا' : 'Volume'}
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const next = Number.parseFloat(e.target.value);
                      setVolume(next);
                      if (next > 0 && isMuted) setIsMuted(false);
                    }}
                    className="hidden h-1 w-14 cursor-pointer accent-emerald-500 sm:block"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : showDirectVideo ? (
        <div
          data-testid="blog-custom-video-player"
          className="overflow-hidden rounded-xl border border-slate-200/70 bg-black shadow-inner dark:border-white/10"
        >
          <video
            key={`${item.id}-${sourceStage}-${activeStreamUrl}`}
            controls
            preload="metadata"
            playsInline
            controlsList="nodownload"
            src={activeStreamUrl}
            onError={advanceOnStreamError}
            className="aspect-video w-full"
          />
        </div>
      ) : showEmbed && resolved.embedUrl ? (
        <div
          data-testid="blog-embedded-cloud-player"
          className={`overflow-hidden rounded-xl border border-slate-200/70 bg-slate-950 dark:border-white/10 ${
            kind === 'audio'
              ? resolved.provider === 'google-drive'
                ? 'h-[150px]'
                : 'h-[166px]'
              : kind === 'document'
                ? 'h-[460px]'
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
      ) : kind === 'document' && /\.pdf(?:[?#]|$)/i.test(resolved.originalUrl) ? (
        <div className="h-[460px] overflow-hidden rounded-xl border border-slate-200/70 bg-slate-950 dark:border-white/10">
          <iframe
            src={resolved.originalUrl}
            title={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0"
          />
        </div>
      ) : showPlaybackRecovery ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-xs ${activeTheme.mediaAudioShellClass}`}
        >
          <span className="text-slate-600 dark:text-slate-300">
            {isFa
              ? 'پخش مستقیم در این لحظه آماده نشد؛ می‌توانید دوباره امتحان کنید یا در درایو اصلی باز کنید.'
              : 'Direct playback could not load right now — try again or open in source drive.'}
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
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-xs ${activeTheme.mediaAudioShellClass}`}
        >
          <span className="text-slate-600 dark:text-slate-300">
            {probing
              ? isFa
                ? 'در حال تشخیص خودکار نوع فایل برای پخش داخل سایت...'
                : 'Detecting cloud media format for on-site playback...'
              : isFa
                ? 'لینک آماده است — برای مشاهده یا پخش در پنجره اصلی باز کنید.'
                : 'Cloud link is ready to open.'}
          </span>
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
      )}

      {caption && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {caption}
        </p>
      )}
    </div>
  );
};
