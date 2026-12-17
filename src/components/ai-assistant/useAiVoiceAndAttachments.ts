import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_VOICE_DURATION_SEC,
  blobToBase64,
  createSafeMediaRecorder,
  getSupportedAudioMimeType,
  isVoiceRecordingSupported,
} from '../../utils/voiceRecorder';
import {
  MAX_CHAT_ATTACHMENTS,
  type PendingChatAttachment,
  processUploadedChatFile,
} from '../../utils/chatAttachmentUtils';
import type { ChatVoicePayload } from './types';

interface UseAiVoiceAndAttachmentsArgs {
  isRtl: boolean;
  getStreamState: () => {
    loading: boolean;
    quotaCooldownSec: number;
    guestLimitReached: boolean;
  };
  openGuestAuthModal: () => void;
  onVoiceReady: (voicePayload: ChatVoicePayload) => Promise<void>;
}

export function useAiVoiceAndAttachments({
  isRtl,
  getStreamState,
  openGuestAuthModal,
  onVoiceReady,
}: UseAiVoiceAndAttachmentsArgs) {
  const [pendingAttachments, setPendingAttachments] = useState<PendingChatAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentPayloadsRef = useRef<Map<string, PendingChatAttachment[]>>(new Map());

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTimeSec, setRecordingTimeSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(12).fill(0.18));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingTimeRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const createdAudioUrlsRef = useRef<Set<string>>(new Set());

  const onVoiceReadyRef = useRef(onVoiceReady);
  onVoiceReadyRef.current = onVoiceReady;

  const cleanupAudioAnalyser = useCallback(() => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        void audioContextRef.current.close();
      } catch {
        // Ignore close errors
      }
      audioContextRef.current = null;
    }
    setAudioLevels(Array(12).fill(0.18));
  }, []);

  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(
    (shouldSend: boolean) => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      cleanupAudioAnalyser();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      let stoppedActiveRecorder = false;
      if (recorder && recorder.state !== 'inactive') {
        if (!shouldSend) {
          recorder.onstop = null;
          recorder.ondataavailable = null;
        }
        try {
          recorder.stop();
          stoppedActiveRecorder = true;
        } catch {
          // Ignore stop race
        }
      }

      if (!shouldSend || !stoppedActiveRecorder) {
        releaseMediaStream();
      }

      setIsRecording(false);
    },
    [cleanupAudioAnalyser, releaseMediaStream]
  );

  const cancelRecording = useCallback(() => {
    stopRecording(false);
    audioChunksRef.current = [];
    recordingTimeRef.current = 0;
    setRecordingTimeSec(0);
  }, [stopRecording]);

  const startAudioLevelMonitor = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        return;
      }
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioContextRef.current = ctx;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let lastUpdate = 0;

      const tick = (ts: number) => {
        if (ts - lastUpdate >= 70) {
          lastUpdate = ts;
          analyser.getByteFrequencyData(dataArray);
          const nextBars: number[] = [];
          const step = Math.max(1, Math.floor(dataArray.length / 12));
          for (let i = 0; i < 12; i++) {
            const val = dataArray[Math.min(dataArray.length - 1, i * step)] ?? 0;
            nextBars.push(Math.max(0.16, Math.min(1, val / 195)));
          }
          setAudioLevels(nextBars);
        }
        analyserRafRef.current = window.requestAnimationFrame(tick);
      };
      analyserRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Fallback to static bars if Web Audio API is unavailable
    }
  }, []);

  const startRecording = useCallback(async () => {
    const { loading, quotaCooldownSec, guestLimitReached } = getStreamState();
    if (loading || quotaCooldownSec > 0) return;
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    if (!isVoiceRecordingSupported()) {
      setUploadError(
        isRtl
          ? 'دسترسی به میکروفون مسدود است یا مرورگر از ضبط صدا پشتیبانی نمی‌کند.'
          : 'Microphone access is blocked or your browser does not support audio recording.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const preferredMime = getSupportedAudioMimeType();
      const { recorder, mimeType } = createSafeMediaRecorder(stream, preferredMime);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recordingTimeRef.current = 0;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        try {
          stream.getTracks().forEach((t) => t.stop());
          if (mediaStreamRef.current === stream) {
            mediaStreamRef.current = null;
          }
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          const duration = Math.max(1, recordingTimeRef.current);
          recordingTimeRef.current = 0;
          setRecordingTimeSec(0);

          const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
          if (blob.size < 120) {
            setUploadError(
              isRtl
                ? 'صدای ضبط‌شده خیلی کوتاه بود. لطفاً دوباره امتحان کنید.'
                : 'Voice recording was too short. Please try again.'
            );
            return;
          }

          const audioUrl = URL.createObjectURL(blob);
          createdAudioUrlsRef.current.add(audioUrl);
          const base64Data = await blobToBase64(blob);
          if (!base64Data) return;

          await onVoiceReadyRef.current({
            blob,
            audioUrl,
            base64Data,
            mimeType: mimeType || 'audio/webm',
            durationSec: duration,
          });
        } finally {
          stream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // Ignore track stop errors
            }
          });
          if (mediaStreamRef.current === stream) {
            mediaStreamRef.current = null;
          }
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingTimeSec(0);
      setUploadError(null);
      startAudioLevelMonitor(stream);

      recordingTimerRef.current = window.setInterval(() => {
        recordingTimeRef.current += 1;
        const nextSec = recordingTimeRef.current;
        setRecordingTimeSec(nextSec);
        if (nextSec >= MAX_VOICE_DURATION_SEC) {
          stopRecording(true);
        }
      }, 1000);
    } catch {
      releaseMediaStream();
      cleanupAudioAnalyser();
      setUploadError(
        isRtl
          ? 'دسترسی به میکروفون مسدود است یا مرورگر از ضبط صدا پشتیبانی نمی‌کند.'
          : 'Microphone access is blocked or your browser does not support audio recording.'
      );
    }
  }, [
    cleanupAudioAnalyser,
    getStreamState,
    isRtl,
    openGuestAuthModal,
    releaseMediaStream,
    startAudioLevelMonitor,
    stopRecording,
  ]);

  useEffect(() => {
    const urlsRef = createdAudioUrlsRef;
    return () => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (analyserRafRef.current !== null) {
        window.cancelAnimationFrame(analyserRafRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioContextRef.current) {
        try {
          void audioContextRef.current.close();
        } catch {
          // Ignore close errors
        }
      }
      for (const url of urlsRef.current) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors
        }
      }
      urlsRef.current.clear();
    };
  }, []);

  const handleAddFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const { guestLimitReached } = getStreamState();
      if (guestLimitReached) {
        openGuestAuthModal();
        return;
      }
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setUploadError(null);
      const availableSlots = Math.max(0, MAX_CHAT_ATTACHMENTS - pendingAttachments.length);
      if (availableSlots <= 0) {
        setUploadError(
          isRtl
            ? `حداکثر ${MAX_CHAT_ATTACHMENTS.toLocaleString('fa-IR')} فایل در هر پیام قابل پیوست است.`
            : `You can attach up to ${MAX_CHAT_ATTACHMENTS} files per message.`
        );
        return;
      }

      const toProcess = files.slice(0, availableSlots);
      const added: PendingChatAttachment[] = [];
      let firstError: string | null = null;

      if (files.length > availableSlots) {
        firstError = isRtl
          ? `حداکثر ${MAX_CHAT_ATTACHMENTS.toLocaleString('fa-IR')} فایل در هر پیام مجاز است.`
          : `At most ${MAX_CHAT_ATTACHMENTS} files are allowed per message.`;
      }

      for (const file of toProcess) {
        const result = await processUploadedChatFile(file, isRtl);
        if (result.attachment) {
          added.push(result.attachment);
        } else if (result.error && !firstError) {
          firstError = result.error;
        }
      }

      if (added.length > 0) {
        setPendingAttachments((prev) =>
          [...prev, ...added].slice(0, MAX_CHAT_ATTACHMENTS)
        );
      }
      if (firstError) {
        setUploadError(firstError);
      }
    },
    [getStreamState, isRtl, openGuestAuthModal, pendingAttachments.length]
  );

  const handleRemovePendingAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
    setUploadError(null);
  }, []);

  return {
    pendingAttachments,
    setPendingAttachments,
    uploadError,
    setUploadError,
    isDraggingFile,
    setIsDraggingFile,
    fileInputRef,
    attachmentPayloadsRef,
    isRecording,
    recordingTimeSec,
    audioLevels,
    startRecording,
    stopRecording,
    cancelRecording,
    handleAddFiles,
    handleRemovePendingAttachment,
  };
}
