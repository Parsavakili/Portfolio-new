import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';
import { formatVoiceDuration } from '../utils/voiceRecorder';

interface VoiceMessageBubbleProps {
  audioUrl?: string;
  durationSec?: number;
  transcribedText?: string;
  fallbackText?: string;
  isTranscribing?: boolean;
  isRtl: boolean;
}

export const VoiceMessageBubble: React.FC<VoiceMessageBubbleProps> = ({
  audioUrl,
  durationSec,
  transcribedText,
  fallbackText,
  isTranscribing = false,
  isRtl,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState<number>(durationSec ?? 0);

  useEffect(() => {
    if (typeof durationSec === 'number' && durationSec > 0) {
      setResolvedDuration((prev) => (prev > 0 ? prev : durationSec));
    }
  }, [durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setResolvedDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setResolvedDuration(audio.duration);
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const handlePause = () => setIsPlaying(false);
    const handlePlay = () => setIsPlaying(true);

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('play', handlePlay);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('play', handlePlay);
    };
  }, [audioUrl]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    try {
      if (audio.paused) {
        await audio.play();
      } else {
        audio.pause();
      }
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    const total = resolvedDuration || durationSec || 0;
    if (total <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * total;
    setCurrentTime(audio.currentTime);
  };

  const totalSec = resolvedDuration > 0 ? resolvedDuration : durationSec ?? 0;
  const progressPct = totalSec > 0 ? Math.min(100, (currentTime / totalSec) * 100) : 0;
  const displayTime =
    isPlaying && currentTime > 0
      ? formatVoiceDuration(currentTime, false)
      : formatVoiceDuration(totalSec, false);

  const visibleTranscript = (transcribedText || '').trim();
  const displayCaption =
    visibleTranscript ||
    (isTranscribing
      ? isRtl
        ? 'در حال تبدیل صدا به متن...'
        : 'Transcribing voice...'
      : !audioUrl && fallbackText
        ? fallbackText
        : '');

  return (
    <div className="min-w-[210px] space-y-2" data-testid="ai-voice-message-bubble">
      {/* Compact VS Code-styled Audio Player Bar */}
      <div
        dir="ltr"
        className="flex items-center gap-2.5 rounded-xl border border-[#3E4451] bg-[#1E222A]/95 px-2.5 py-2 text-[#D4D4D4] shadow-inner"
      >
        {audioUrl ? (
          <>
            <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />
            <button
              type="button"
              onClick={() => void togglePlayback()}
              aria-label={isPlaying ? (isRtl ? 'توقف پخش صدا' : 'Pause voice') : (isRtl ? 'پخش پیام صوتی' : 'Play voice')}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#282C34] text-[#9CDCFE] transition-colors hover:bg-[#323842] hover:text-white"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />}
            </button>
            <div
              role="slider"
              aria-label={isRtl ? 'نوار پیشرفت صدا' : 'Audio progress'}
              aria-valuemin={0}
              aria-valuemax={Math.round(totalSec)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onClick={handleSeek}
              className="relative flex h-5 flex-1 cursor-pointer items-center"
            >
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#2E3440]">
                <div
                  className="h-full rounded-full bg-[#61AFEF] transition-[width] duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <span className="shrink-0 font-mono text-[10px] text-[#ABB2BF] tabular-nums">
              {displayTime}
            </span>
          </>
        ) : (
          <div className="flex flex-1 items-center gap-1.5 text-[11px] text-[#9CDCFE]">
            <Mic className="h-3.5 w-3.5 shrink-0" />
            {totalSec > 0 && (
              <span className="font-mono text-[10px] text-[#ABB2BF] tabular-nums">
                {formatVoiceDuration(totalSec, false)}
              </span>
            )}
          </div>
        )}
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#3E4451] bg-[#282C34] px-1.5 py-0.5 text-[10px] font-medium text-[#9CDCFE]">
          <Mic className="h-2.5 w-2.5" />
          <span>{isRtl ? 'پیام صوتی' : 'Voice'}</span>
        </span>
      </div>

      {/* Recognized Transcription */}
      {displayCaption && (
        <p
          dir="auto"
          className={`whitespace-pre-wrap text-xs leading-relaxed font-sans ${
            isTranscribing && !visibleTranscript ? 'italic opacity-75' : 'opacity-95'
          }`}
        >
          {displayCaption}
        </p>
      )}
    </div>
  );
};
