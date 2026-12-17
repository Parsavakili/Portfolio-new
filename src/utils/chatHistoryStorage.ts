import type { OrchestrationLiveState } from '../services/promptEngine';

export interface ChatAttachmentMeta {
  id: string;
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  size: number;
  previewUrl?: string;
  textPreview?: string;
}

export interface ChatWebSource {
  url: string;
  title: string;
  domain: string;
  siteName?: string;
  description?: string;
  favicon?: string;
  publishedAt?: string;
}

export interface ChatWebImage {
  url: string;
  alt: string;
  sourceUrl: string;
  sourceTitle: string;
}

export interface ChatWebVideo {
  kind: 'youtube' | 'vimeo' | 'aparat' | 'direct';
  embedUrl?: string;
  srcUrl?: string;
  watchUrl: string;
  thumbnailUrl?: string;
  title: string;
  sourceUrl: string;
  provider: string;
}

export interface ChatWebLink {
  title: string;
  url: string;
  domain: string;
}

export interface ChatWebMedia {
  sources: ChatWebSource[];
  images: ChatWebImage[];
  videos: ChatWebVideo[];
  links: ChatWebLink[];
}

export interface ChatMessageSession {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  isError?: boolean;
  isEdited?: boolean;
  refinedPrompt?: string;
  attachments?: ChatAttachmentMeta[];
  webScrapeUsed?: boolean;
  webMedia?: ChatWebMedia;
  isVoiceMessage?: boolean;
  transcribedText?: string;
  voiceDurationSec?: number;
  orchestrationData?: OrchestrationLiveState;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessageSession[];
}

const CHAT_STORAGE_PREFIX = 'chat_history_';
const MAX_STORED_SESSIONS = 40;

export function getChatStorageKey(userId: string): string {
  const safeId = userId.trim().toLowerCase().replace(/[^a-z0-9_@.-]/g, '_');
  return `${CHAT_STORAGE_PREFIX}${safeId}`;
}

function isSafeHttpUrl(url: unknown, httpsOnly = false): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return httpsOnly
      ? parsed.protocol === 'https:'
      : parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeWebMediaForStorage(raw: ChatWebMedia | undefined): ChatWebMedia | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const sources = Array.isArray(raw.sources)
    ? raw.sources
        .filter((s) => s && isSafeHttpUrl(s.url))
        .slice(0, 6)
        .map((s) => ({
          url: s.url,
          title: String(s.title || s.domain || 'Source').slice(0, 140),
          domain: String(s.domain || '').slice(0, 80),
          ...(s.siteName ? { siteName: String(s.siteName).slice(0, 80) } : {}),
          ...(s.description ? { description: String(s.description).slice(0, 180) } : {}),
          ...(isSafeHttpUrl(s.favicon, true) ? { favicon: s.favicon } : {}),
        }))
    : [];
  const images = Array.isArray(raw.images)
    ? raw.images
        .filter((img) => img && isSafeHttpUrl(img.url, true))
        .slice(0, 4)
        .map((img) => ({
          url: img.url,
          alt: String(img.alt || '').slice(0, 120),
          sourceUrl: isSafeHttpUrl(img.sourceUrl) ? img.sourceUrl : img.url,
          sourceTitle: String(img.sourceTitle || '').slice(0, 120),
        }))
    : [];
  const videos = Array.isArray(raw.videos)
    ? raw.videos
        .filter((v) => v && isSafeHttpUrl(v.watchUrl))
        .slice(0, 3)
        .map((v) => ({
          kind: v.kind,
          ...(isSafeHttpUrl(v.embedUrl, true) ? { embedUrl: v.embedUrl } : {}),
          ...(isSafeHttpUrl(v.srcUrl, true) ? { srcUrl: v.srcUrl } : {}),
          watchUrl: v.watchUrl,
          ...(isSafeHttpUrl(v.thumbnailUrl, true) ? { thumbnailUrl: v.thumbnailUrl } : {}),
          title: String(v.title || 'Video').slice(0, 140),
          sourceUrl: isSafeHttpUrl(v.sourceUrl) ? v.sourceUrl : v.watchUrl,
          provider: String(v.provider || 'Video').slice(0, 40),
        }))
    : [];
  const links = Array.isArray(raw.links)
    ? raw.links
        .filter((l) => l && isSafeHttpUrl(l.url))
        .slice(0, 4)
        .map((l) => ({
          title: String(l.title || l.domain || 'Link').slice(0, 120),
          url: l.url,
          domain: String(l.domain || '').slice(0, 80),
        }))
    : [];

  if (sources.length === 0 && images.length === 0 && videos.length === 0 && links.length === 0) {
    return undefined;
  }
  return { sources, images, videos, links };
}

function sanitizeOrchestrationDataForStorage(
  raw: OrchestrationLiveState | undefined
): OrchestrationLiveState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    mode: raw.mode,
    ...(raw.jobId ? { jobId: String(raw.jobId).slice(0, 120) } : {}),
    ...(typeof raw.startedAt === 'number' ? { startedAt: raw.startedAt } : {}),
    ...(raw.canResume ? { canResume: true } : {}),
    ...(raw.stoppedByUser ? { stoppedByUser: true } : {}),
    ...(raw.resumedFromCheckpoint ? { resumedFromCheckpoint: true } : {}),
    ...(raw.phaseLabelEn ? { phaseLabelEn: String(raw.phaseLabelEn).slice(0, 120) } : {}),
    ...(raw.phaseLabelFa ? { phaseLabelFa: String(raw.phaseLabelFa).slice(0, 120) } : {}),
    ...(raw.fallbackNotice ? { fallbackNotice: String(raw.fallbackNotice).slice(0, 220) } : {}),
    ...(Array.isArray(raw.symphonyTimeline)
      ? { symphonyTimeline: raw.symphonyTimeline.slice(0, 6) }
      : {}),
    ...(Array.isArray(raw.symphonyDebateLog)
      ? {
          symphonyDebateLog: raw.symphonyDebateLog.slice(0, 6).map((d) => ({
            ...d,
            content: String(d.content || '').slice(0, 3200),
          })),
        }
      : {}),
    ...(Array.isArray(raw.agentSteps)
      ? {
          agentSteps: raw.agentSteps.slice(0, 6).map((s) => ({
            ...s,
            title: String(s.title || '').slice(0, 140),
            ...(s.summary ? { summary: String(s.summary).slice(0, 140) } : {}),
          })),
        }
      : {}),
    ...(raw.agentStoppedByUser ? { agentStoppedByUser: true } : {}),
    ...(raw.academicConfig ? { academicConfig: raw.academicConfig } : {}),
    ...(Array.isArray(raw.academicSections)
      ? { academicSections: raw.academicSections.slice(0, 6) }
      : {}),
  };
}

/**
 * Strips heavy internal prompt payloads (refinedPrompt), base64 image blobs
 * (previewUrl), and transient error bubbles before persisting to storage so
 * saved history stays lean and clean.
 */
export function sanitizeMessagesForStorage(
  messages: ChatMessageSession[]
): ChatMessageSession[] {
  return messages
    .filter((m) => m && typeof m.text === 'string' && !m.isError)
    .map((m) => {
      const cleanWebMedia = sanitizeWebMediaForStorage(m.webMedia);
      const cleanOrchestration = sanitizeOrchestrationDataForStorage(m.orchestrationData);
      return {
        id: m.id,
        role: m.role,
        text: m.text,
        ...(m.intent ? { intent: m.intent } : {}),
        ...(m.isEdited ? { isEdited: true } : {}),
        ...(m.webScrapeUsed ? { webScrapeUsed: true } : {}),
        ...(m.isVoiceMessage ? { isVoiceMessage: true } : {}),
        ...(m.transcribedText ? { transcribedText: m.transcribedText } : {}),
        ...(typeof m.voiceDurationSec === 'number' && Number.isFinite(m.voiceDurationSec)
          ? { voiceDurationSec: Math.max(0, Math.round(m.voiceDurationSec)) }
          : {}),
        ...(cleanWebMedia ? { webMedia: cleanWebMedia } : {}),
        ...(cleanOrchestration ? { orchestrationData: cleanOrchestration } : {}),
        ...(Array.isArray(m.attachments) && m.attachments.length > 0
          ? {
              attachments: m.attachments.map((att) => ({
                id: att.id,
                kind: att.kind,
                name: att.name,
                mimeType: att.mimeType,
                size: att.size,
                ...(att.textPreview
                  ? { textPreview: att.textPreview.slice(0, 120) }
                  : {}),
              })),
            }
          : {}),
      };
    });
}

export function sortSessionsByRecent(sessions: ChatSession[]): ChatSession[] {
  return [...sessions].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function loadUserSessions(userId: string): ChatSession[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getChatStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (s): s is ChatSession =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof s.id === 'string' &&
        typeof s.title === 'string' &&
        Array.isArray(s.messages)
    );
    return sortSessionsByRecent(valid);
  } catch {
    return [];
  }
}

export function saveUserSessions(userId: string, sessions: ChatSession[]): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    const cleaned = sortSessionsByRecent(sessions)
      .slice(0, MAX_STORED_SESSIONS)
      .map((s) => ({
        id: s.id,
        title: s.title,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        messages: sanitizeMessagesForStorage(s.messages),
      }));
    window.localStorage.setItem(getChatStorageKey(userId), JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota or restricted iframe errors
  }
}

export function clearUserSessions(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getChatStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function createNewSession(welcomeMessage: string): ChatSession {
  const now = Date.now();
  return {
    id: `session-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'گفتگوی جدید',
    createdAt: now,
    updatedAt: now,
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        text: welcomeMessage,
      },
    ],
  };
}

export function generateSessionTitle(firstUserText: string): string {
  const normalized = firstUserText.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'گفتگوی جدید';
  if (normalized.length <= 40) return normalized;
  return `${normalized.slice(0, 40)}…`;
}

export function formatRelativeTimeFa(timestamp: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestamp)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 60) return 'هم‌اکنون';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin.toLocaleString('fa-IR')} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour.toLocaleString('fa-IR')} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'دیروز';
  if (diffDay < 7) return `${diffDay.toLocaleString('fa-IR')} روز پیش`;
  try {
    return new Date(timestamp).toLocaleDateString('fa-IR', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function formatRelativeTimeEn(timestamp: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestamp)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}
