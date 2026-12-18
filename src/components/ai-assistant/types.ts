import type { AiNetworkDiagnostic } from '../../utils/networkErrors';
import type { ChatAttachmentMeta, ChatWebMedia } from '../../utils/chatHistoryStorage';
import type {
  OrchestrationLiveState,
  PromptEngineDebugMeta,
} from '../../services/promptEngine';
import type { SpecializedModeId } from '../../services/orchestrator';
import type { AiBackendReasonCode } from '../../utils/aiBackendRouting';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  isError?: boolean;
  isEdited?: boolean;
  isStreaming?: boolean;
  isSyncing?: boolean;
  chatJobId?: string;
  refinedPrompt?: string;
  debugMeta?: PromptEngineDebugMeta;
  attachments?: ChatAttachmentMeta[];
  webScrapeUsed?: boolean;
  webMedia?: ChatWebMedia;
  isVoiceMessage?: boolean;
  audioUrl?: string;
  transcribedText?: string;
  voiceDurationSec?: number;
  orchestrationData?: OrchestrationLiveState;
  diagnostic?: AiNetworkDiagnostic;
  routePath?: 'vercel-direct' | 'render-ai' | 'vercel-failover' | 'gemini-failover';
  routeReasonCode?: AiBackendReasonCode;
  routeReasonLabel?: string;
  failoverNotice?: string;
}

export type ChatLoadingStep =
  | 'queued'
  | 'refining'
  | 'orchestrating'
  | 'synthesizing'
  | 'searching'
  | 'scraping'
  | 'syncing'
  | 'answering';

export interface ChatQueueState {
  jobId: string;
  position: number;
  estimatedWaitSec: number;
}

export type TrafficNoticeCode =
  | 'RATE_LIMITED'
  | 'SERVER_BUSY'
  | 'MEMORY_PRESSURE'
  | 'AI_MAINTENANCE'
  | 'CLIENT_BLOCKED';

export interface ChatTrafficNotice {
  code: TrafficNoticeCode;
  messageFa: string;
  messageEn: string;
  retryAfterSec: number;
  retryPrompt?: string;
}

export interface ChatAudioInput {
  base64Data: string;
  mimeType: string;
  durationSec: number;
}

export interface ChatVoicePayload {
  blob: Blob;
  audioUrl: string;
  base64Data: string;
  mimeType: string;
  durationSec: number;
}

export interface OrchestrationJobTarget {
  mode: SpecializedModeId;
  prompt: string;
}

export interface ChatAuthSnapshot {
  isAuthenticated: boolean;
  userId: string;
  authToken: string | null;
}

export interface ChatPageContext {
  view: string;
  sector?: string | number;
  activePostTitle?: string;
  activePostSummary?: string;
  activePostBody?: string;
  activeProjectTitle?: string;
  activeProjectSummary?: string;
}

export const INTENT_LABELS_FA: Record<string, string> = {
  scientific: 'علمی و مهندسی',
  technical: 'فنی و مهندسی',
  coding: 'برنامه‌نویسی و کد',
  comparison: 'مقایسه و تحلیل',
  site_guide: 'راهنمای سایت',
  chitchat: 'گفتگوی دوستانه',
  article: 'تحلیل مقاله و وبلاگ',
  portfolio: 'سایت و پارسا وکیلی',
  shop: 'فروشگاه سخت‌افزار',
  general: 'گفتگوی عمومی',
};

export const INTENT_LABELS_EN: Record<string, string> = {
  scientific: 'Science & Engineering',
  technical: 'Technical & Engineering',
  coding: 'Coding & Dev',
  comparison: 'Comparison & Analysis',
  site_guide: 'Site Guide',
  chitchat: 'Chitchat',
  article: 'Blog & Article',
  portfolio: 'Site & Portfolio',
  shop: 'Hardware Store',
  general: 'General Q&A',
};

export function normalizeHexColor(raw: string | undefined, fallback = '#FF5A36'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : fallback;
}

export function isLightAccent(hex: string): boolean {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance >= 0.55;
}
