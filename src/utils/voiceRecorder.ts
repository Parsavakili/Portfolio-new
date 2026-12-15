export const MAX_VOICE_DURATION_SEC = 60;
export const VOICE_WARNING_THRESHOLD_SEC = 50;
export const VOICE_BITRATE_BPS = 24_000;

export interface RecordedAudioPayload {
  blob: Blob;
  audioUrl: string;
  base64Data: string;
  mimeType: string;
  durationSec: number;
}

const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
] as const;

export function isVoiceRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Selects the first cross-browser supported audio MIME type in priority order:
 * audio/webm;codecs=opus -> audio/webm -> audio/mp4 -> audio/ogg
 * Works reliably on Android Chrome/Samsung Browser, iOS Safari, and Desktop.
 */
export function getSupportedAudioMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return 'audio/webm';
  }
  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    try {
      if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore browser quirks
    }
  }
  return '';
}

/**
 * Strips codec parameters (e.g. "audio/webm;codecs=opus" -> "audio/webm")
 * so backend/Gemini inlineData receives a clean standard audio MIME type.
 */
export function normalizeAudioMimeTypeForApi(rawMime: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base.startsWith('audio/')) {
    return base;
  }
  return 'audio/webm';
}

export function createSafeMediaRecorder(stream: MediaStream, preferredMime: string): {
  recorder: MediaRecorder;
  mimeType: string;
} {
  const attempts: MediaRecorderOptions[] = [];
  if (preferredMime) {
    attempts.push({ mimeType: preferredMime, audioBitsPerSecond: VOICE_BITRATE_BPS });
    attempts.push({ mimeType: preferredMime });
  }
  attempts.push({ audioBitsPerSecond: VOICE_BITRATE_BPS });
  attempts.push({});

  for (const opts of attempts) {
    try {
      const recorder = new MediaRecorder(stream, opts);
      const effectiveMime = recorder.mimeType || preferredMime || 'audio/webm';
      return { recorder, mimeType: effectiveMime };
    } catch {
      // Try next fallback configuration
    }
  }
  const fallbackRecorder = new MediaRecorder(stream);
  return {
    recorder: fallbackRecorder,
    mimeType: fallbackRecorder.mimeType || 'audio/webm',
  };
}

export function formatVoiceDuration(totalSeconds: number, padMinutes = false): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  const minStr = padMinutes ? String(mins).padStart(2, '0') : String(mins);
  return `${minStr}:${String(secs).padStart(2, '0')}`;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      if (!res) {
        resolve('');
        return;
      }
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}
