import type { PendingChatAttachment } from '../../../utils/chatAttachmentUtils';
import type { ChatAttachmentMeta } from '../../../utils/chatHistoryStorage';
import { summarizeChatMessageForHistory } from '../../../utils/chatArtifacts';
import { getOrComputeDeviceFingerprint } from '../../../utils/deviceFingerprint';
import {
  formatVoiceDuration,
  MAX_VOICE_DURATION_SEC,
  normalizeAudioMimeTypeForApi,
} from '../../../utils/voiceRecorder';
import type { SpecializedModeId } from '../../../services/orchestrator';
import type { AcademicPaperConfig } from '../../../services/promptEngine';
import type { AgenticDocumentFormat } from '../../../utils/agenticDocumentExport';
import type { NvidiaCuoptSkillId } from '../../../services/nvidiaCuoptSkills';
import type {
  ChatAudioInput,
  ChatMessage,
  ChatPageContext,
  ChatVoicePayload,
} from '../types';

export function buildApiAttachments(attachmentsToSend: PendingChatAttachment[]) {
  return attachmentsToSend.map((att) =>
    att.kind === 'image'
      ? {
          kind: 'image' as const,
          name: att.name,
          mimeType: att.mimeType,
          data: att.base64Data || '',
        }
      : {
          kind: 'text' as const,
          name: att.name,
          mimeType: att.mimeType,
          textContent: att.textContent || '',
        }
  );
}

export function buildHistorySnapshot(
  baseMessages: readonly ChatMessage[],
  aiMaxHistoryTurns: number
): Array<{ role: 'user' | 'assistant'; text: string }> {
  const historyCap = Math.min(8, Math.max(0, aiMaxHistoryTurns ?? 8));
  if (historyCap <= 0) return [];
  return baseMessages
    .filter((m) => m.id !== 'welcome' && !m.isError)
    .slice(-historyCap)
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      text: summarizeChatMessageForHistory(m.transcribedText || m.text, 900),
    }));
}

export interface BaseRequestPayloadOptions {
  rawPrompt: string;
  historySnapshot: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: string;
  selectedModel: string;
  isFastDirectRequest: boolean;
  pageContext: ChatPageContext;
  useWebScrape: boolean;
  useArtifactMode: boolean;
  useCuoptSkills: NvidiaCuoptSkillId[];
  useDocumentFormat: AgenticDocumentFormat | null;
  isAcademicMode: boolean;
  academicConfig: AcademicPaperConfig;
  apiAttachments: ReturnType<typeof buildApiAttachments>;
  audioInput?: ChatAudioInput;
}

export function buildBaseRequestPayload(opts: BaseRequestPayloadOptions) {
  return {
    prompt: opts.rawPrompt,
    history: opts.historySnapshot,
    language: opts.language,
    ...(opts.selectedModel !== 'auto' ? { model: opts.selectedModel } : {}),
    ...(opts.isFastDirectRequest ? { fastDirect: true } : {}),
    pageContext: opts.pageContext,
    webScrape: opts.useWebScrape,
    artifactMode: opts.useArtifactMode,
    ...(opts.useCuoptSkills.length > 0 ? { cuoptSkills: opts.useCuoptSkills } : {}),
    ...(opts.useDocumentFormat ? { documentFormat: opts.useDocumentFormat } : {}),
    ...(opts.isAcademicMode ? { academicConfig: opts.academicConfig } : {}),
    guestFingerprint: getOrComputeDeviceFingerprint(),
    ...(opts.apiAttachments.length > 0 ? { attachments: opts.apiAttachments } : {}),
    ...(opts.audioInput ? { audioInput: opts.audioInput } : {}),
  };
}

export function buildVoiceUserMessage(
  voicePayload: ChatVoicePayload,
  isRtl: boolean
): { userMsg: ChatMessage; audioInput: ChatAudioInput } {
  const userMsgId = `user-${Date.now()}`;
  const safeDuration = Math.max(
    1,
    Math.min(MAX_VOICE_DURATION_SEC, voicePayload.durationSec)
  );
  const displayPrompt = isRtl
    ? `پیام صوتی (${formatVoiceDuration(safeDuration, false)})`
    : `Voice message (${formatVoiceDuration(safeDuration, false)})`;

  const userMsg: ChatMessage = {
    id: userMsgId,
    role: 'user',
    text: displayPrompt,
    isVoiceMessage: true,
    audioUrl: voicePayload.audioUrl,
    voiceDurationSec: safeDuration,
  };

  const audioInput: ChatAudioInput = {
    base64Data: voicePayload.base64Data,
    mimeType: normalizeAudioMimeTypeForApi(voicePayload.mimeType),
    durationSec: safeDuration,
  };

  return { userMsg, audioInput };
}

export function buildPromptDisplayFallback(
  rawText: string,
  attachmentsToSend: readonly PendingChatAttachment[],
  isRtl: boolean
): string {
  if (rawText) return rawText;
  if (attachmentsToSend.some((a) => a.kind === 'image')) {
    return isRtl
      ? 'لطفاً تصویر پیوست‌شده را تحلیل و توضیح بده.'
      : 'Please analyze and explain the attached image.';
  }
  return isRtl
    ? 'لطفاً فایل متنی پیوست‌شده را تحلیل و بررسی کن.'
    : 'Please analyze and review the attached text file.';
}

export function buildChatAttachmentMetas(
  attachmentsToSend: readonly PendingChatAttachment[]
): ChatAttachmentMeta[] {
  return attachmentsToSend.map((att) => ({
    id: att.id,
    kind: att.kind,
    name: att.name,
    mimeType: att.mimeType,
    size: att.size,
    ...(att.previewUrl ? { previewUrl: att.previewUrl } : {}),
    ...(att.textPreview ? { textPreview: att.textPreview } : {}),
  }));
}

export function buildResumePromptText(
  mode: SpecializedModeId,
  jobId: string,
  isRtl: boolean
): string {
  if (mode === 'symphony-orchestrator') {
    return isRtl
      ? `ادامه سمفونی از نقطه ذخیره (${jobId})`
      : `Resume Symphony checkpoint (${jobId})`;
  }
  if (mode === 'autonomous-agent') {
    return isRtl
      ? `ادامه ایجنت خودکار از نقطه ذخیره (${jobId})`
      : `Resume Autonomous Agent (${jobId})`;
  }
  return isRtl
    ? `ادامه نگارش مقاله از نقطه ذخیره (${jobId})`
    : `Resume Academic Paper (${jobId})`;
}
