import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  MAX_VOICE_DURATION_SEC,
  VOICE_WARNING_THRESHOLD_SEC,
  blobToBase64,
  createSafeMediaRecorder,
  formatVoiceDuration,
  getSupportedAudioMimeType,
  isVoiceRecordingSupported,
  normalizeAudioMimeTypeForApi,
} from '../utils/voiceRecorder';
import { usePortfolioI18n } from '../i18n/translations';
import { useBlogStore } from '../store/useBlogStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { useCustomerStore } from '../store/useCustomerStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import {
  ChatAttachmentMeta,
  ChatSession,
  ChatWebMedia,
  clearUserSessions,
  createNewSession,
  formatRelativeTimeEn,
  formatRelativeTimeFa,
  generateSessionTitle,
  loadUserSessions,
  saveUserSessions,
  sortSessionsByRecent,
} from '../utils/chatHistoryStorage';
import {
  CHAT_FILE_INPUT_ACCEPT,
  MAX_CHAT_ATTACHMENTS,
  PendingChatAttachment,
  formatAttachmentSize,
  processUploadedChatFile,
} from '../utils/chatAttachmentUtils';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  GEMINI_MODELS,
  STAGE1_TIMEOUT_MS,
  STAGE2_CHUNK_IDLE_TIMEOUT_MS,
  STAGE2_FIRST_CHUNK_TIMEOUT_MS,
} from '../services/modelConfig';
import { CodeBlock } from './CodeBlock';
import { ArtifactInlineCard, ArtifactWorkbenchPane } from './ArtifactPreviewPanel';
import { DebugInspectorPanel } from './DebugInspectorPanel';
import { VoiceMessageBubble } from './VoiceMessageBubble';
import type { PromptEngineDebugMeta } from '../services/promptEngine';
import {
  extractJsonBlocks,
  extractMarkdownTables,
  tableToUtf8BomCsv,
  triggerBrowserFileDownload,
} from '../utils/chatDataExport';
import {
  ChatWebMediaCards,
  SafeMarkdownImage,
  WebImageLightbox,
  isSafeWebHref,
  type LightboxImageState,
} from './ChatWebMediaCards';
import {
  detectMessageDirection,
  shouldAutoScrollContainer,
} from '../utils/chatDirection';
import {
  type ChatArtifact,
  type ChatArtifactType,
  parseArtifactsFromMarkdown,
  summarizeChatMessageForHistory,
} from '../utils/chatArtifacts';
import {
  getOrComputeDeviceFingerprint,
  isGuestQuotaUsedInBrowser,
  markGuestQuotaUsedInBrowser,
} from '../utils/deviceFingerprint';

const LazyCustomerAccountBar = lazy(() =>
  import('./CustomerAccountBar').then((m) => ({ default: m.CustomerAccountBar }))
);

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  isError?: boolean;
  isEdited?: boolean;
  isStreaming?: boolean;
  refinedPrompt?: string;
  debugMeta?: PromptEngineDebugMeta;
  attachments?: ChatAttachmentMeta[];
  webScrapeUsed?: boolean;
  webMedia?: ChatWebMedia;
  isVoiceMessage?: boolean;
  audioUrl?: string;
  transcribedText?: string;
  voiceDurationSec?: number;
}

export function normalizePersianMarkdown(text: string): string {
  if (!text) return '';
  let res = text;

  // 1. Ensure space after heading hashes (# through ######)
  res = res.replace(/^(#{1,6})([^\s#])/gm, '$1 $2');

  // 2. Ensure blank lines before and after tables
  const lines = res.split('\n');
  const processedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isTableLine = line.trim().startsWith('|') && line.trim().endsWith('|');
    const prevLine = i > 0 ? lines[i - 1].trim() : '';
    const nextLine = i < lines.length - 1 ? lines[i + 1].trim() : '';

    if (isTableLine) {
      if (i > 0 && prevLine !== '' && !prevLine.startsWith('|')) {
        processedLines.push('');
      }
      processedLines.push(line);
      if (i < lines.length - 1 && nextLine !== '' && !nextLine.startsWith('|')) {
        processedLines.push('');
      }
    } else {
      processedLines.push(line);
    }
  }
  res = processedLines.join('\n');

  // 3. Fix Persian bold/italic punctuation gluing
  res = res.replace(/\*\*([^*]+?)([«»:,،؛()]+)\*\*/g, '**$1**$2');
  res = res.replace(/\*\*([«»:,،؛()]+)([^*]+?)\*\*/g, '$1**$2**');

  return res;
}

function createMarkdownComponents(
  isRTL: boolean,
  onOpenLightbox?: (img: LightboxImageState) => void,
  onPreviewCodeSnippet?: (type: ChatArtifactType, code: string) => void
) {
  return {
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1 dir="auto" className="text-start text-base font-bold text-[#61AFEF] mt-4 mb-2.5 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1.5 [overflow-wrap:anywhere]">{children}</h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 dir="auto" className="text-start text-sm font-bold text-[#61AFEF] mt-3.5 mb-2 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1 [overflow-wrap:anywhere]">{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 dir="auto" className="text-start text-xs font-semibold text-[#E5C07B] mt-3 mb-1.5 font-sans [overflow-wrap:anywhere]">{children}</h3>
    ),
    h4: ({ children }: { children?: React.ReactNode }) => (
      <h4 dir="auto" className="text-start text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans [overflow-wrap:anywhere]">{children}</h4>
    ),
    h5: ({ children }: { children?: React.ReactNode }) => (
      <h5 dir="auto" className="text-start text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans [overflow-wrap:anywhere]">{children}</h5>
    ),
    h6: ({ children }: { children?: React.ReactNode }) => (
      <h6 dir="auto" className="text-start text-[11px] font-semibold text-[#C678DD] mt-2 mb-0.5 font-sans [overflow-wrap:anywhere]">{children}</h6>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <p dir="auto" className="text-start mb-2 last:mb-0 leading-relaxed text-sm text-[#D4D4D4] font-sans [overflow-wrap:anywhere]">{children}</p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul dir="auto" className={`list-disc ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#56B6C2]`}>{children}</ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol dir="auto" className={`list-decimal ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#C678DD] marker:font-semibold`}>{children}</ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => (
      <li dir="auto" className="text-start leading-relaxed font-sans text-[#D4D4D4] [overflow-wrap:anywhere]">{children}</li>
    ),
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-bold text-[#E09F5A] font-sans">{children}</strong>
    ),
    em: ({ children }: { children?: React.ReactNode }) => (
      <em className="italic text-[#C678DD] font-sans">{children}</em>
    ),
    table: ({ children }: { children?: React.ReactNode }) => (
      <div
        data-allow-scroll="true"
        className="my-3 w-full max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-lg border border-[#3E4451] bg-[#1E222A]"
      >
        <table className={`w-full border-collapse ${isRTL ? 'text-right' : 'text-left'} text-xs font-sans`}>{children}</table>
      </div>
    ),
    thead: ({ children }: { children?: React.ReactNode }) => (
      <thead className="bg-[#282C34] text-[#61AFEF] font-semibold">{children}</thead>
    ),
    tbody: ({ children }: { children?: React.ReactNode }) => (
      <tbody>{children}</tbody>
    ),
    tr: ({ children }: { children?: React.ReactNode }) => (
      <tr className="even:bg-[#232731]/50">{children}</tr>
    ),
    th: ({ children }: { children?: React.ReactNode }) => (
      <th className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top ${isRTL ? 'text-right' : 'text-left'} font-semibold text-[#61AFEF]`}>{children}</th>
    ),
    td: ({ children }: { children?: React.ReactNode }) => (
      <td className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top text-[#D4D4D4] first:text-[#E5C07B] first:font-medium ${isRTL ? 'text-right' : 'text-left'}`}>{children}</td>
    ),
    pre: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    code: ({ className, children, ...props }: { className?: string; children?: React.ReactNode }) => {
      const codeContent = String(children || '');
      const isFenced = Boolean(className && className.startsWith('language-')) || codeContent.includes('\n');
      if (isFenced) {
        const match = /language-(\w+)/.exec(className || '');
        const lang = match ? match[1] : 'code';
        return (
          <CodeBlock
            code={codeContent.replace(/\n$/, '')}
            language={lang}
            onPreviewArtifact={onPreviewCodeSnippet}
          />
        );
      }
      return (
        <code
          dir="ltr"
          style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
          className="inline-block max-w-full break-all bg-[#282C34] text-[#98C379] border border-[#3E4451]/80 px-1.5 py-0.5 rounded font-mono text-[0.85em] mx-0.5 align-baseline"
          {...props}
        >
          {children}
        </code>
      );
    },
    blockquote: ({ children }: { children?: React.ReactNode }) => (
      <blockquote dir="auto" className={`text-start my-3 ${isRTL ? 'border-r-4 pr-3 rounded-r' : 'border-l-4 pl-3 rounded-l'} border-[#6A9955] bg-[#1E242B]/70 py-1.5 text-[#89B482] italic font-sans text-sm [overflow-wrap:anywhere]`}>
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-4 border-[#3E4451]" />,
    img: ({ src, alt }: { src?: string; alt?: string }) => (
      <SafeMarkdownImage src={src} alt={alt} onOpenLightbox={onOpenLightbox} />
    ),
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      if (!isSafeWebHref(href)) {
        return <span className="text-slate-300 [overflow-wrap:anywhere]">{children}</span>;
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#4FC1FF] underline underline-offset-2 hover:text-[#79D0FF] font-medium font-sans break-all [overflow-wrap:anywhere]"
        >
          {children}
        </a>
      );
    },
  };
}

const INTENT_LABELS_FA: Record<string, string> = {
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

const INTENT_LABELS_EN: Record<string, string> = {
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

function normalizeHexColor(raw: string | undefined, fallback = '#06B6D4'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightAccent(hex: string): boolean {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance >= 0.55;
}

export const AiAssistantWidget: React.FC = () => {
  const { language, isRtl, siteSettings, data } = usePortfolioI18n();
  const viewMode = useSpaceStore((s) => s.viewMode);
  const activeSector = useSpaceStore((s) => s.activeSector);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const inspectionTarget = useSpaceStore((s) => s.inspectionTarget);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);
  const aiChatInitialPrompt = useSpaceStore((s) => s.aiChatInitialPrompt);
  const consumeAiChatInitialPrompt = useSpaceStore(
    (s) => s.consumeAiChatInitialPrompt
  );

  const blogPosts = useBlogStore((s) => s.posts);
  const selectedPostSlug = useBlogStore((s) => s.selectedPostSlug);

  const assistantName = isRtl
    ? siteSettings.aiAssistantNameFa
    : siteSettings.aiAssistantNameEn;
  const welcomeMessage = isRtl
    ? siteSettings.aiWelcomeMessageFa
    : siteSettings.aiWelcomeMessageEn;

  const starterPrompts = useMemo(() => {
    const raw = isRtl
      ? siteSettings.aiQuickPromptsFa
      : siteSettings.aiQuickPromptsEn;
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 5);
  }, [isRtl, siteSettings.aiQuickPromptsEn, siteSettings.aiQuickPromptsFa]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: welcomeMessage,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectRefinedPrompt, setInspectRefinedPrompt] = useState(false);
  const [webScrapeEnabled, setWebScrapeEnabled] = useState(false);
  const [artifactModeEnabled, setArtifactModeEnabled] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ChatArtifact | null>(null);
  const [artifactTab, setArtifactTab] = useState<'preview' | 'code'>('preview');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const autoOpenedArtifactIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolsMenuOpen]);
  const [loadingStep, setLoadingStep] = useState<
    'refining' | 'searching' | 'scraping' | 'answering'
  >('answering');
  const [scrapingDomains, setScrapingDomains] = useState<string[]>([]);
  const [quotaCooldownSec, setQuotaCooldownSec] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageState | null>(null);

  const handleOpenArtifact = useCallback(
    (artifact: ChatArtifact, initialTab: 'preview' | 'code' = 'preview') => {
      autoOpenedArtifactIdsRef.current.add(artifact.id);
      setActiveArtifact(artifact);
      setArtifactTab(initialTab);
    },
    []
  );

  const handlePreviewCodeSnippet = useCallback(
    (type: ChatArtifactType, code: string) => {
      const title =
        type === 'mermaid'
          ? isRtl
            ? 'پیش‌نمایش دیاگرام'
            : 'Diagram Preview'
          : type === 'svg'
            ? isRtl
              ? 'پیش‌نمایش طرح SVG'
              : 'SVG Schematic Preview'
            : isRtl
              ? 'پیش‌نمایش زنده WebView'
              : 'Live WebView Preview';
      setActiveArtifact({
        id: `snippet-${Date.now()}`,
        type,
        title,
        code,
        isComplete: true,
      });
      setArtifactTab('preview');
    },
    [isRtl]
  );

  const maybeAutoOpenArtifactsFromMessage = useCallback(
    (msgId: string, msgText: string) => {
      const parsed = parseArtifactsFromMarkdown(msgText, {
        isStreaming: false,
        messageId: msgId,
      });
      const firstComplete = parsed.artifacts.find((a) => a.isComplete && a.code.trim().length > 0);
      if (!firstComplete) return;
      if (autoOpenedArtifactIdsRef.current.has(firstComplete.id)) return;
      autoOpenedArtifactIdsRef.current.add(firstComplete.id);
      setActiveArtifact(firstComplete);
      setArtifactTab('preview');
    },
    []
  );

  const customer = useCustomerStore((s) => s.customer);
  const customerToken = useCustomerStore((s) => s.token);
  const setCustomerPanelOpen = useCustomerStore((s) => s.setPanelOpen);
  const setCustomerAuthTab = useCustomerStore((s) => s.setAuthTab);
  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);
  const adminToken = useSiteSettingsStore((s) => s.sessionToken);
  const adminUsername = useSiteSettingsStore((s) => s.adminUsername);
  const adminIdentity = useSiteSettingsStore((s) => s.adminIdentity);

  const isAuthenticated = Boolean(customer) || isAdmin;
  const authToken = customerToken || (isAdmin ? adminToken : null);
  const userId = customer
    ? customer.id || customer.email || ''
    : isAdmin
      ? `admin:${adminUsername || adminIdentity || 'owner'}`
      : '';

  const [isMaximized, setIsMaximized] = useState(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('guest-session');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingChatAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [expandedPromptIds, setExpandedPromptIds] = useState<Record<string, boolean>>({});
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [guestRemaining, setGuestRemaining] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    return isGuestQuotaUsedInBrowser() ? 0 : 1;
  });
  const guestLimitReached = !isAuthenticated && guestRemaining <= 0;

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTimeSec, setRecordingTimeSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(12).fill(0.18));
  const [hasLiveAnalyser, setHasLiveAnalyser] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingTimeRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const createdAudioUrlsRef = useRef<Set<string>>(new Set());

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
    setHasLiveAnalyser(false);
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
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        setHasLiveAnalyser(false);
        return;
      }
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioContextRef.current = ctx;
      setHasLiveAnalyser(true);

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
      setHasLiveAnalyser(false);
    }
  }, []);

  const sendVoiceMessage = async (voicePayload: {
    blob: Blob;
    audioUrl: string;
    base64Data: string;
    mimeType: string;
    durationSec: number;
  }) => {
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    cancelEditingMessage();

    const userMsgId = `user-${Date.now()}`;
    const safeDuration = Math.max(1, Math.min(MAX_VOICE_DURATION_SEC, voicePayload.durationSec));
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

    await executeChatRequest({
      rawPrompt: '',
      baseMessages: messagesRef.current,
      userMsg,
      attachmentsToSend: [],
      audioInput: {
        base64Data: voicePayload.base64Data,
        mimeType: normalizeAudioMimeTypeForApi(voicePayload.mimeType),
        durationSec: safeDuration,
      },
    });
  };

  const startRecording = async () => {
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

          await sendVoiceMessage({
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
  };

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

  useEffect(() => {
    if (quotaCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setQuotaCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quotaCooldownSec]);

  const toggleRefinedPromptTab = (messageId: string) => {
    setExpandedPromptIds((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  };

  const endRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const isProgrammaticScrollRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentPayloadsRef = useRef<Map<string, PendingChatAttachment[]>>(new Map());
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const authStateRef = useRef({ isAuthenticated, userId, authToken });
  authStateRef.current = { isAuthenticated, userId, authToken };

  // Sync guest 1-question quota with server truth and persistent browser storage
  useEffect(() => {
    if (isAuthenticated) {
      setGuestRemaining(1);
      return;
    }
    if (isGuestQuotaUsedInBrowser()) {
      setGuestRemaining(0);
    }
    if (!aiChatOpen) return;
    let cancelled = false;
    const headers: Record<string, string> = {
      'X-Guest-Fingerprint': getOrComputeDeviceFingerprint(),
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    fetch('/api/ai/guest-quota', { headers, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            unlimited?: boolean;
            guestRemaining?: number | null;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (data.unlimited) {
            setGuestRemaining(1);
          } else if (typeof data.guestRemaining === 'number') {
            const nextRemaining = Math.max(0, data.guestRemaining);
            setGuestRemaining(nextRemaining);
            if (nextRemaining <= 0) {
              markGuestQuotaUsedInBrowser();
            }
          }
        }
      )
      .catch(() => {
        // Keep current in-memory state if quota check fails transiently
      });
    return () => {
      cancelled = true;
    };
  }, [aiChatOpen, isAuthenticated, authToken]);

  const startEditingMessage = (msg: ChatMessage) => {
    if (loading || msg.role !== 'user') return;
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    setEditingMessageId(msg.id);
    setEditingDraft(msg.text);
  };

  const cancelEditingMessage = useCallback(() => {
    setEditingMessageId(null);
    setEditingDraft('');
  }, []);

  const isCompactHistoryViewport = () =>
    !isMaximized || (typeof window !== 'undefined' && window.innerWidth < 768);

  // Explicitly persist a session's messages for authenticated users only
  const persistSessionMessages = useCallback(
    (
      targetSessionId: string,
      nextMessages: ChatMessage[],
      touchTimestamp: boolean,
      expectedUserId?: string
    ) => {
      const currentAuth = authStateRef.current;
      if (!currentAuth.isAuthenticated || !currentAuth.userId) return;
      if (expectedUserId && currentAuth.userId !== expectedUserId) return;

      const activeUserId = currentAuth.userId;
      const now = Date.now();
      const firstUserMsg = nextMessages.find((m) => m.role === 'user');
      const derivedTitle = firstUserMsg
        ? generateSessionTitle(firstUserMsg.text)
        : 'گفتگوی جدید';

      setSessions((prev) => {
        const exists = prev.some((s) => s.id === targetSessionId);
        const updated = exists
          ? prev.map((s) =>
              s.id === targetSessionId
                ? {
                    ...s,
                    title: firstUserMsg ? derivedTitle : s.title,
                    updatedAt: touchTimestamp ? now : s.updatedAt,
                    messages: nextMessages,
                  }
                : s
            )
          : [
              {
                id: targetSessionId,
                title: derivedTitle,
                createdAt: now,
                updatedAt: now,
                messages: nextMessages,
              },
              ...prev,
            ];
        const sorted = sortSessionsByRecent(updated);
        saveUserSessions(activeUserId, sorted);
        return sorted;
      });
    },
    []
  );

  // Load or initialize sessions strictly based on auth state
  useEffect(() => {
    setEditingMessageId(null);
    setEditingDraft('');
    setActiveArtifact(null);
    attachmentPayloadsRef.current.clear();
    if (isAuthenticated && userId) {
      setAuthModalOpen(false);
      const saved = loadUserSessions(userId);
      if (saved.length > 0) {
        const normalized = saved.map((s) =>
          s.messages.length > 0
            ? s
            : {
                ...s,
                messages: [{ id: 'welcome', role: 'assistant' as const, text: welcomeMessage }],
              }
        );
        setSessions(normalized);
        setActiveSessionId(normalized[0].id);
        setMessages(normalized[0].messages);
      } else {
        const fresh = createNewSession(welcomeMessage);
        setSessions([fresh]);
        setActiveSessionId(fresh.id);
        setMessages(fresh.messages);
      }
    } else {
      cancelRecording();
      setInput('');
      setPendingAttachments([]);
      setUploadError(null);
      setExpandedPromptIds({});
      setSessions([]);
      setActiveSessionId('guest-session');
      setConfirmClearAll(false);
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: welcomeMessage,
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, userId]);

  // Strict guest ephemeral reset whenever the chat widget is closed
  useEffect(() => {
    if (!aiChatOpen) {
      cancelRecording();
      setIsMaximized(false);
      setHistoryDrawerOpen(false);
      setAuthModalOpen(false);
      setConfirmClearAll(false);
      setIsDraggingFile(false);
      setUploadError(null);
      setEditingMessageId(null);
      setEditingDraft('');
      setActiveArtifact(null);
      setToolsMenuOpen(false);
      if (!isAuthenticated) {
        setInput('');
        setPendingAttachments([]);
        attachmentPayloadsRef.current.clear();
        setSessions([]);
        setActiveSessionId('guest-session');
        setMessages([
          {
            id: 'welcome',
            role: 'assistant',
            text: welcomeMessage,
          },
        ]);
      }
    }
  }, [aiChatOpen, isAuthenticated, welcomeMessage, cancelRecording]);

  // Lock body scroll only while chat is open AND maximized
  useEffect(() => {
    if (aiChatOpen && isMaximized) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [aiChatOpen, isMaximized]);

  const handleCloseChat = useCallback(() => {
    cancelRecording();
    setAiChatOpen(false);
    setIsMaximized(false);
    setHistoryDrawerOpen(false);
    setAuthModalOpen(false);
    setConfirmClearAll(false);
    setIsDraggingFile(false);
    setUploadError(null);
    setEditingMessageId(null);
    setEditingDraft('');
    setActiveArtifact(null);
    setToolsMenuOpen(false);
    if (!isAuthenticated) {
      setInput('');
      setPendingAttachments([]);
      attachmentPayloadsRef.current.clear();
      setSessions([]);
      setActiveSessionId('guest-session');
      if (isGuestQuotaUsedInBrowser()) {
        setGuestRemaining(0);
      }
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: welcomeMessage,
        },
      ]);
    }
  }, [cancelRecording, isAuthenticated, setAiChatOpen, welcomeMessage]);

  const openGuestAuthModal = () => {
    setCustomerAuthTab('login');
    setCustomerPanelOpen(true);
    setAuthModalOpen(true);
  };

  const handleAddFiles = async (fileList: FileList | File[]) => {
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
      setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_CHAT_ATTACHMENTS));
    }
    if (firstError) {
      setUploadError(firstError);
    }
  };

  const handleRemovePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
    setUploadError(null);
  };

  const handleNewChat = () => {
    setConfirmClearAll(false);
    setPendingAttachments([]);
    setUploadError(null);
    setActiveArtifact(null);
    cancelEditingMessage();
    if (isAuthenticated && userId) {
      const fresh = createNewSession(welcomeMessage);
      setSessions((prev) => {
        const nextSessions = sortSessionsByRecent([fresh, ...prev]);
        saveUserSessions(userId, nextSessions);
        return nextSessions;
      });
      setActiveSessionId(fresh.id);
      setMessages(fresh.messages);
    } else {
      setSessions([]);
      setActiveSessionId('guest-session');
      setInput('');
      attachmentPayloadsRef.current.clear();
      if (isGuestQuotaUsedInBrowser()) {
        setGuestRemaining(0);
      }
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: welcomeMessage,
        },
      ]);
    }
    if (isCompactHistoryViewport()) {
      setHistoryDrawerOpen(false);
    }
  };

  const handleSelectSession = (sessionId: string) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (target) {
      setActiveSessionId(target.id);
      setMessages(target.messages);
      setConfirmClearAll(false);
      setActiveArtifact(null);
      cancelEditingMessage();
    }
    if (isCompactHistoryViewport()) {
      setHistoryDrawerOpen(false);
    }
  };

  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated || !userId) return;
    setConfirmClearAll(false);
    if (activeSessionId === sessionId) {
      cancelEditingMessage();
      setActiveArtifact(null);
    }
    const remaining = sessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      clearUserSessions(userId);
      const fresh = createNewSession(welcomeMessage);
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      setMessages(fresh.messages);
    } else {
      const sorted = sortSessionsByRecent(remaining);
      setSessions(sorted);
      saveUserSessions(userId, sorted);
      if (activeSessionId === sessionId) {
        setActiveSessionId(sorted[0].id);
        setMessages(sorted[0].messages);
      }
    }
  };

  const handleClearAllHistory = () => {
    if (!isAuthenticated || !userId) return;
    clearUserSessions(userId);
    attachmentPayloadsRef.current.clear();
    cancelEditingMessage();
    setActiveArtifact(null);
    const fresh = createNewSession(welcomeMessage);
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setMessages(fresh.messages);
    setConfirmClearAll(false);
    if (isCompactHistoryViewport()) {
      setHistoryDrawerOpen(false);
    }
  };

  // Keep welcome message updated when admin edits welcome text or language flips
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'welcome') {
        return [{ id: 'welcome', role: 'assistant', text: welcomeMessage }];
      }
      return prev;
    });
  }, [welcomeMessage]);

  const editingMessageIdRef = useRef<string | null>(editingMessageId);
  editingMessageIdRef.current = editingMessageId;

  useEffect(() => {
    if (!aiChatOpen) return;
    shouldAutoScrollRef.current = true;
    const scroller = messagesScrollRef.current;
    if (scroller) {
      isProgrammaticScrollRef.current = true;
      scroller.scrollTop = scroller.scrollHeight;
      lastScrollTopRef.current = scroller.scrollTop;
      window.requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
    if (!editingMessageIdRef.current) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [aiChatOpen]);

  useEffect(() => {
    if (!aiChatOpen || !shouldAutoScrollRef.current) return;
    const scroller = messagesScrollRef.current;
    if (!scroller) return;
    const rafId = window.requestAnimationFrame(() => {
      isProgrammaticScrollRef.current = true;
      scroller.scrollTop = scroller.scrollHeight;
      lastScrollTopRef.current = scroller.scrollTop;
      window.requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [aiChatOpen, messages]);

  useEffect(() => {
    if (!editingMessageId) return;
    const timer = window.setTimeout(() => {
      const el = editTextareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [editingMessageId]);

  // Unified Escape key handler: Lightbox -> Edit mode -> Auth modal -> slide-over drawer -> Artifact pane -> exit fullscreen -> close widget
  useEffect(() => {
    if (!aiChatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isRecording) {
        cancelRecording();
        return;
      }
      if (lightboxImage) {
        setLightboxImage(null);
        return;
      }
      if (editingMessageId) {
        cancelEditingMessage();
        return;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return;
      }
      if (
        historyDrawerOpen &&
        (!isMaximized || (typeof window !== 'undefined' && window.innerWidth < 768))
      ) {
        setHistoryDrawerOpen(false);
        return;
      }
      if (activeArtifact) {
        setActiveArtifact(null);
        return;
      }
      if (isMaximized) {
        setIsMaximized(false);
        return;
      }
      handleCloseChat();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aiChatOpen,
    isRecording,
    cancelRecording,
    lightboxImage,
    editingMessageId,
    cancelEditingMessage,
    authModalOpen,
    historyDrawerOpen,
    activeArtifact,
    isMaximized,
    handleCloseChat,
  ]);

  const buildPageContext = () => {
    const activePost =
      viewMode === 'BLOG'
        ? blogPosts.find(
            (p) => p.slug === selectedPostSlug || p.id === selectedPostSlug
          ) ?? blogPosts[0]
        : undefined;

    const inspectedProject =
      inspectionTarget?.kind === 'project'
        ? data.projects.find(
            (p) => p.id === inspectionTarget.id.replace('project:', '')
          )
        : undefined;

    return {
      view: viewMode.toLowerCase(),
      sector: viewMode === '3D' ? activeSector : undefined,
      activePostTitle: activePost
        ? isRtl
          ? activePost.titleFa || activePost.titleEn
          : activePost.titleEn || activePost.titleFa
        : undefined,
      activePostSummary: activePost
        ? isRtl
          ? activePost.excerptFa || activePost.excerptEn
          : activePost.excerptEn || activePost.excerptFa
        : undefined,
      activePostBody: activePost
        ? (isRtl
            ? activePost.contentFa || activePost.contentEn
            : activePost.contentEn || activePost.contentFa
          ).slice(0, 1400)
        : undefined,
      activeProjectTitle: inspectedProject?.title,
      activeProjectSummary: inspectedProject?.tagline,
    };
  };

  const executeChatRequest = async (opts: {
    rawPrompt: string;
    baseMessages: ChatMessage[];
    userMsg: ChatMessage;
    attachmentsToSend: PendingChatAttachment[];
    audioInput?: { base64Data: string; mimeType: string; durationSec: number };
  }) => {
    const { rawPrompt, baseMessages, userMsg, attachmentsToSend, audioInput } = opts;
    const targetSessionId = activeSessionIdRef.current;
    const originAuth = { ...authStateRef.current };
    const useWebScrape = webScrapeEnabled;
    const useArtifactMode = artifactModeEnabled;

    const historyCap = Math.min(8, Math.max(0, siteSettings.aiMaxHistoryTurns ?? 8));
    const historySnapshot =
      historyCap > 0
        ? baseMessages
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-historyCap)
            .map((m) => ({
              role: m.role,
              text: summarizeChatMessageForHistory(m.transcribedText || m.text, 900),
            }))
        : [];

    let activeUserMsg: ChatMessage = userMsg;
    let messagesWithUser = [...baseMessages, activeUserMsg];
    shouldAutoScrollRef.current = true;
    setMessages(messagesWithUser);
    if (originAuth.isAuthenticated && originAuth.userId) {
      persistSessionMessages(targetSessionId, messagesWithUser, true, originAuth.userId);
    }

    setLoading(true);
    setScrapingDomains([]);
    setLoadingStep(audioInput || useWebScrape ? 'refining' : 'answering');

    const apiAttachments = attachmentsToSend.map((att) =>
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

    const streamingMsgId = `ai-${Date.now()}`;
    let streamMessageCreated = false;
    let accumulatedText = '';
    let streamedIntent: string | undefined;
    let streamedRefinedPrompt: string | undefined;
    let streamedDebugMeta: PromptEngineDebugMeta | undefined;
    let streamedWebMedia: ChatWebMedia | undefined;

    const canUpdateLiveView = () =>
      authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
      authStateRef.current.userId === originAuth.userId &&
      activeSessionIdRef.current === targetSessionId;

    const applyTranscribedVoiceText = (rawTranscript: unknown) => {
      if (!audioInput || typeof rawTranscript !== 'string') return;
      const cleanTranscript = rawTranscript.trim();
      if (!cleanTranscript || activeUserMsg.transcribedText === cleanTranscript) return;
      activeUserMsg = {
        ...activeUserMsg,
        text: cleanTranscript,
        transcribedText: cleanTranscript,
      };
      messagesWithUser = [...baseMessages, activeUserMsg];
      if (canUpdateLiveView()) {
        setMessages((prev) =>
          prev.map((m) => (m.id === activeUserMsg.id ? activeUserMsg : m))
        );
      }
      if (
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId &&
        originAuth.isAuthenticated &&
        originAuth.userId
      ) {
        persistSessionMessages(targetSessionId, messagesWithUser, true, originAuth.userId);
      }
    };

    const upsertStreamingAssistantMessage = (patch: Partial<ChatMessage>) => {
      if (!canUpdateLiveView()) return;
      streamMessageCreated = true;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === streamingMsgId);
        if (exists) {
          return prev.map((m) => (m.id === streamingMsgId ? { ...m, ...patch } : m));
        }
        const initialMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: accumulatedText,
          isStreaming: true,
          webScrapeUsed: useWebScrape,
          ...(streamedIntent ? { intent: streamedIntent } : {}),
          ...(streamedRefinedPrompt ? { refinedPrompt: streamedRefinedPrompt } : {}),
          ...(streamedDebugMeta ? { debugMeta: streamedDebugMeta } : {}),
          ...(streamedWebMedia ? { webMedia: streamedWebMedia } : {}),
          ...patch,
        };
        return [...prev, initialMsg];
      });
    };

    // Create the pending assistant bubble immediately so live stage status appears inline
    upsertStreamingAssistantMessage({ text: '', isStreaming: true });

    const requestAbortController = new AbortController();
    let timedOut = false;
    let hasReceivedFirstDelta = false;
    let watchdogTimerId: number | null = null;
    const clearWatchdog = () => {
      if (watchdogTimerId !== null) {
        window.clearTimeout(watchdogTimerId);
        watchdogTimerId = null;
      }
    };
    const scheduleWatchdog = (ms: number) => {
      clearWatchdog();
      watchdogTimerId = window.setTimeout(() => {
        timedOut = true;
        requestAbortController.abort();
      }, ms);
    };
    scheduleWatchdog(STAGE1_TIMEOUT_MS + STAGE2_FIRST_CHUNK_TIMEOUT_MS);

    try {
      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      };
      if (originAuth.authToken) {
        requestHeaders.Authorization = `Bearer ${originAuth.authToken}`;
      } else {
        requestHeaders['X-Guest-Fingerprint'] = getOrComputeDeviceFingerprint();
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: requestHeaders,
        signal: requestAbortController.signal,
        body: JSON.stringify({
          prompt: rawPrompt,
          history: historySnapshot,
          language,
          pageContext: buildPageContext(),
          webScrape: useWebScrape,
          artifactMode: useArtifactMode,
          stream: true,
          guestFingerprint: getOrComputeDeviceFingerprint(),
          ...(apiAttachments.length > 0 ? { attachments: apiAttachments } : {}),
          ...(audioInput ? { audioInput } : {}),
        }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const stillSameUser =
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId;

      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let receivedDone = false;
        const buildErrorDebugMeta = (errPayload?: {
          code?: string;
          model?: string;
          detail?: string;
          debugMeta?: PromptEngineDebugMeta;
        } | null): PromptEngineDebugMeta | undefined => {
          if (errPayload?.debugMeta) {
            return {
              ...(streamedDebugMeta ?? {}),
              ...errPayload.debugMeta,
              status: 'fallback',
              ...(streamedDebugMeta?.compiledPrompt &&
              (!errPayload.debugMeta.compiledPrompt ||
                errPayload.debugMeta.compiledPrompt === rawPrompt)
                ? { compiledPrompt: streamedDebugMeta.compiledPrompt }
                : {}),
              ...(streamedDebugMeta?.searchQueries?.length
                ? { searchQueries: streamedDebugMeta.searchQueries }
                : {}),
            };
          }
          if (errPayload?.code || errPayload?.detail || errPayload?.model) {
            return {
              status: 'fallback',
              intent: streamedIntent || 'error',
              complexity: streamedDebugMeta?.complexity ?? 'low',
              language: isRtl ? 'fa' : 'en',
              domain: streamedDebugMeta?.domain ?? 'diagnostics',
              assignedPersona: streamedDebugMeta?.assignedPersona ?? 'System Diagnostics',
              needsRefinement: streamedDebugMeta?.needsRefinement ?? false,
              needsWebSearch: streamedDebugMeta?.needsWebSearch ?? useWebScrape,
              scrapeMode:
                streamedDebugMeta?.scrapeMode ?? (useWebScrape ? 'google_search_only' : 'none'),
              searchQueries: streamedDebugMeta?.searchQueries ?? [],
              expectedFormat: streamedDebugMeta?.expectedFormat ?? 'Error diagnostics',
              compiledPrompt: streamedDebugMeta?.compiledPrompt ?? streamedRefinedPrompt ?? rawPrompt,
              stage1Model: streamedDebugMeta?.stage1Model ?? GEMINI_MODELS.PROMPT_REFINER_TEXT,
              stage2Model:
                errPayload.model ||
                streamedDebugMeta?.stage2Model ||
                GEMINI_MODELS.MAIN_ANSWER_ENGINE,
              ...(errPayload.model ? { attemptedModels: [errPayload.model] } : {}),
              ...(errPayload.code ? { errorCode: errPayload.code } : {}),
              ...(errPayload.detail ? { errorDetail: errPayload.detail } : {}),
              latencyMs: streamedDebugMeta?.latencyMs ?? 0,
            };
          }
          return streamedDebugMeta;
        };

        let receivedError: {
          error?: string;
          code?: string;
          retryAfterSec?: number;
          model?: string;
          detail?: string;
          debugMeta?: PromptEngineDebugMeta;
        } | null = null;

        const handleSseEvent = (eventName: string, rawData: string) => {
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(rawData) as Record<string, unknown>;
          } catch {
            return;
          }

          if (eventName === 'stage') {
            const phase = payload.phase;
            if (
              phase === 'refining' ||
              phase === 'searching' ||
              phase === 'scraping' ||
              phase === 'answering'
            ) {
              setLoadingStep(phase);
              if (!hasReceivedFirstDelta) {
                scheduleWatchdog(STAGE2_FIRST_CHUNK_TIMEOUT_MS);
              }
            }
            if (Array.isArray(payload.domains)) {
              setScrapingDomains(
                payload.domains.filter((d): d is string => typeof d === 'string')
              );
            }
          } else if (eventName === 'refined') {
            if (!hasReceivedFirstDelta) {
              scheduleWatchdog(STAGE2_FIRST_CHUNK_TIMEOUT_MS);
            }
            if (typeof payload.intent === 'string') streamedIntent = payload.intent;
            if (typeof payload.refinedPrompt === 'string') {
              streamedRefinedPrompt = payload.refinedPrompt;
            }
            if (payload.debugMeta && typeof payload.debugMeta === 'object') {
              streamedDebugMeta = payload.debugMeta as PromptEngineDebugMeta;
            }
            if (typeof payload.transcribedText === 'string') {
              applyTranscribedVoiceText(payload.transcribedText);
            }
            if (streamMessageCreated) {
              upsertStreamingAssistantMessage({
                intent: streamedIntent,
                refinedPrompt: streamedRefinedPrompt,
                ...(streamedDebugMeta ? { debugMeta: streamedDebugMeta } : {}),
              });
            }
          } else if (eventName === 'media') {
            scheduleWatchdog(
              hasReceivedFirstDelta ? STAGE2_CHUNK_IDLE_TIMEOUT_MS : STAGE2_FIRST_CHUNK_TIMEOUT_MS
            );
            streamedWebMedia = payload as unknown as ChatWebMedia;
            upsertStreamingAssistantMessage({
              webMedia: streamedWebMedia,
            });
          } else if (eventName === 'delta') {
            const deltaText = typeof payload.text === 'string' ? payload.text : '';
            if (deltaText) {
              hasReceivedFirstDelta = true;
              scheduleWatchdog(STAGE2_CHUNK_IDLE_TIMEOUT_MS);
              setLoadingStep('answering');
              accumulatedText += deltaText;
              upsertStreamingAssistantMessage({
                text: accumulatedText,
                isStreaming: true,
              });
            }
          } else if (eventName === 'done') {
            clearWatchdog();
            receivedDone = true;
            if (typeof payload.transcribedText === 'string') {
              applyTranscribedVoiceText(payload.transcribedText);
            }
            const finalReply =
              typeof payload.reply === 'string' && payload.reply.trim()
                ? payload.reply
                : accumulatedText ||
                  (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.');
            const finalWebMedia =
              (payload.webMedia as ChatWebMedia | undefined) ?? streamedWebMedia;
            const finalDebugMeta =
              (payload.debugMeta as PromptEngineDebugMeta | undefined) ?? streamedDebugMeta;
            const finalMsg: ChatMessage = {
              id: streamingMsgId,
              role: 'assistant',
              text: finalReply,
              isStreaming: false,
              intent:
                typeof payload.intent === 'string' ? payload.intent : streamedIntent,
              refinedPrompt:
                typeof payload.refinedPrompt === 'string'
                  ? payload.refinedPrompt
                  : streamedRefinedPrompt,
              ...(finalDebugMeta ? { debugMeta: finalDebugMeta } : {}),
              webScrapeUsed: Boolean(payload.webScrapeUsed ?? useWebScrape),
              ...(finalWebMedia ? { webMedia: finalWebMedia } : {}),
            };
            const messagesWithReply = [...messagesWithUser, finalMsg];
            if (canUpdateLiveView()) {
              setMessages(messagesWithReply);
              maybeAutoOpenArtifactsFromMessage(finalMsg.id, finalMsg.text);
            }
            if (!originAuth.isAuthenticated) {
              const nextRem =
                typeof payload.guestRemaining === 'number' ? payload.guestRemaining : 0;
              setGuestRemaining(Math.max(0, nextRem));
              if (nextRem <= 0) {
                markGuestQuotaUsedInBrowser();
              }
            }
            if (
              authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
              authStateRef.current.userId === originAuth.userId &&
              originAuth.isAuthenticated &&
              originAuth.userId
            ) {
              persistSessionMessages(targetSessionId, messagesWithReply, true, originAuth.userId);
            }
          } else if (eventName === 'error') {
            clearWatchdog();
            receivedError = {
              error: typeof payload.error === 'string' ? payload.error : undefined,
              code: typeof payload.code === 'string' ? payload.code : undefined,
              retryAfterSec:
                typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
              model: typeof payload.model === 'string' ? payload.model : undefined,
              detail: typeof payload.detail === 'string' ? payload.detail : undefined,
              debugMeta:
                payload.debugMeta && typeof payload.debugMeta === 'object'
                  ? (payload.debugMeta as PromptEngineDebugMeta)
                  : undefined,
            };
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            if (!frame.trim()) continue;
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length > 0) {
              handleSseEvent(eventName, dataLines.join('\n'));
            }
          }
        }

        const streamError = receivedError as {
          error?: string;
          code?: string;
          retryAfterSec?: number;
          model?: string;
          detail?: string;
          debugMeta?: PromptEngineDebugMeta;
        } | null;

        if (streamError) {
          if (
            streamError.code === 'GEMINI_QUOTA_EXCEEDED' ||
            streamError.code === 'AI_RATE_LIMITED'
          ) {
            setQuotaCooldownSec(streamError.retryAfterSec || 30);
          } else if (streamError.code === 'GEMINI_TEMP_UNAVAILABLE') {
            setQuotaCooldownSec(streamError.retryAfterSec || 5);
          }
          const errText =
            streamError.error ||
            (isRtl
              ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
              : 'Unable to reach the assistant right now. Please try again.');
          const errorDebugMeta = buildErrorDebugMeta(streamError);
          if (canUpdateLiveView()) {
            setMessages([
              ...messagesWithUser,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: errText,
                isError: true,
                ...(streamedIntent ? { intent: streamedIntent } : {}),
                ...(streamError.detail || streamedRefinedPrompt
                  ? { refinedPrompt: streamError.detail || streamedRefinedPrompt }
                  : {}),
                ...(errorDebugMeta ? { debugMeta: errorDebugMeta } : {}),
                ...(streamedWebMedia ? { webMedia: streamedWebMedia } : {}),
              },
            ]);
          }
        } else if (!receivedDone && accumulatedText.trim()) {
          // Graceful finalization if stream closed right after last delta
          const fallbackMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: accumulatedText.trim(),
            isStreaming: false,
            intent: streamedIntent,
            refinedPrompt: streamedRefinedPrompt,
            webScrapeUsed: useWebScrape,
            ...(streamedWebMedia ? { webMedia: streamedWebMedia } : {}),
          };
          const messagesWithReply = [...messagesWithUser, fallbackMsg];
          if (canUpdateLiveView()) {
            setMessages(messagesWithReply);
            maybeAutoOpenArtifactsFromMessage(fallbackMsg.id, fallbackMsg.text);
          }
          if (!originAuth.isAuthenticated) {
            setGuestRemaining(0);
          }
          if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(targetSessionId, messagesWithReply, true, originAuth.userId);
          }
        } else if (!receivedDone && !accumulatedText.trim()) {
          // SSE connection dropped before producing any text — retry once via standard JSON
          const fallbackHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          };
          if (originAuth.authToken) {
            fallbackHeaders.Authorization = `Bearer ${originAuth.authToken}`;
          }
          const fallbackRes = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: fallbackHeaders,
            signal: requestAbortController.signal,
            body: JSON.stringify({
              prompt: rawPrompt,
              history: historySnapshot,
              language,
              pageContext: buildPageContext(),
              webScrape: useWebScrape,
              artifactMode: useArtifactMode,
              stream: false,
              ...(apiAttachments.length > 0 ? { attachments: apiAttachments } : {}),
              ...(audioInput ? { audioInput } : {}),
            }),
          });
          const fallbackJson = (await fallbackRes.json().catch(() => null)) as {
            reply?: string;
            error?: string;
            code?: string;
            model?: string;
            detail?: string;
            retryAfterSec?: number;
            guestRemaining?: number;
            intent?: string;
            refinedPrompt?: string;
            debugMeta?: PromptEngineDebugMeta;
            transcribedText?: string;
            webScrapeUsed?: boolean;
            webMedia?: ChatWebMedia;
          } | null;
          if (fallbackRes.ok && fallbackJson?.reply) {
            if (typeof fallbackJson.transcribedText === 'string') {
              applyTranscribedVoiceText(fallbackJson.transcribedText);
            }
            const recoveredMsg: ChatMessage = {
              id: streamingMsgId,
              role: 'assistant',
              text: fallbackJson.reply,
              isStreaming: false,
              intent: fallbackJson.intent ?? streamedIntent,
              refinedPrompt: fallbackJson.refinedPrompt ?? streamedRefinedPrompt,
              ...(fallbackJson.debugMeta || streamedDebugMeta
                ? { debugMeta: fallbackJson.debugMeta ?? streamedDebugMeta }
                : {}),
              webScrapeUsed: Boolean(fallbackJson.webScrapeUsed ?? useWebScrape),
              ...(fallbackJson.webMedia || streamedWebMedia
                ? { webMedia: fallbackJson.webMedia ?? streamedWebMedia }
                : {}),
            };
            const messagesWithReply = [...messagesWithUser, recoveredMsg];
            if (canUpdateLiveView()) {
              setMessages(messagesWithReply);
              maybeAutoOpenArtifactsFromMessage(recoveredMsg.id, recoveredMsg.text);
            }
            if (!originAuth.isAuthenticated) {
              const nextRem =
                typeof fallbackJson.guestRemaining === 'number'
                  ? fallbackJson.guestRemaining
                  : 0;
              setGuestRemaining(Math.max(0, nextRem));
              if (nextRem <= 0) {
                markGuestQuotaUsedInBrowser();
              }
            }
            if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
              persistSessionMessages(targetSessionId, messagesWithReply, true, originAuth.userId);
            }
          } else if (fallbackJson?.code === 'GUEST_LIMIT_REACHED') {
            markGuestQuotaUsedInBrowser();
            setGuestRemaining(0);
            if (canUpdateLiveView()) {
              setMessages(baseMessages);
            }
            openGuestAuthModal();
          } else if (canUpdateLiveView()) {
            const fallbackErrorDebugMeta = buildErrorDebugMeta(fallbackJson);
            setMessages([
              ...messagesWithUser,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text:
                  fallbackJson?.error ||
                  (isRtl
                    ? 'ارتباط استریم پاسخ قطع شد. لطفاً دوباره امتحان کنید.'
                    : 'The live response stream was interrupted. Please try again.'),
                isError: true,
                ...(fallbackJson?.detail || streamedRefinedPrompt
                  ? { refinedPrompt: fallbackJson?.detail || streamedRefinedPrompt }
                  : {}),
                ...(fallbackErrorDebugMeta ? { debugMeta: fallbackErrorDebugMeta } : {}),
                ...(streamedWebMedia ? { webMedia: streamedWebMedia } : {}),
              },
            ]);
          }
        }
      } else {
        const dataJson = (await res.json().catch(() => null)) as {
          reply?: string;
          error?: string;
          code?: string;
          model?: string;
          detail?: string;
          retryAfterSec?: number;
          guestRemaining?: number;
          intent?: string;
          refinedPrompt?: string;
          debugMeta?: PromptEngineDebugMeta;
          transcribedText?: string;
          webScrapeUsed?: boolean;
          webMedia?: ChatWebMedia;
        } | null;

        if (!res.ok) {
          if (res.status === 403 && dataJson?.code === 'GUEST_LIMIT_REACHED') {
            markGuestQuotaUsedInBrowser();
            setGuestRemaining(0);
            if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
              setMessages(baseMessages);
            }
            openGuestAuthModal();
            return;
          }
          if (
            res.status === 429 ||
            dataJson?.code === 'GEMINI_QUOTA_EXCEEDED' ||
            dataJson?.code === 'AI_RATE_LIMITED'
          ) {
            setQuotaCooldownSec(dataJson?.retryAfterSec || 15);
          }
          const errText =
            dataJson?.error ||
            (res.status === 429
              ? isRtl
                ? 'سهمیه موقت API پر شده است؛ لطفاً چند ثانیه دیگر دوباره امتحان کنید.'
                : 'Temporary API quota reached; please try again in a few seconds.'
              : isRtl
                ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
                : 'Unable to reach the assistant right now. Please try again.');
          const jsonErrorDebugMeta: PromptEngineDebugMeta | undefined =
            dataJson?.debugMeta ??
            (dataJson?.code || dataJson?.detail || dataJson?.model
              ? {
                  status: 'fallback',
                  intent: 'error',
                  complexity: 'low',
                  language: isRtl ? 'fa' : 'en',
                  domain: 'diagnostics',
                  assignedPersona: 'System Diagnostics',
                  needsRefinement: false,
                  needsWebSearch: useWebScrape,
                  scrapeMode: useWebScrape ? 'google_search_only' : 'none',
                  searchQueries: [],
                  expectedFormat: 'Error diagnostics',
                  compiledPrompt: rawPrompt,
                  stage1Model: GEMINI_MODELS.PROMPT_REFINER_TEXT,
                  stage2Model: dataJson.model || GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                  ...(dataJson.model ? { attemptedModels: [dataJson.model] } : {}),
                  ...(dataJson.code ? { errorCode: dataJson.code } : {}),
                  ...(dataJson.detail ? { errorDetail: dataJson.detail } : {}),
                  latencyMs: 0,
                }
              : undefined);
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages((prev) => [
              ...prev,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: errText,
                isError: true,
                ...(dataJson?.detail ? { refinedPrompt: dataJson.detail } : {}),
                ...(jsonErrorDebugMeta ? { debugMeta: jsonErrorDebugMeta } : {}),
              },
            ]);
          }
        } else {
          if (typeof dataJson?.transcribedText === 'string') {
            applyTranscribedVoiceText(dataJson.transcribedText);
          }
          const assistantMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text:
              dataJson?.reply ||
              (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.'),
            intent: dataJson?.intent,
            refinedPrompt: dataJson?.refinedPrompt,
            ...(dataJson?.debugMeta ? { debugMeta: dataJson.debugMeta } : {}),
            webScrapeUsed: Boolean(dataJson?.webScrapeUsed),
            ...(dataJson?.webMedia ? { webMedia: dataJson.webMedia } : {}),
          };
          const messagesWithReply = [...messagesWithUser, assistantMsg];
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages(messagesWithReply);
            maybeAutoOpenArtifactsFromMessage(assistantMsg.id, assistantMsg.text);
          }
          if (!originAuth.isAuthenticated) {
            const nextRem =
              typeof dataJson?.guestRemaining === 'number' ? dataJson.guestRemaining : 0;
            setGuestRemaining(Math.max(0, nextRem));
            if (nextRem <= 0) {
              markGuestQuotaUsedInBrowser();
            }
          }
          if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(targetSessionId, messagesWithReply, true, originAuth.userId);
          }
        }
      }
    } catch {
      const stillSameUser =
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId;
      if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
        setMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== streamingMsgId);
          return [
            ...filtered,
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              text: timedOut
                ? hasReceivedFirstDelta
                  ? isRtl
                    ? 'دریافت ادامه پاسخ بیش از ۲۰ ثانیه متوقف شد. لطفاً دوباره تلاش کنید.'
                    : 'Response stream stalled for over 20 seconds. Please try again.'
                  : isRtl
                    ? 'زمان انتظار برای دریافت اولین پاسخ از مدل به پایان رسید. لطفاً دوباره تلاش کنید.'
                    : 'Timed out waiting for the initial response. Please try again.'
                : isRtl
                  ? 'خطا در برقراری ارتباط با سرور. اتصال اینترنت را بررسی کنید.'
                  : 'Network error communicating with the server.',
              isError: true,
            },
          ];
        });
      }
    } finally {
      clearWatchdog();
      setLoading(false);
      setLoadingStep('answering');
      setScrapingDomains([]);
    }
  };

  const handleRetryErrorMessage = async (errorIndex: number) => {
    if (loading || quotaCooldownSec > 0) return;
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    let userIdx = -1;
    for (let i = errorIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;
    const targetUserMsg = messages[userIdx];
    const baseMessages = messages.slice(0, userIdx);
    const storedAttachments = attachmentPayloadsRef.current.get(targetUserMsg.id) ?? [];
    await executeChatRequest({
      rawPrompt: targetUserMsg.text,
      baseMessages,
      userMsg: targetUserMsg,
      attachmentsToSend: storedAttachments,
    });
  };

  const sendMessage = async (textToSend?: string) => {
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    const rawText = (textToSend ?? input).trim();
    const attachmentsToSend = textToSend ? [] : pendingAttachments;
    if ((!rawText && attachmentsToSend.length === 0) || loading) return;

    setToolsMenuOpen(false);
    cancelEditingMessage();

    const displayPrompt =
      rawText ||
      (attachmentsToSend.some((a) => a.kind === 'image')
        ? isRtl
          ? 'لطفاً تصویر پیوست‌شده را تحلیل و توضیح بده.'
          : 'Please analyze and explain the attached image.'
        : isRtl
          ? 'لطفاً فایل متنی پیوست‌شده را تحلیل و بررسی کن.'
          : 'Please analyze and review the attached text file.');

    const messageAttachments: ChatAttachmentMeta[] = attachmentsToSend.map((att) => ({
      id: att.id,
      kind: att.kind,
      name: att.name,
      mimeType: att.mimeType,
      size: att.size,
      ...(att.previewUrl ? { previewUrl: att.previewUrl } : {}),
      ...(att.textPreview ? { textPreview: att.textPreview } : {}),
    }));

    const userMsgId = `user-${Date.now()}`;
    if (attachmentsToSend.length > 0) {
      attachmentPayloadsRef.current.set(userMsgId, attachmentsToSend);
    }

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: displayPrompt,
      ...(messageAttachments.length > 0 ? { attachments: messageAttachments } : {}),
    };

    if (!textToSend) {
      setInput('');
      setPendingAttachments([]);
      setUploadError(null);
    }

    await executeChatRequest({
      rawPrompt: rawText,
      baseMessages: messagesRef.current,
      userMsg,
      attachmentsToSend,
    });
  };

  const handleSaveEditedMessage = async (messageId: string) => {
    if (loading) return;
    if (guestLimitReached) {
      cancelEditingMessage();
      openGuestAuthModal();
      return;
    }
    const currentMessages = messagesRef.current;
    const targetIndex = currentMessages.findIndex(
      (m) => m.id === messageId && m.role === 'user'
    );
    if (targetIndex === -1) {
      cancelEditingMessage();
      return;
    }

    const targetMsg = currentMessages[targetIndex];
    const trimmedDraft = editingDraft.trim();
    const storedPayloads = attachmentPayloadsRef.current.get(messageId) ?? [];

    if (!trimmedDraft && storedPayloads.length === 0) return;

    const existingMeta = targetMsg.attachments ?? [];
    const displayPrompt =
      trimmedDraft ||
      (existingMeta.some((a) => a.kind === 'image')
        ? isRtl
          ? 'لطفاً تصویر پیوست‌شده را تحلیل و توضیح بده.'
          : 'Please analyze and explain the attached image.'
        : isRtl
          ? 'لطفاً فایل متنی پیوست‌شده را تحلیل و بررسی کن.'
          : 'Please analyze and review the attached text file.');

    const removedMessages = currentMessages.slice(targetIndex + 1);
    for (const removed of removedMessages) {
      attachmentPayloadsRef.current.delete(removed.id);
    }
    if (removedMessages.length > 0) {
      const removedIds = new Set(removedMessages.map((m) => m.id));
      setExpandedPromptIds((prev) => {
        const next: Record<string, boolean> = {};
        for (const [key, value] of Object.entries(prev)) {
          if (!removedIds.has(key)) next[key] = value;
        }
        return next;
      });
    }

    cancelEditingMessage();

    const editedUserMsg: ChatMessage = {
      ...targetMsg,
      text: displayPrompt,
      isEdited: true,
    };

    await executeChatRequest({
      rawPrompt: trimmedDraft,
      baseMessages: currentMessages.slice(0, targetIndex),
      userMsg: editedUserMsg,
      attachmentsToSend: storedPayloads,
    });
  };

  // Auto-send prefilled prompt when triggered externally (e.g., from Admin Test or Blog article card)
  useEffect(() => {
    if (aiChatOpen && aiChatInitialPrompt) {
      const queued = aiChatInitialPrompt;
      consumeAiChatInitialPrompt();
      void sendMessage(queued);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiChatOpen, aiChatInitialPrompt]);

  if (!siteSettings.aiEnabled) {
    return null;
  }

  const handleClearChat = () => {
    cancelEditingMessage();
    attachmentPayloadsRef.current.clear();
    const resetMessages: ChatMessage[] = [
      {
        id: 'welcome',
        role: 'assistant',
        text: welcomeMessage,
      },
    ];
    setMessages(resetMessages);
    if (isAuthenticated && userId) {
      const targetId = activeSessionIdRef.current;
      setSessions((prev) => {
        const updated = prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                title: 'گفتگوی جدید',
                updatedAt: Date.now(),
                messages: resetMessages,
              }
            : s
        );
        const sorted = sortSessionsByRecent(updated);
        saveUserSessions(userId, sorted);
        return sorted;
      });
    } else if (isGuestQuotaUsedInBrowser()) {
      setGuestRemaining(0);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const accentHex = normalizeHexColor(siteSettings.aiAccentColor);
  const accentTextOnSolid = isLightAccent(accentHex) ? '#020617' : '#ffffff';
  const maxPromptLength = Math.min(
    3000,
    Math.max(200, siteSettings.aiMaxPromptLength || 1500)
  );
  const composerPlaceholder = isRtl
    ? siteSettings.aiPlaceholderFa?.trim() ||
      'سوالت رو درباره علم، مقالات یا پارسا بنویس...'
    : siteSettings.aiPlaceholderEn?.trim() ||
      'Ask about science, blog articles, or Parsa...';

  // Respect admin position choice ('left' | 'right' | 'auto') while keeping clear of 3D D-pad
  const posChoice = siteSettings.aiWidgetPosition || 'auto';
  const launcherPosClass =
    posChoice === 'left'
      ? viewMode === '3D' && freeOrbit
        ? 'bottom-44 left-3 sm:bottom-48 sm:left-5'
        : viewMode === '3D'
          ? 'bottom-14 left-3 sm:bottom-5 sm:left-5'
          : 'bottom-4 left-3 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-14 right-3 sm:bottom-5 sm:right-5'
          : 'bottom-4 right-3 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? freeOrbit
            ? 'bottom-44 left-3 sm:bottom-48 sm:left-5'
            : 'bottom-14 left-3 sm:bottom-5 sm:left-5'
          : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  const dialogPosClass =
    posChoice === 'left'
      ? viewMode === '3D'
        ? 'bottom-24 left-3 sm:bottom-24 sm:left-5'
        : 'bottom-4 left-3 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-24 right-3 sm:bottom-24 sm:right-5'
          : 'bottom-4 right-3 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? 'bottom-24 left-3 sm:bottom-24 sm:left-5'
          : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  // Liquid Glass mode & surface styling
  const isLiquidGlass = siteSettings.enableLiquidGlassMode;
  const surfaceClass = isLiquidGlass
    ? 'backdrop-blur-2xl bg-[#030914]/82 border border-white/28 shadow-[0_30px_90px_rgba(2,6,23,0.95),inset_0_1px_0_rgba(255,255,255,0.35)]'
    : 'border bg-[#050c1a] shadow-[0_24px_60px_rgba(2,6,23,0.92)]';

  const intentLabels = isRtl ? INTENT_LABELS_FA : INTENT_LABELS_EN;

  return (
    <>
      {!aiChatOpen && siteSettings.aiShowFloatingLauncher && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          style={{
            borderColor: hexToRgba(accentHex, 0.55),
            boxShadow: `0 8px 28px ${hexToRgba(accentHex, 0.28)}`,
          }}
          className={`fixed z-30 inline-flex h-11 items-center gap-2 rounded-full border bg-[#050d1c] px-4 text-xs font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 ${launcherPosClass}`}
        >
          <Sparkles className="h-4 w-4 shrink-0" style={{ color: accentHex }} />
          <span className="max-w-[160px] truncate">{assistantName}</span>
        </button>
      )}

      {aiChatOpen && (
        <div
          role="dialog"
          aria-modal={isMaximized ? 'true' : 'false'}
          aria-label={assistantName}
          data-testid="ai-assistant-dialog"
          dir={isRtl ? 'rtl' : 'ltr'}
          style={isMaximized ? undefined : { borderColor: hexToRgba(accentHex, 0.45) }}
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              setIsDraggingFile(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            if (e.dataTransfer?.files?.length) {
              void handleAddFiles(e.dataTransfer.files);
            }
          }}
          className={`fixed flex flex-col overflow-hidden text-slate-100 transition-opacity duration-150 ${
            isMaximized
              ? 'inset-0 z-50 h-[100dvh] w-screen rounded-none bg-[#12161F]'
              : activeArtifact
                ? `z-40 ${viewMode === '3D' ? 'h-[min(640px,calc(100dvh-7rem))]' : 'h-[min(680px,calc(100dvh-4.5rem))]'} w-[min(960px,calc(100vw-2rem))] rounded-2xl ${surfaceClass} ${dialogPosClass}`
                : `z-40 ${viewMode === '3D' ? 'h-[min(520px,calc(100dvh-9.5rem))]' : 'h-[min(560px,calc(100dvh-6rem))]'} w-[min(410px,calc(100vw-1.5rem))] rounded-2xl ${surfaceClass} ${dialogPosClass}`
          }`}
        >
          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-cyan-400 bg-[#050d1c]/90 text-cyan-200">
              <Upload className="h-8 w-8 text-cyan-400" />
              <p className="text-sm font-semibold">
                {isRtl
                  ? 'عکس یا فایل متنی را اینجا رها کنید'
                  : 'Drop an image or text file here'}
              </p>
              <p className="text-[11px] text-slate-400">
                PNG, JPG, WEBP, GIF, TXT, MD, JSON, CODE
              </p>
            </div>
          )}
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-slate-900/75 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  borderColor: hexToRgba(accentHex, 0.4),
                  backgroundColor: hexToRgba(accentHex, 0.16),
                  color: accentHex,
                }}
              >
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">
                  {assistantName}
                </p>
                <p
                  className="truncate text-[10px] opacity-85"
                  style={{ color: accentHex }}
                >
                  {isRtl
                    ? siteSettings.aiAllowScientificQuestions
                      ? 'علمی · مقالات وبلاگ · راهنمای سایت'
                      : 'مقالات وبلاگ · راهنمای سایت و پروژه‌ها'
                    : siteSettings.aiAllowScientificQuestions
                      ? 'Science · Blog Articles · Portfolio'
                      : 'Blog Articles · Site & Projects'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setHistoryDrawerOpen(!historyDrawerOpen)}
                aria-label={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
                title={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  historyDrawerOpen
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsMaximized(!isMaximized)}
                aria-label={
                  isMaximized
                    ? isRtl
                      ? 'بازگشت به حالت عادی'
                      : 'Exit fullscreen'
                    : isRtl
                      ? 'بزرگ‌نمایی صفحه چت'
                      : 'Maximize chat'
                }
                title={
                  isMaximized
                    ? isRtl
                      ? 'بازگشت به حالت عادی'
                      : 'Exit fullscreen'
                    : isRtl
                      ? 'بزرگ‌نمایی صفحه چت'
                      : 'Maximize chat'
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  aria-label={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  title={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseChat}
                data-testid="ai-assistant-close"
                aria-label={isRtl ? 'بستن چت‌بات' : 'Close assistant'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Main Body with History Sidebar / Drawer & Chat Stream */}
          <div dir="rtl" className="relative flex flex-1 overflow-hidden">
            {/* Backdrop overlay for smooth slide-over drawer in normal mode or mobile */}
            <div
              aria-hidden={!historyDrawerOpen}
              onClick={() => setHistoryDrawerOpen(false)}
              className={`absolute inset-0 z-[55] bg-black/55 backdrop-blur-xs transition-opacity duration-300 ${
                isMaximized ? 'md:hidden' : ''
              } ${
                historyDrawerOpen
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0'
              }`}
            />

            {/* History Sidebar (collapsible docked right on desktop maximized) / Smooth Slide-over Drawer (z-[60] > z-50) */}
            <aside
              dir={isRtl ? 'rtl' : 'ltr'}
              data-testid="ai-history-drawer"
              aria-label={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
              aria-hidden={!historyDrawerOpen}
              className={`flex shrink-0 flex-col bg-[#161B22] ${
                isRtl ? 'text-right' : 'text-left'
              } transition-all duration-300 ease-out ${
                isMaximized
                  ? historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-[#3E4451] opacity-100 shadow-2xl md:relative md:inset-auto md:z-20 md:w-72 md:translate-x-0 md:shadow-none'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-transparent opacity-0 md:relative md:inset-auto md:w-0 md:translate-x-0 md:overflow-hidden md:border-l-0'
                  : historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-[#3E4451] opacity-100 shadow-2xl'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-[#3E4451] opacity-0'
              }`}
            >
              <div className="flex w-72 shrink-0 items-center justify-between border-b border-[#3E4451] bg-[#1F242C] px-4 py-3">
                <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Clock className="h-4 w-4 text-cyan-400" />
                  {isRtl ? 'تاریخچه گفتگوها' : 'Chat History'}
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label={isRtl ? 'بستن تاریخچه' : 'Close history'}
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="w-72 shrink-0 border-b border-[#3E4451] p-3">
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500"
                >
                  <Plus className="h-4 w-4" />
                  {isRtl ? 'گفتگوی جدید' : 'New Chat'}
                </button>
              </div>

              <div
                data-allow-scroll="true"
                className="w-72 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3 text-xs"
              >
                {isAuthenticated ? (
                  sessions.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      {isRtl ? 'هیچ گفتگویی ذخیره نشده است.' : 'No saved conversations yet.'}
                    </p>
                  ) : (
                    sessions.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => handleSelectSession(s.id)}
                        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 transition-colors ${
                          s.id === activeSessionId
                            ? 'border border-cyan-500/40 bg-cyan-500/20 font-medium text-white'
                            : 'border border-transparent text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-slate-100">
                            {s.title === 'گفتگوی جدید' && !isRtl ? 'New Chat' : s.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {isRtl
                              ? formatRelativeTimeFa(s.updatedAt)
                              : formatRelativeTimeEn(s.updatedAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          aria-label={isRtl ? 'حذف گفتگو' : 'Delete conversation'}
                          title={isRtl ? 'حذف گفتگو' : 'Delete conversation'}
                          className="rounded p-1 text-slate-400 opacity-75 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )
                ) : (
                  <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-center">
                    <Lock className="mx-auto h-8 w-8 text-amber-400 opacity-85" />
                    <p className="text-xs leading-relaxed text-slate-300">
                      {isRtl
                        ? 'تاریخچه و حافظه چندگانه گفتگو مخصوص کاربران عضو است.'
                        : 'Saved chat history and unlimited sessions are available for signed-in users.'}
                    </p>
                    <button
                      type="button"
                      onClick={openGuestAuthModal}
                      className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                    >
                      {isRtl ? 'ورود / ثبت‌نام' : 'Sign In / Register'}
                    </button>
                  </div>
                )}
              </div>

              {isAuthenticated && sessions.length > 0 && (
                <div className="w-72 border-t border-[#3E4451] bg-[#1F242C] p-3">
                  {confirmClearAll ? (
                    <div className="space-y-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-center">
                      <p className="text-[11px] font-medium text-rose-200">
                        {isRtl
                          ? 'همه گفتگوهای ذخیره‌شده پاک شوند؟'
                          : 'Delete all saved conversations?'}
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleClearAllHistory}
                          className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500"
                        >
                          {isRtl ? 'تأیید و پاک‌سازی' : 'Confirm Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] text-slate-200 transition-colors hover:bg-white/20"
                        >
                          {isRtl ? 'انصراف' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="w-full rounded-lg py-1.5 text-center text-[11px] font-medium text-rose-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      {isRtl ? 'پاک‌سازی همه تاریخچه' : 'Clear all history'}
                    </button>
                  )}
                </div>
              )}
            </aside>

            {/* Chat Column */}
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:min-w-[320px]"
            >
              <div
                className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
                  isMaximized
                    ? activeArtifact
                      ? 'mx-auto w-full max-w-2xl'
                      : 'mx-auto w-full max-w-4xl'
                    : 'w-full'
                }`}
              >
                {!isAuthenticated && (
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    data-testid="ai-guest-banner"
                    className={`mx-3 mt-2 mb-1 flex shrink-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                      guestLimitReached
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-100'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <span className="leading-relaxed">
                      {guestLimitReached
                        ? isRtl
                          ? 'سقف ۱ سوال رایگان حالت مهمان تکمیل شد. برای استفاده نامحدود از هوش مصنوعی و ذخیره تاریخچه چت وارد حساب کاربری شوید.'
                          : 'Free guest limit reached (1 question). Sign in for unlimited AI chat and saved chat history.'
                        : isRtl
                          ? 'حالت مهمان (یک‌بارمصرف · ۱ سوال رایگان باقی‌مانده): گفتگو ذخیره نمی‌شود. برای پرسش نامحدود و حافظه چت وارد شوید.'
                          : 'Guest mode (ephemeral · 1 free question left): Chats are not saved. Sign in for unlimited questions and chat history.'}
                    </span>
                    <button
                      type="button"
                      onClick={openGuestAuthModal}
                      className={`shrink-0 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        guestLimitReached
                          ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                          : 'bg-amber-500/25 text-amber-300 hover:bg-amber-500/35'
                      }`}
                    >
                      {isRtl ? 'ورود / ثبت‌نام' : 'Sign In / Register'}
                    </button>
                  </div>
                )}

              {/* Messages */}
              <div
                ref={messagesScrollRef}
                data-allow-scroll="true"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const currentTop = el.scrollTop;
                  const nearBottom = shouldAutoScrollContainer(el);
                  if (nearBottom) {
                    shouldAutoScrollRef.current = true;
                  } else if (
                    !isProgrammaticScrollRef.current &&
                    currentTop < lastScrollTopRef.current - 4
                  ) {
                    shouldAutoScrollRef.current = false;
                  }
                  lastScrollTopRef.current = currentTop;
                }}
                className="min-h-[120px] min-w-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden overscroll-contain p-4 text-xs"
              >
                {messages.map((m, idx) => {
                  const uiFallbackDir: 'rtl' | 'ltr' = isRtl ? 'rtl' : 'ltr';
                  const isMsgRTL =
                    detectMessageDirection(m.text, uiFallbackDir) === 'rtl';
                  const markdownComponents = createMarkdownComponents(
                    isMsgRTL,
                    setLightboxImage,
                    handlePreviewCodeSnippet
                  );
                  const isEditingThis = m.role === 'user' && editingMessageId === m.id;
                  const storedPayloadsForMsg = attachmentPayloadsRef.current.get(m.id) ?? [];
                  const canSaveEdit =
                    !loading &&
                    (editingDraft.trim().length > 0 || storedPayloadsForMsg.length > 0);
                  const hasFollowingMessages = idx < messages.length - 1;

                  return (
                    <div
                      key={m.id}
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className={`group/msg flex w-full min-w-0 flex-col ${
                        m.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      {isEditingThis ? (
                        <div
                          dir={isRtl ? 'rtl' : 'ltr'}
                          className="w-full max-w-[94%] rounded-2xl border border-cyan-500/45 bg-[#161B22] p-3 text-slate-100 shadow-lg"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
                              <Pencil className="h-3.5 w-3.5" />
                              {isRtl ? 'اصلاح پیام' : 'Edit message'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {isRtl ? 'Enter ارسال · Shift+Enter خط جدید' : 'Enter to send · Shift+Enter newline'}
                            </span>
                          </div>

                          {m.attachments && m.attachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                              {m.attachments.map((att) => (
                                <div
                                  key={att.id}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E4451] bg-[#0D1117] px-2 py-1 text-[10px] text-slate-300"
                                >
                                  {att.kind === 'image' ? (
                                    <ImageIcon className="h-3 w-3 shrink-0 text-cyan-400" />
                                  ) : (
                                    <FileText className="h-3 w-3 shrink-0 text-cyan-400" />
                                  )}
                                  <span className="max-w-[140px] truncate">{att.name}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <textarea
                            ref={editTextareaRef}
                            data-testid="ai-edit-message-textarea"
                            dir="auto"
                            value={editingDraft}
                            onChange={(e) => setEditingDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                if (canSaveEdit) {
                                  void handleSaveEditedMessage(m.id);
                                }
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                e.stopPropagation();
                                cancelEditingMessage();
                              }
                            }}
                            rows={Math.min(6, Math.max(2, editingDraft.split('\n').length))}
                            maxLength={maxPromptLength}
                            aria-label={isRtl ? 'متن اصلاح‌شده پیام' : 'Edited message text'}
                            className={`w-full resize-none rounded-xl border border-[#3E4451] bg-[#0D1117] px-3 py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none sm:text-xs font-sans ${
                              editingDraft.length === 0 && isRtl ? 'text-right' : 'text-start'
                            }`}
                          />

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-400">
                              {hasFollowingMessages
                                ? isRtl
                                  ? 'پاسخ‌های بعدی با پیام اصلاح‌شده بازتولید می‌شوند.'
                                  : 'Following replies will regenerate from this edit.'
                                : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={cancelEditingMessage}
                                className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                              >
                                {isRtl ? 'انصراف' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                data-testid="ai-edit-message-save"
                                disabled={!canSaveEdit}
                                onClick={() => void handleSaveEditedMessage(m.id)}
                                style={{
                                  backgroundColor: accentHex,
                                  color: accentTextOnSolid,
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Send className="h-3 w-3" />
                                <span>{isRtl ? 'ذخیره و ارسال' : 'Save & Send'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            dir={isMsgRTL ? 'rtl' : 'ltr'}
                            style={
                              m.role === 'user'
                                ? { backgroundColor: accentHex, color: accentTextOnSolid }
                                : undefined
                            }
                            className={`group min-w-0 max-w-[88%] overflow-hidden [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 font-sans ${
                              isMsgRTL ? 'text-right' : 'text-left'
                            } ${
                              m.role === 'user'
                                ? 'font-medium'
                                : m.isError
                                  ? 'border border-rose-500/40 bg-rose-500/12 text-rose-100'
                                  : 'border border-white/12 bg-white/[0.06] text-slate-100'
                            }`}
                          >
                            {m.role === 'assistant' &&
                              inspectRefinedPrompt &&
                              (m.debugMeta || m.refinedPrompt) && (
                                <DebugInspectorPanel
                                  debugMeta={m.debugMeta}
                                  refinedPrompt={m.refinedPrompt}
                                  intent={m.intent}
                                  isExpanded={Boolean(expandedPromptIds[m.id])}
                                  onToggle={() => toggleRefinedPromptTab(m.id)}
                                  isRtl={isRtl}
                                />
                              )}

                            {m.role === 'user' ? (
                              <div className="space-y-2">
                                {m.attachments && m.attachments.length > 0 && (
                                  <div className="flex flex-wrap gap-2">
                                    {m.attachments.map((att) =>
                                      att.kind === 'image' && att.previewUrl ? (
                                        <div
                                          key={att.id}
                                          className="overflow-hidden rounded-xl border border-black/20 bg-black/20"
                                        >
                                          <img
                                            src={att.previewUrl}
                                            alt={att.name}
                                            className="max-h-40 max-w-[220px] object-cover"
                                          />
                                          <div className="flex items-center justify-between gap-2 px-2 py-1 text-[10px] opacity-90">
                                            <span className="max-w-[140px] truncate">{att.name}</span>
                                            <span>{formatAttachmentSize(att.size, isRtl)}</span>
                                          </div>
                                        </div>
                                      ) : (
                                        <div
                                          key={att.id}
                                          className="inline-flex items-center gap-1.5 rounded-lg border border-black/20 bg-black/15 px-2.5 py-1.5 text-[11px]"
                                        >
                                          {att.kind === 'image' ? (
                                            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                                          ) : (
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                          )}
                                          <span className="max-w-[150px] truncate font-medium">
                                            {att.name}
                                          </span>
                                          <span className="text-[10px] opacity-80">
                                            ({formatAttachmentSize(att.size, isRtl)})
                                          </span>
                                        </div>
                                      )
                                    )}
                                  </div>
                                )}
                                {m.isVoiceMessage ? (
                                  <VoiceMessageBubble
                                    audioUrl={m.audioUrl}
                                    durationSec={m.voiceDurationSec}
                                    transcribedText={m.transcribedText}
                                    fallbackText={m.text}
                                    isTranscribing={
                                      loading && !m.transcribedText && idx === messages.length - 1
                                    }
                                    isRtl={isRtl}
                                  />
                                ) : (
                                  <p dir="auto" className="text-start whitespace-pre-wrap leading-relaxed font-sans [overflow-wrap:anywhere]">
                                    {m.text}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div dir={isMsgRTL ? 'rtl' : 'ltr'} className={`min-w-0 max-w-full ${isMsgRTL ? 'text-right' : 'text-left'} leading-relaxed text-sm text-slate-200 font-sans [overflow-wrap:anywhere]`}>
                                {m.text ? (() => {
                                  const parsed = parseArtifactsFromMarkdown(m.text, {
                                    isStreaming: Boolean(m.isStreaming),
                                    messageId: m.id,
                                  });
                                  const lastSegment = parsed.segments[parsed.segments.length - 1];
                                  return (
                                    <>
                                      {parsed.segments.map((seg, segIdx) =>
                                        seg.kind === 'markdown' ? (
                                          <ReactMarkdown
                                            key={`${m.id}-md-${segIdx}`}
                                            remarkPlugins={[remarkGfm, remarkMath]}
                                            rehypePlugins={[rehypeKatex]}
                                            components={markdownComponents}
                                          >
                                            {normalizePersianMarkdown(seg.content)}
                                          </ReactMarkdown>
                                        ) : (
                                          <ArtifactInlineCard
                                            key={seg.artifact.id}
                                            artifact={seg.artifact}
                                            isActive={activeArtifact?.id === seg.artifact.id}
                                            isRtl={isRtl}
                                            onOpen={handleOpenArtifact}
                                          />
                                        )
                                      )}
                                      {m.isStreaming && lastSegment?.kind === 'markdown' && (
                                        <span
                                          aria-hidden="true"
                                          className="ms-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-cyan-400 align-middle"
                                        />
                                      )}
                                    </>
                                  );
                                })() : m.isStreaming ? (
                                  <span
                                    data-testid="ai-live-stage-indicator"
                                    className="inline-flex items-center gap-2 text-xs font-medium"
                                    style={{
                                      color:
                                        loadingStep === 'searching' || loadingStep === 'scraping'
                                          ? '#34D399'
                                          : accentHex,
                                    }}
                                  >
                                    {loadingStep === 'searching' || loadingStep === 'scraping' ? (
                                      <Globe className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                                    ) : (
                                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                    )}
                                    <span>
                                      {loadingStep === 'refining'
                                        ? messages[messages.length - 2]?.isVoiceMessage
                                          ? isRtl
                                            ? 'در حال تبدیل پیام صوتی و تحلیل سوال...'
                                            : 'Transcribing voice & analyzing prompt...'
                                          : isRtl
                                            ? 'در حال تحلیل سوال...'
                                            : 'Analyzing prompt...'
                                        : loadingStep === 'searching'
                                          ? isRtl
                                            ? 'در حال جستجوی زنده وب...'
                                            : 'Searching live web...'
                                          : loadingStep === 'scraping'
                                            ? isRtl
                                              ? scrapingDomains.length > 0
                                                ? `در حال استخراج محتوا از ${scrapingDomains.join('، ')}...`
                                                : 'در حال استخراج محتوای وب...'
                                              : scrapingDomains.length > 0
                                                ? `Extracting content from ${scrapingDomains.join(', ')}...`
                                                : 'Extracting live page content...'
                                            : isRtl
                                              ? 'در حال تولید پاسخ...'
                                              : 'Generating response...'}
                                    </span>
                                  </span>
                                ) : null}
                                {m.webMedia && (
                                  <ChatWebMediaCards
                                    media={m.webMedia}
                                    isRtl={isRtl}
                                    onOpenLightbox={setLightboxImage}
                                  />
                                )}
                              </div>
                            )}

                            {m.role === 'assistant' && m.isError && (
                              <div className="mt-2 flex items-center justify-end gap-2 border-t border-rose-500/20 pt-1.5 text-[10px]">
                                <button
                                  type="button"
                                  disabled={loading || quotaCooldownSec > 0}
                                  onClick={() => void handleRetryErrorMessage(idx)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 font-medium text-rose-100 transition-colors hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>
                                    {quotaCooldownSec > 0
                                      ? isRtl
                                        ? `صبر کنید (${quotaCooldownSec}s)`
                                        : `Wait (${quotaCooldownSec}s)`
                                      : isRtl
                                        ? 'تلاش مجدد'
                                        : 'Retry'}
                                  </span>
                                </button>
                              </div>
                            )}

                            {m.role === 'assistant' && m.id !== 'welcome' && !m.isError && !m.isStreaming && (() => {
                              const tables = extractMarkdownTables(m.text);
                              const jsonBlocks = extractJsonBlocks(m.text);
                              return (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-400">
                                  <span className="inline-flex flex-wrap items-center gap-1.5">
                                    {m.webScrapeUsed && (
                                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                        <Globe className="h-2.5 w-2.5" />
                                        <span>{isRtl ? 'وب زنده' : 'Live Web'}</span>
                                      </span>
                                    )}
                                    {siteSettings.aiShowIntentBadge && m.intent
                                      ? intentLabels[m.intent] ?? m.intent
                                      : ''}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {tables.length > 0 && (
                                      <button
                                        type="button"
                                        data-testid="ai-export-csv-btn"
                                        onClick={() => {
                                          const csv = tableToUtf8BomCsv(tables[0]);
                                          triggerBrowserFileDownload(
                                            csv,
                                            `ai-table-${new Date().toISOString().slice(0, 10)}.csv`,
                                            'text/csv;charset=utf-8;'
                                          );
                                        }}
                                        aria-label={isRtl ? 'دانلود جدول CSV (UTF-8)' : 'Download table as CSV (UTF-8)'}
                                        className="inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 text-[#98C379] transition-colors hover:border-emerald-400/60 hover:bg-[#282C34]"
                                      >
                                        <Download className="h-3 w-3" />
                                        <span>CSV</span>
                                      </button>
                                    )}
                                    {jsonBlocks.length > 0 && (
                                      <button
                                        type="button"
                                        data-testid="ai-export-json-btn"
                                        onClick={() => {
                                          triggerBrowserFileDownload(
                                            jsonBlocks[0],
                                            `ai-data-${new Date().toISOString().slice(0, 10)}.json`,
                                            'application/json;charset=utf-8'
                                          );
                                        }}
                                        aria-label={isRtl ? 'دانلود داده JSON' : 'Download JSON data'}
                                        className="inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 text-[#9CDCFE] transition-colors hover:border-cyan-400/60 hover:bg-[#282C34]"
                                      >
                                        <Download className="h-3 w-3" />
                                        <span>JSON</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(m.id, m.text)}
                                      aria-label={isRtl ? 'کپی پاسخ' : 'Copy answer'}
                                      className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                                    >
                                      {copiedId === m.id ? (
                                        <>
                                          <Check className="h-3 w-3 text-emerald-400" />
                                          <span>{isRtl ? 'کپی شد' : 'Copied'}</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3" />
                                          <span>{isRtl ? 'کپی' : 'Copy'}</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>

                          {m.role === 'user' && (
                            <div
                              dir={isRtl ? 'rtl' : 'ltr'}
                              className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-400"
                            >
                              {m.isEdited && (
                                <span className="text-slate-500">
                                  {isRtl ? 'اصلاح‌شده' : 'Edited'}
                                </span>
                              )}
                              <button
                                type="button"
                                data-testid="ai-edit-message-btn"
                                disabled={loading || guestLimitReached}
                                onClick={() => startEditingMessage(m)}
                                aria-label={isRtl ? 'اصلاح پیام' : 'Edit message'}
                                title={
                                  guestLimitReached
                                    ? isRtl
                                      ? 'برای ارسال مجدد و گفتگوی نامحدود وارد حساب کاربری شوید'
                                      : 'Sign in for unlimited follow-ups & editing'
                                    : isRtl
                                      ? 'اصلاح پیام و ارسال مجدد'
                                      : 'Edit message & resend'
                                }
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 opacity-80 transition-all hover:bg-white/10 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 sm:opacity-65 sm:group-hover/msg:opacity-100"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>{isRtl ? 'اصلاح' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(m.id, m.text)}
                                aria-label={isRtl ? 'کپی پیام' : 'Copy message'}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 opacity-80 transition-all hover:bg-white/10 hover:text-white sm:opacity-65 sm:group-hover/msg:opacity-100"
                              >
                                {copiedId === m.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-400" />
                                    <span>{isRtl ? 'کپی شد' : 'Copied'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>{isRtl ? 'کپی' : 'Copy'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}

                {loading && !messages.some((m) => m.isStreaming) && (
                  <div className="flex justify-start">
                    <div
                      className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5"
                      style={{ color: loadingStep === 'searching' || loadingStep === 'scraping' ? '#34D399' : accentHex }}
                    >
                      {loadingStep === 'searching' || loadingStep === 'scraping' ? (
                        <Globe className="h-3.5 w-3.5 animate-pulse" />
                      ) : (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>
                        {loadingStep === 'refining'
                          ? messages[messages.length - 1]?.isVoiceMessage
                            ? isRtl
                              ? 'در حال تبدیل پیام صوتی به متن و تحلیل سوال...'
                              : 'Transcribing voice & analyzing prompt...'
                            : isRtl
                              ? 'در حال تحلیل و بهینه‌سازی سوال...'
                              : 'Analyzing and refining prompt...'
                          : loadingStep === 'searching'
                            ? isRtl
                              ? 'در حال جستجوی زنده در اینترنت...'
                              : 'Searching the live web...'
                            : loadingStep === 'scraping'
                              ? isRtl
                                ? scrapingDomains.length > 0
                                  ? `در حال اسکرپ و استخراج تصاویر، ویدیو و محتوا از ${scrapingDomains.join('، ')}...`
                                  : 'در حال اسکرپ و استخراج محتوا، تصاویر و ویدیوها...'
                                : scrapingDomains.length > 0
                                  ? `Scraping content, images & videos from ${scrapingDomains.join(', ')}...`
                                  : 'Scraping live web pages, images & videos...'
                              : isRtl
                                ? 'در حال نوشتن پاسخ زنده...'
                                : 'Writing live response...'}
                      </span>
                    </div>
                  </div>
                )}

                <div ref={endRef} />
              </div>

              {/* Starter Quick Questions */}
              {siteSettings.aiShowStarterPrompts &&
                !guestLimitReached &&
                messages.length <= 2 &&
                starterPrompts.length > 0 &&
                !loading && (
                  <div
                    data-allow-scroll="true"
                    className="flex max-h-48 shrink-0 flex-wrap gap-1.5 overflow-y-auto border-t border-white/10 bg-white/[0.02] px-3 pt-2 pb-2.5"
                  >
                    {starterPrompts.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        style={{
                          borderColor: hexToRgba(accentHex, 0.3),
                          backgroundColor: hexToRgba(accentHex, 0.1),
                        }}
                        className="rounded-lg border px-2.5 py-1 text-start text-[11px] leading-snug font-medium text-slate-100 transition-opacity hover:opacity-90"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

              {/* Upload Validation Error Banner */}
              {uploadError && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-[11px] text-rose-200"
                >
                  <span>{uploadError}</span>
                  <button
                    type="button"
                    onClick={() => setUploadError(null)}
                    aria-label={isRtl ? 'بستن پیام خطا' : 'Dismiss error'}
                    className="shrink-0 rounded p-0.5 text-rose-300 hover:bg-rose-500/20 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Pending Attachments Strip */}
              {pendingAttachments.length > 0 && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/10 bg-slate-900/70 px-3 py-2"
                >
                  {pendingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-2 rounded-xl border border-[#3E4451] bg-[#1E222A] p-1.5 text-[11px] text-slate-200"
                    >
                      {att.kind === 'image' && att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="h-9 w-9 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                          <FileText className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[140px]">
                        <p className="truncate font-medium text-slate-100">{att.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {formatAttachmentSize(att.size, isRtl)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePendingAttachment(att.id)}
                        aria-label={isRtl ? 'حذف پیوست' : 'Remove attachment'}
                        className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Graceful 429 Quota Cooldown Banner */}
              {quotaCooldownSec > 0 && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11px] text-amber-200"
                >
                  <span>
                    {isRtl
                      ? `محدودیت موقت درخواست‌ها فعال شد؛ لطفاً ${quotaCooldownSec.toLocaleString('fa-IR')} ثانیه صبر کنید.`
                      : `Temporary quota cooldown active; please wait ${quotaCooldownSec}s before retrying.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuotaCooldownSec(0)}
                    aria-label={isRtl ? 'بستن اعلان' : 'Dismiss notice'}
                    className="shrink-0 rounded p-0.5 text-amber-300 hover:bg-amber-500/20 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Active Web Scraping Mode Status Strip */}
              {webScrapeEnabled && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-[11px] text-emerald-200"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate">
                      {isRtl
                        ? 'وب‌اسکرپینگ و جستجوی زنده اینترنت فعال است (پشتیبانی از لینک، عکس و ویدیو)'
                        : 'Live Web Scraping & Internet Search active (extracts links, images & videos)'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setWebScrapeEnabled(false)}
                    aria-label={isRtl ? 'خاموش کردن وب‌اسکرپینگ' : 'Disable web scraping'}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 hover:text-white"
                  >
                    {isRtl ? 'خاموش' : 'Off'}
                  </button>
                </div>
              )}

              {/* Active Artifact / WebView / Diagram Mode Status Strip */}
              {artifactModeEnabled && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid="ai-artifact-mode-banner"
                  className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-3 py-1.5 text-[11px] text-cyan-200"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <span className="truncate">
                      {isRtl
                        ? 'حالت آرتیفکت فعال است (ساخت وب‌ویو تعاملی، نمودار و دیاگرام در پنل کناری)'
                        : 'Artifact mode active (interactive WebViews, charts & diagrams in split pane)'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setArtifactModeEnabled(false)}
                    aria-label={isRtl ? 'خاموش کردن حالت آرتیفکت' : 'Disable artifact mode'}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 hover:text-white"
                  >
                    {isRtl ? 'خاموش' : 'Off'}
                  </button>
                </div>
              )}

              {/* Input Composer (or Guest 1-Question Limit Gate) */}
              {guestLimitReached ? (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid="ai-guest-limit-gate"
                  className="flex shrink-0 flex-col gap-2.5 border-t border-white/12 bg-[#161B22] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5 text-xs text-slate-200">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                      <Lock className="h-4 w-4" />
                    </span>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-white">
                        {isRtl
                          ? 'سقف ۱ سوال رایگان مهمان تکمیل شد'
                          : 'Free guest limit reached (1 question)'}
                      </p>
                      <p className="text-[11px] leading-relaxed text-slate-300">
                        {isRtl
                          ? 'کاربران عضو به‌صورت کاملاً آزاد و نامحدود می‌توانند با هوش مصنوعی گفتگو کنند و تاریخچه چت داشته باشند.'
                          : 'Sign in or create a free account for unlimited AI chat and saved conversation history.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="ai-guest-limit-login-btn"
                    onClick={openGuestAuthModal}
                    style={{
                      backgroundColor: accentHex,
                      color: accentTextOnSolid,
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-lg transition-opacity hover:opacity-90"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{isRtl ? 'ورود / ثبت‌نام رایگان' : 'Sign In / Register Free'}</span>
                  </button>
                </div>
              ) : isRecording ? (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid="ai-voice-recorder-bar"
                  className="flex shrink-0 items-center justify-between gap-2.5 border-t border-white/12 bg-[#161B22] px-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                    </span>
                    <div className="flex shrink-0 flex-col">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          recordingTimeSec >= VOICE_WARNING_THRESHOLD_SEC
                            ? 'text-amber-300'
                            : 'text-slate-100'
                        }`}
                      >
                        {formatVoiceDuration(recordingTimeSec, true)} / 01:00
                      </span>
                      {recordingTimeSec >= VOICE_WARNING_THRESHOLD_SEC && (
                        <span className="text-[9px] text-amber-300/90">
                          {isRtl
                            ? `${Math.max(0, MAX_VOICE_DURATION_SEC - recordingTimeSec)} ثانیه باقی‌مانده`
                            : `${Math.max(0, MAX_VOICE_DURATION_SEC - recordingTimeSec)}s left`}
                        </span>
                      )}
                    </div>

                    {/* Live Web Audio API AnalyserNode Bars (with smooth fallback animation) */}
                    <div
                      aria-hidden="true"
                      className="flex h-7 flex-1 items-center justify-center gap-1 overflow-hidden px-1"
                    >
                      {audioLevels.map((level, i) => (
                        <span
                          key={i}
                          style={{
                            height: `${Math.round(Math.max(18, Math.min(100, level * 100)))}%`,
                            animationDelay: `${i * 75}ms`,
                          }}
                          className={`w-1 rounded-full transition-[height] duration-75 ${
                            recordingTimeSec >= VOICE_WARNING_THRESHOLD_SEC
                              ? 'bg-amber-400/85'
                              : 'bg-[#61AFEF]'
                          } ${!hasLiveAnalyser ? 'animate-pulse' : ''}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="ai-voice-cancel-btn"
                      onClick={cancelRecording}
                      aria-label={isRtl ? 'لغو ضبط صدا' : 'Cancel recording'}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/15 bg-[#282C34] px-2.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isRtl ? 'لغو' : 'Cancel'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="ai-voice-send-btn"
                      onClick={() => stopRecording(true)}
                      aria-label={isRtl ? 'ارسال پیام صوتی' : 'Send voice message'}
                      style={{
                        backgroundColor: accentHex,
                        color: accentTextOnSolid,
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[11px] font-bold shadow-md transition-opacity hover:opacity-90"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{isRtl ? 'ارسال صدا' : 'Send Voice'}</span>
                    </button>
                  </div>
                </div>
              ) : (() => {
                const canSend =
                  (input.trim().length > 0 || pendingAttachments.length > 0) &&
                  !loading &&
                  quotaCooldownSec === 0;
                const activePlaceholder = webScrapeEnabled
                  ? isRtl
                    ? 'لینک سایت یا سوالت رو برای اسکرپ و جستجوی زنده اینترنت بنویس...'
                    : 'Paste a website URL or ask to scrape & search the live web...'
                  : artifactModeEnabled
                    ? isRtl
                      ? 'نمودار، فلوچارت، شماتیک مدار یا وب‌ویو تعاملی که می‌خوای بکشه رو بنویس...'
                      : 'Describe the interactive chart, diagram, schematic, or WebView to build...'
                    : composerPlaceholder;
                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendMessage();
                    }}
                    className="flex shrink-0 items-center gap-1.5 border-t border-white/12 bg-slate-900/90 p-3 sm:gap-2"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={CHAT_FILE_INPUT_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          void handleAddFiles(e.target.files);
                        }
                        e.target.value = '';
                      }}
                    />
                    {/* Unified Chat Features Dropdown with Arrow */}
                    <div ref={toolsMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        data-testid="ai-chat-tools-menu-toggle"
                        disabled={loading}
                        onClick={() => setToolsMenuOpen((prev) => !prev)}
                        aria-expanded={toolsMenuOpen}
                        aria-label={isRtl ? 'ابزارها و قابلیت‌های هوش مصنوعی' : 'AI tools & features'}
                        title={
                          isRtl
                            ? 'ابزارها و قابلیت‌های هوش مصنوعی (وب‌اسکرپینگ، آرتیفکت، پیوست)'
                            : 'AI tools & features (Web Scraping, Artifacts, Prompt Inspector, Attachments)'
                        }
                        className={`relative inline-flex h-10 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                          toolsMenuOpen || webScrapeEnabled || artifactModeEnabled || inspectRefinedPrompt || pendingAttachments.length > 0
                            ? 'border-cyan-400/70 bg-cyan-500/18 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
                            : 'border-white/15 bg-slate-950/90 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300'
                        }`}
                      >
                        {webScrapeEnabled && artifactModeEnabled ? (
                          <span className="flex items-center -space-x-1 rtl:space-x-reverse">
                            <Globe className="h-3.5 w-3.5 text-emerald-400" />
                            <Layers className="h-3.5 w-3.5 text-cyan-400" />
                          </span>
                        ) : webScrapeEnabled ? (
                          <Globe className="h-4 w-4 text-emerald-400" />
                        ) : artifactModeEnabled ? (
                          <Layers className="h-4 w-4 text-cyan-400" />
                        ) : inspectRefinedPrompt ? (
                          <Settings className="h-4 w-4 text-cyan-400" />
                        ) : pendingAttachments.length > 0 ? (
                          <Paperclip className="h-4 w-4 text-cyan-400" />
                        ) : (
                          <Sparkles className="h-4 w-4 text-cyan-400" />
                        )}

                        <ChevronUp
                          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                            toolsMenuOpen ? 'rotate-180 text-cyan-300' : ''
                          }`}
                        />

                        {(webScrapeEnabled || artifactModeEnabled || inspectRefinedPrompt || pendingAttachments.length > 0) && (
                          <span className="absolute -top-1 -right-1 flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500" />
                          </span>
                        )}
                      </button>

                      {/* Dropdown Popup */}
                      {toolsMenuOpen && (
                        <div
                          dir={isRtl ? 'rtl' : 'ltr'}
                          data-testid="ai-chat-tools-dropdown"
                          className={`absolute bottom-full mb-2 z-50 w-72 sm:w-80 overflow-hidden rounded-2xl border border-[#3E4451] bg-[#161B22] p-1.5 shadow-2xl backdrop-blur-xl ${
                            isRtl ? 'right-0' : 'left-0'
                          }`}
                        >
                          <div className="flex items-center justify-between border-b border-white/8 px-3 py-2 text-[11px] font-semibold text-slate-400">
                            <span>{isRtl ? 'ویژگی‌ها و قابلیت‌های چت‌بات' : 'Chat Tools & Capabilities'}</span>
                            {(webScrapeEnabled || artifactModeEnabled || inspectRefinedPrompt) && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-300">
                                {isRtl ? 'فعال' : 'Active'}
                              </span>
                            )}
                          </div>

                          <div className="space-y-1 p-1">
                            {/* 1. Web Scraping & Live Search Toggle */}
                            <button
                              type="button"
                              data-testid="ai-web-scrape-toggle"
                              disabled={loading}
                              onClick={() => {
                                setWebScrapeEnabled((prev) => !prev);
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start transition-colors ${
                                webScrapeEnabled
                                  ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-100'
                                  : 'border border-transparent text-slate-200 hover:bg-white/5'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    webScrapeEnabled
                                      ? 'bg-emerald-500/25 text-emerald-300'
                                      : 'bg-white/5 text-slate-400'
                                  }`}
                                >
                                  <Globe className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold">
                                    {isRtl ? 'وب‌اسکرپینگ و جستجوی زنده' : 'Web Scraping & Live Search'}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-400">
                                    {isRtl ? 'جستجوی اینترنت و استخراج لینک' : 'Search live web & extract links'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                  webScrapeEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                    webScrapeEnabled
                                      ? isRtl
                                        ? '-translate-x-4'
                                        : 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>

                            {/* 2. Artifact & Interactive WebView Toggle */}
                            <button
                              type="button"
                              data-testid="ai-artifact-mode-toggle"
                              disabled={loading}
                              onClick={() => {
                                setArtifactModeEnabled((prev) => !prev);
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start transition-colors ${
                                artifactModeEnabled
                                  ? 'border border-cyan-500/35 bg-cyan-500/15 text-cyan-100'
                                  : 'border border-transparent text-slate-200 hover:bg-white/5'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    artifactModeEnabled
                                      ? 'bg-cyan-500/25 text-cyan-300'
                                      : 'bg-white/5 text-slate-400'
                                  }`}
                                >
                                  <Layers className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold">
                                    {isRtl ? 'آرتیفکت و وب‌ویو تعاملی' : 'Artifacts & Interactive WebViews'}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-400">
                                    {isRtl ? 'رسم نمودار، فلوچارت و شماتیک' : 'Generate charts, schematics & WebViews'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                  artifactModeEnabled ? 'bg-cyan-500' : 'bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                    artifactModeEnabled
                                      ? isRtl
                                        ? '-translate-x-4'
                                        : 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>

                            {/* 3. Prompt Engineering & Metadata Inspector Toggle */}
                            <button
                              type="button"
                              data-testid="ai-debug-toggle"
                              disabled={loading}
                              onClick={() => {
                                setInspectRefinedPrompt((prev) => !prev);
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start transition-colors ${
                                inspectRefinedPrompt
                                  ? 'border border-cyan-500/35 bg-cyan-500/15 text-cyan-100'
                                  : 'border border-transparent text-slate-200 hover:bg-white/5'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    inspectRefinedPrompt
                                      ? 'bg-cyan-500/25 text-cyan-300'
                                      : 'bg-white/5 text-slate-400'
                                  }`}
                                >
                                  <Settings className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold">
                                    {isRtl ? 'مهندسی پرامپت و متادیتا' : 'Prompt Engineering & Inspector'}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-400">
                                    {isRtl ? 'مشاهده ساختار پرامپت، متادیتا و دیباگ' : 'Inspect refined prompt, metadata & debug info'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                  inspectRefinedPrompt ? 'bg-cyan-500' : 'bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                    inspectRefinedPrompt
                                      ? isRtl
                                        ? '-translate-x-4'
                                        : 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>

                            {/* 4. Attach File / Image */}
                            <button
                              type="button"
                              data-testid="ai-attach-file-menu-btn"
                              disabled={loading || pendingAttachments.length >= MAX_CHAT_ATTACHMENTS}
                              onClick={() => {
                                fileInputRef.current?.click();
                                setToolsMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-transparent px-3 py-2 text-start text-slate-200 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-400">
                                  <Paperclip className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold">
                                    {isRtl ? 'پیوست عکس یا فایل متنی' : 'Attach Image or File'}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-400">
                                    {isRtl
                                      ? `حداکثر ۳ فایل (${pendingAttachments.length}/3)`
                                      : `Up to 3 files (${pendingAttachments.length}/3)`}
                                  </p>
                                </div>
                              </div>
                              <span className="rounded-md bg-white/5 px-2 py-1 font-mono text-[10px] text-slate-400">
                                PNG / CODE
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    <input
                      ref={inputRef}
                      type="text"
                      data-testid="ai-assistant-input"
                      dir={input.length === 0 ? (isRtl ? 'rtl' : 'ltr') : 'auto'}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onPaste={(e) => {
                        const pastedFiles = Array.from(e.clipboardData?.files ?? []);
                        if (pastedFiles.length > 0) {
                          e.preventDefault();
                          void handleAddFiles(pastedFiles);
                        }
                      }}
                      placeholder={activePlaceholder}
                      aria-label={isRtl ? 'متن پیام برای دستیار هوشمند' : 'Ask the AI assistant'}
                      maxLength={maxPromptLength}
                      className={`lg-input min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 font-sans text-sm text-white placeholder:text-slate-400 focus:outline-none sm:text-xs ${
                        input.length === 0 && isRtl ? 'text-right' : 'text-start'
                      }`}
                    />
                    <button
                      type="button"
                      data-testid="ai-voice-mic-btn"
                      disabled={loading || quotaCooldownSec > 0}
                      onClick={() => void startRecording()}
                      aria-label={
                        isRtl
                          ? 'ارسال پیام صوتی (فارسی و انگلیسی)'
                          : 'Send voice message (Persian & English)'
                      }
                      title={
                        isRtl
                          ? 'ارسال پیام صوتی (فارسی و انگلیسی)'
                          : 'Send voice message (Persian & English)'
                      }
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#1E222A] text-[#9CDCFE] transition-colors hover:bg-[#282C34] hover:border-cyan-400/50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Mic className="h-4 w-4" />
                    </button>
                    <button
                      type="submit"
                      data-testid="ai-assistant-send"
                      disabled={!canSend}
                      aria-label={isRtl ? 'ارسال پیام' : 'Send message'}
                      style={{
                        backgroundColor: accentHex,
                        color: accentTextOnSolid,
                      }}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                );
              })()}
              </div>
            </div>

            {activeArtifact && (
              <div
                className={
                  isMaximized
                    ? 'absolute inset-0 z-30 flex flex-col bg-[#0D1117] md:relative md:inset-auto md:z-auto md:w-[50%] md:min-w-[380px] md:max-w-[740px] md:shrink-0 md:border-r md:border-[#3E4451]'
                    : 'absolute inset-0 z-30 flex flex-col bg-[#0D1117] md:relative md:inset-auto md:z-auto md:w-[53%] md:min-w-[360px] md:shrink-0 md:border-r md:border-[#3E4451]'
                }
              >
                <ArtifactWorkbenchPane
                  artifact={activeArtifact}
                  activeTab={artifactTab}
                  onTabChange={setArtifactTab}
                  onClose={() => setActiveArtifact(null)}
                  isRtl={isRtl}
                  isMaximized={isMaximized}
                  onToggleMaximize={() => setIsMaximized((prev) => !prev)}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Universal Guest Login / Register Modal (works across 3D, 2D, Blog, Store & Fullscreen) */}
      {authModalOpen && !isAuthenticated && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? 'ورود یا ثبت‌نام حساب کاربری' : 'Sign in or create an account'}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            data-allow-scroll="true"
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-[#3E4451] bg-[#0B1220] p-4 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-bold text-white">
                  {isRtl
                    ? 'ورود یا ثبت‌نام برای گفتگوی نامحدود و حافظه چت'
                    : 'Sign in or register for unlimited AI chat & history'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label={isRtl ? 'بستن پنجره ورود' : 'Close sign-in modal'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                  <span>{isRtl ? 'در حال بارگذاری فرم ورود...' : 'Loading sign-in form...'}</span>
                </div>
              }
            >
              <LazyCustomerAccountBar context="blog" />
            </Suspense>
          </div>
        </div>
      )}
      <WebImageLightbox
        image={lightboxImage}
        isRtl={isRtl}
        onClose={() => setLightboxImage(null)}
      />
    </>
  );
};
