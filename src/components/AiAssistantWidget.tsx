import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Braces,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
import { CodeBlock } from './CodeBlock';
import {
  ChatWebMediaCards,
  SafeMarkdownImage,
  WebImageLightbox,
  isSafeWebHref,
  type LightboxImageState,
} from './ChatWebMediaCards';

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
  attachments?: ChatAttachmentMeta[];
  webScrapeUsed?: boolean;
  webMedia?: ChatWebMedia;
}

function detectTextDirection(text: string): 'rtl' | 'ltr' {
  if (!text || text.trim().length === 0) return 'rtl';
  const rtlRegex = /[\u0600-\u06FF\u0750-\u077F\u0870-\u0891\u0897-\u08E1\u08E3-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
  const ltrRegex = /[a-zA-Z]/;
  for (const char of text) {
    if (rtlRegex.test(char)) return 'rtl';
    if (ltrRegex.test(char)) return 'ltr';
  }
  return rtlRegex.test(text) ? 'rtl' : 'ltr';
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

function isPersian(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function createMarkdownComponents(
  isRTL: boolean,
  onOpenLightbox?: (img: LightboxImageState) => void
) {
  return {
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1 className="text-base font-bold text-[#61AFEF] mt-4 mb-2.5 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1.5">{children}</h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 className="text-sm font-bold text-[#61AFEF] mt-3.5 mb-2 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1">{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 className="text-xs font-semibold text-[#E5C07B] mt-3 mb-1.5 font-sans">{children}</h3>
    ),
    h4: ({ children }: { children?: React.ReactNode }) => (
      <h4 className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans">{children}</h4>
    ),
    h5: ({ children }: { children?: React.ReactNode }) => (
      <h5 className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans">{children}</h5>
    ),
    h6: ({ children }: { children?: React.ReactNode }) => (
      <h6 className="text-[11px] font-semibold text-[#C678DD] mt-2 mb-0.5 font-sans">{children}</h6>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <p className="mb-2 last:mb-0 leading-relaxed text-sm text-[#D4D4D4] font-sans">{children}</p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul className={`list-disc ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#56B6C2]`}>{children}</ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol className={`list-decimal ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#C678DD] marker:font-semibold`}>{children}</ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => (
      <li className="leading-relaxed font-sans text-[#D4D4D4]">{children}</li>
    ),
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-bold text-[#E09F5A] font-sans">{children}</strong>
    ),
    em: ({ children }: { children?: React.ReactNode }) => (
      <em className="italic text-[#C678DD] font-sans">{children}</em>
    ),
    table: ({ children }: { children?: React.ReactNode }) => (
      <div className="my-3 w-full overflow-x-auto rounded-lg border border-[#3E4451] bg-[#1E222A]">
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
        return <CodeBlock code={codeContent.replace(/\n$/, '')} language={lang} />;
      }
      return (
        <code
          dir="ltr"
          style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
          className="inline-block bg-[#282C34] text-[#98C379] border border-[#3E4451]/80 px-1.5 py-0.5 rounded font-mono text-[0.85em] mx-0.5 align-baseline"
          {...props}
        >
          {children}
        </code>
      );
    },
    blockquote: ({ children }: { children?: React.ReactNode }) => (
      <blockquote className={`my-3 ${isRTL ? 'border-r-4 pr-3 rounded-r' : 'border-l-4 pl-3 rounded-l'} border-[#6A9955] bg-[#1E242B]/70 py-1.5 text-[#89B482] italic font-sans text-sm`}>
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-4 border-[#3E4451]" />,
    img: ({ src, alt }: { src?: string; alt?: string }) => (
      <SafeMarkdownImage src={src} alt={alt} onOpenLightbox={onOpenLightbox} />
    ),
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      if (!isSafeWebHref(href)) {
        return <span className="text-slate-300">{children}</span>;
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#4FC1FF] underline underline-offset-2 hover:text-[#79D0FF] font-medium font-sans"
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
  const [inspectRefinedPrompt, setInspectRefinedPrompt] = useState(true);
  const [webScrapeEnabled, setWebScrapeEnabled] = useState(false);
  const [loadingStep, setLoadingStep] = useState<
    'refining' | 'searching' | 'scraping' | 'answering'
  >('answering');
  const [scrapingDomains, setScrapingDomains] = useState<string[]>([]);
  const [quotaCooldownSec, setQuotaCooldownSec] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageState | null>(null);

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
  const [guestRemaining, setGuestRemaining] = useState<number>(1);
  const guestLimitReached = !isAuthenticated && guestRemaining <= 0;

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

  // Sync guest 1-question quota with server truth (never persisted in browser storage for guests)
  useEffect(() => {
    if (isAuthenticated) {
      setGuestRemaining(1);
      return;
    }
    if (!aiChatOpen) return;
    let cancelled = false;
    const headers: Record<string, string> = {};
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
            setGuestRemaining(Math.max(0, data.guestRemaining));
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
      setIsMaximized(false);
      setHistoryDrawerOpen(false);
      setAuthModalOpen(false);
      setConfirmClearAll(false);
      setIsDraggingFile(false);
      setUploadError(null);
      setEditingMessageId(null);
      setEditingDraft('');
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
  }, [aiChatOpen, isAuthenticated, welcomeMessage]);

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
    setAiChatOpen(false);
    setIsMaximized(false);
    setHistoryDrawerOpen(false);
    setAuthModalOpen(false);
    setConfirmClearAll(false);
    setIsDraggingFile(false);
    setUploadError(null);
    setEditingMessageId(null);
    setEditingDraft('');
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
  }, [isAuthenticated, setAiChatOpen, welcomeMessage]);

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
    if (aiChatOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      if (!editingMessageIdRef.current) {
        const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
        return () => window.clearTimeout(timer);
      }
    }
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

  // Unified Escape key handler: Lightbox -> Edit mode -> Auth modal -> slide-over drawer -> exit fullscreen -> close widget
  useEffect(() => {
    if (!aiChatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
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
    lightboxImage,
    editingMessageId,
    cancelEditingMessage,
    authModalOpen,
    historyDrawerOpen,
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
  }) => {
    const { rawPrompt, baseMessages, userMsg, attachmentsToSend } = opts;
    const targetSessionId = activeSessionIdRef.current;
    const originAuth = { ...authStateRef.current };
    const useWebScrape = webScrapeEnabled;

    const historyCap = Math.min(6, Math.max(0, siteSettings.aiMaxHistoryTurns ?? 6));
    const historySnapshot =
      historyCap > 0
        ? baseMessages
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-historyCap)
            .map((m) => ({ role: m.role, text: m.text.slice(0, 900) }))
        : [];

    const messagesWithUser = [...baseMessages, userMsg];
    setMessages(messagesWithUser);
    if (originAuth.isAuthenticated && originAuth.userId) {
      persistSessionMessages(targetSessionId, messagesWithUser, true, originAuth.userId);
    }

    setLoading(true);
    setScrapingDomains([]);
    setLoadingStep(useWebScrape ? 'searching' : 'answering');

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
    let streamedWebMedia: ChatWebMedia | undefined;

    const canUpdateLiveView = () =>
      authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
      authStateRef.current.userId === originAuth.userId &&
      activeSessionIdRef.current === targetSessionId;

    const upsertStreamingAssistantMessage = (patch: Partial<ChatMessage>) => {
      if (!canUpdateLiveView()) return;
      if (!streamMessageCreated) {
        streamMessageCreated = true;
        const initialMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: accumulatedText,
          isStreaming: true,
          webScrapeUsed: useWebScrape,
          ...(streamedIntent ? { intent: streamedIntent } : {}),
          ...(streamedRefinedPrompt ? { refinedPrompt: streamedRefinedPrompt } : {}),
          ...(streamedWebMedia ? { webMedia: streamedWebMedia } : {}),
          ...patch,
        };
        setMessages([...messagesWithUser, initialMsg]);
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === streamingMsgId ? { ...m, ...patch } : m))
        );
      }
    };

    try {
      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      };
      if (originAuth.authToken) {
        requestHeaders.Authorization = `Bearer ${originAuth.authToken}`;
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify({
          prompt: rawPrompt,
          history: historySnapshot,
          language,
          pageContext: buildPageContext(),
          webScrape: useWebScrape,
          stream: true,
          ...(apiAttachments.length > 0 ? { attachments: apiAttachments } : {}),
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
        let receivedError: { error?: string; code?: string; retryAfterSec?: number } | null = null;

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
            }
            if (Array.isArray(payload.domains)) {
              setScrapingDomains(
                payload.domains.filter((d): d is string => typeof d === 'string')
              );
            }
          } else if (eventName === 'refined') {
            if (typeof payload.intent === 'string') streamedIntent = payload.intent;
            if (typeof payload.refinedPrompt === 'string') {
              streamedRefinedPrompt = payload.refinedPrompt;
            }
            if (streamMessageCreated) {
              upsertStreamingAssistantMessage({
                intent: streamedIntent,
                refinedPrompt: streamedRefinedPrompt,
              });
            }
          } else if (eventName === 'media') {
            streamedWebMedia = payload as unknown as ChatWebMedia;
            upsertStreamingAssistantMessage({
              webMedia: streamedWebMedia,
            });
          } else if (eventName === 'delta') {
            const deltaText = typeof payload.text === 'string' ? payload.text : '';
            if (deltaText) {
              setLoadingStep('answering');
              accumulatedText += deltaText;
              upsertStreamingAssistantMessage({
                text: accumulatedText,
                isStreaming: true,
              });
            }
          } else if (eventName === 'done') {
            receivedDone = true;
            const finalReply =
              typeof payload.reply === 'string' && payload.reply.trim()
                ? payload.reply
                : accumulatedText ||
                  (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.');
            const finalWebMedia =
              (payload.webMedia as ChatWebMedia | undefined) ?? streamedWebMedia;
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
              webScrapeUsed: Boolean(payload.webScrapeUsed ?? useWebScrape),
              ...(finalWebMedia ? { webMedia: finalWebMedia } : {}),
            };
            const messagesWithReply = [...messagesWithUser, finalMsg];
            if (canUpdateLiveView()) {
              setMessages(messagesWithReply);
            }
            if (!originAuth.isAuthenticated) {
              const nextRem =
                typeof payload.guestRemaining === 'number' ? payload.guestRemaining : 0;
              setGuestRemaining(Math.max(0, nextRem));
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
            receivedError = {
              error: typeof payload.error === 'string' ? payload.error : undefined,
              code: typeof payload.code === 'string' ? payload.code : undefined,
              retryAfterSec:
                typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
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
          if (canUpdateLiveView()) {
            setMessages([
              ...messagesWithUser,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: errText,
                isError: true,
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
            body: JSON.stringify({
              prompt: rawPrompt,
              history: historySnapshot,
              language,
              pageContext: buildPageContext(),
              webScrape: useWebScrape,
              stream: false,
              ...(apiAttachments.length > 0 ? { attachments: apiAttachments } : {}),
            }),
          });
          const fallbackJson = (await fallbackRes.json().catch(() => null)) as {
            reply?: string;
            error?: string;
            code?: string;
            retryAfterSec?: number;
            guestRemaining?: number;
            intent?: string;
            refinedPrompt?: string;
            webScrapeUsed?: boolean;
            webMedia?: ChatWebMedia;
          } | null;
          if (fallbackRes.ok && fallbackJson?.reply) {
            const recoveredMsg: ChatMessage = {
              id: streamingMsgId,
              role: 'assistant',
              text: fallbackJson.reply,
              isStreaming: false,
              intent: fallbackJson.intent ?? streamedIntent,
              refinedPrompt: fallbackJson.refinedPrompt ?? streamedRefinedPrompt,
              webScrapeUsed: Boolean(fallbackJson.webScrapeUsed ?? useWebScrape),
              ...(fallbackJson.webMedia || streamedWebMedia
                ? { webMedia: fallbackJson.webMedia ?? streamedWebMedia }
                : {}),
            };
            const messagesWithReply = [...messagesWithUser, recoveredMsg];
            if (canUpdateLiveView()) {
              setMessages(messagesWithReply);
            }
            if (!originAuth.isAuthenticated) {
              const nextRem =
                typeof fallbackJson.guestRemaining === 'number'
                  ? fallbackJson.guestRemaining
                  : 0;
              setGuestRemaining(Math.max(0, nextRem));
            }
            if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
              persistSessionMessages(targetSessionId, messagesWithReply, true, originAuth.userId);
            }
          } else if (fallbackJson?.code === 'GUEST_LIMIT_REACHED') {
            setGuestRemaining(0);
            if (canUpdateLiveView()) {
              setMessages(baseMessages);
            }
            openGuestAuthModal();
          } else if (canUpdateLiveView()) {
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
          retryAfterSec?: number;
          guestRemaining?: number;
          intent?: string;
          refinedPrompt?: string;
          webScrapeUsed?: boolean;
          webMedia?: ChatWebMedia;
        } | null;

        if (!res.ok) {
          if (res.status === 403 && dataJson?.code === 'GUEST_LIMIT_REACHED') {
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
            setQuotaCooldownSec(dataJson?.retryAfterSec || 30);
          }
          const errText =
            dataJson?.error ||
            (res.status === 429
              ? isRtl
                ? 'سقف موقت درخواست‌ها پر شده است (۴۲۹). لطفاً حدود ۳۰ ثانیه صبر کنید و دوباره تلاش کنید.'
                : 'Temporary request quota reached (429). Please wait ~30 seconds and try again.'
              : isRtl
                ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
                : 'Unable to reach the assistant right now. Please try again.');
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages((prev) => [
              ...prev,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: errText,
                isError: true,
              },
            ]);
          }
        } else {
          const assistantMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text:
              dataJson?.reply ||
              (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.'),
            intent: dataJson?.intent,
            refinedPrompt: dataJson?.refinedPrompt,
            webScrapeUsed: Boolean(dataJson?.webScrapeUsed),
            ...(dataJson?.webMedia ? { webMedia: dataJson.webMedia } : {}),
          };
          const messagesWithReply = [...messagesWithUser, assistantMsg];
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages(messagesWithReply);
          }
          if (!originAuth.isAuthenticated) {
            const nextRem =
              typeof dataJson?.guestRemaining === 'number' ? dataJson.guestRemaining : 0;
            setGuestRemaining(Math.max(0, nextRem));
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
              text: isRtl
                ? 'خطا در برقراری ارتباط با سرور. اتصال اینترنت را بررسی کنید.'
                : 'Network error communicating with the server.',
              isError: true,
            },
          ];
        });
      }
    } finally {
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
          className={`fixed flex flex-col overflow-hidden text-slate-100 transition-all duration-300 ${
            isMaximized
              ? 'inset-0 z-50 h-[100dvh] w-screen rounded-none bg-[#12161F]'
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
                aria-label="تاریخچه گفتگوها"
                title="تاریخچه گفتگوها"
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
                aria-label={isMaximized ? 'بازگشت به حالت عادی' : 'بزرگ‌نمایی صفحه چت'}
                title={isMaximized ? 'بازگشت به حالت عادی' : 'بزرگ‌نمایی صفحه چت'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setInspectRefinedPrompt(!inspectRefinedPrompt)}
                aria-label={isRtl ? 'نمایش پرامپت بهینه‌شده' : 'Inspect Refined Prompt'}
                title={isRtl ? 'نمایش پرامپت بهینه‌شده' : 'Inspect Refined Prompt'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  inspectRefinedPrompt
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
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

          {/* Main Body with RTL Right-Side History Sidebar / Drawer & Chat Stream */}
          <div dir="rtl" className="relative flex flex-1 overflow-hidden">
            {/* Backdrop overlay for smooth slide-over drawer in normal mode or mobile */}
            <div
              aria-hidden={!historyDrawerOpen}
              onClick={() => setHistoryDrawerOpen(false)}
              className={`absolute inset-0 z-10 bg-black/55 backdrop-blur-xs transition-opacity duration-300 ${
                isMaximized ? 'md:hidden' : ''
              } ${
                historyDrawerOpen
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0'
              }`}
            />

            {/* History Sidebar (collapsible docked right on desktop maximized) / Smooth Slide-over Drawer (normal or mobile) */}
            <aside
              dir="rtl"
              aria-label="تاریخچه گفتگوها"
              aria-hidden={!historyDrawerOpen}
              className={`flex shrink-0 flex-col bg-[#161B22] text-right transition-all duration-300 ease-out ${
                isMaximized
                  ? historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-20 w-72 translate-x-0 border-l border-[#3E4451] opacity-100 shadow-2xl md:relative md:inset-auto md:z-10 md:w-72 md:translate-x-0 md:shadow-none'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-20 w-72 translate-x-full border-l border-transparent opacity-0 md:relative md:inset-auto md:w-0 md:translate-x-0 md:overflow-hidden md:border-l-0'
                  : historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-20 w-72 translate-x-0 border-l border-[#3E4451] opacity-100 shadow-2xl'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-20 w-72 translate-x-full border-l border-[#3E4451] opacity-0'
              }`}
            >
              <div className="flex w-72 items-center justify-between border-b border-[#3E4451] bg-[#1F242C] px-4 py-3">
                <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Clock className="h-4 w-4 text-cyan-400" />
                  تاریخچه گفتگوها
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label="بستن تاریخچه"
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="w-72 border-b border-[#3E4451] p-3">
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500"
                >
                  <Plus className="h-4 w-4" />
                  گفتگوی جدید
                </button>
              </div>

              <div
                data-allow-scroll="true"
                className="w-72 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3 text-xs"
              >
                {isAuthenticated ? (
                  sessions.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      هیچ گفتگویی ذخیره نشده است.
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
                            {s.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {formatRelativeTimeFa(s.updatedAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          aria-label="حذف گفتگو"
                          title="حذف گفتگو"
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
                      تاریخچه و حافظه چندگانه گفتگو مخصوص کاربران عضو است.
                    </p>
                    <button
                      type="button"
                      onClick={openGuestAuthModal}
                      className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                    >
                      ورود / ثبت‌نام
                    </button>
                  </div>
                )}
              </div>

              {isAuthenticated && sessions.length > 0 && (
                <div className="w-72 border-t border-[#3E4451] bg-[#1F242C] p-3">
                  {confirmClearAll ? (
                    <div className="space-y-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-center">
                      <p className="text-[11px] font-medium text-rose-200">
                        همه گفتگوهای ذخیره‌شده پاک شوند؟
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleClearAllHistory}
                          className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500"
                        >
                          تأیید و پاک‌سازی
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] text-slate-200 transition-colors hover:bg-white/20"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="w-full rounded-lg py-1.5 text-center text-[11px] font-medium text-rose-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      پاک‌سازی همه تاریخچه
                    </button>
                  )}
                </div>
              )}
            </aside>

            {/* Chat Column */}
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="flex min-w-0 flex-1 flex-col overflow-hidden"
            >
              <div
                className={`flex flex-1 flex-col overflow-hidden ${
                  isMaximized ? 'mx-auto w-full max-w-4xl' : 'w-full'
                }`}
              >
                {!isAuthenticated && (
                  <div
                    dir="rtl"
                    className={`mx-3 mt-2 mb-1 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                      guestLimitReached
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-100'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <span className="leading-relaxed">
                      {guestLimitReached
                        ? 'سقف ۱ سوال رایگان حالت مهمان تکمیل شد. برای استفاده نامحدود از هوش مصنوعی و ذخیره تاریخچه چت وارد حساب کاربری شوید.'
                        : 'حالت مهمان (یک‌بارمصرف · ۱ سوال رایگان باقی‌مانده): گفتگو ذخیره نمی‌شود. برای پرسش نامحدود و حافظه چت وارد شوید.'}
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
                      ورود / ثبت‌نام
                    </button>
                  </div>
                )}

              {/* Messages */}
              <div
                data-allow-scroll="true"
                className="min-h-[120px] flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-xs"
              >
                {messages.map((m, idx) => {
                  const isMsgRTL = isPersian(m.text) || detectTextDirection(m.text) === 'rtl';
                  const markdownComponents = createMarkdownComponents(isMsgRTL, setLightboxImage);
                  const isEditingThis = m.role === 'user' && editingMessageId === m.id;
                  const editDraftDir = detectTextDirection(editingDraft);
                  const storedPayloadsForMsg = attachmentPayloadsRef.current.get(m.id) ?? [];
                  const canSaveEdit =
                    !loading &&
                    (editingDraft.trim().length > 0 || storedPayloadsForMsg.length > 0);
                  const hasFollowingMessages = idx < messages.length - 1;

                  return (
                    <div
                      key={m.id}
                      dir={isMsgRTL ? 'rtl' : 'ltr'}
                      className={`group/msg flex flex-col ${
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
                            dir={editDraftDir}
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
                            className={`w-full resize-none rounded-xl border border-[#3E4451] bg-[#0D1117] px-3 py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none sm:text-xs ${
                              editDraftDir === 'ltr' ? 'text-left font-mono' : 'text-right font-sans'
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
                            className={`group max-w-[88%] rounded-2xl px-3.5 py-2.5 font-sans ${
                              isMsgRTL ? 'text-right' : 'text-left'
                            } ${
                              m.role === 'user'
                                ? 'font-medium'
                                : m.isError
                                  ? 'border border-rose-500/40 bg-rose-500/12 text-rose-100'
                                  : 'border border-white/12 bg-white/[0.06] text-slate-100'
                            }`}
                          >
                            {m.role === 'assistant' && inspectRefinedPrompt && m.refinedPrompt && (
                              <div className="mb-2.5">
                                <button
                                  type="button"
                                  onClick={() => toggleRefinedPromptTab(m.id)}
                                  aria-expanded={Boolean(expandedPromptIds[m.id])}
                                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-cyan-500/25 bg-[#161B22]/90 px-2.5 py-1.5 text-[11px] text-cyan-300 transition-colors hover:border-cyan-400/50 hover:bg-[#1E242E]"
                                >
                                  <span className="flex min-w-0 items-center gap-1.5 font-medium">
                                    <Braces className="h-3.5 w-3.5 shrink-0 text-[#56B6C2]" />
                                    <span className="truncate">
                                      {isRtl ? 'پرامپت بهینه‌شده (JSON)' : 'Refined Prompt (JSON)'}
                                    </span>
                                    {m.intent && (
                                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-200">
                                        {intentLabels[m.intent] ?? m.intent}
                                      </span>
                                    )}
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
                                    <span>
                                      {expandedPromptIds[m.id]
                                        ? isRtl
                                          ? 'بستن'
                                          : 'Hide'
                                        : isRtl
                                          ? 'مشاهده'
                                          : 'View'}
                                    </span>
                                    {expandedPromptIds[m.id] ? (
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                </button>
                                {expandedPromptIds[m.id] && (
                                  <div className="mt-1.5">
                                    <CodeBlock code={m.refinedPrompt} language="json" />
                                  </div>
                                )}
                              </div>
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
                                <p className="whitespace-pre-wrap leading-relaxed font-sans">{m.text}</p>
                              </div>
                            ) : (
                              <div dir={isMsgRTL ? 'rtl' : 'ltr'} className={`${isMsgRTL ? 'text-right' : 'text-left'} leading-relaxed text-sm text-slate-200 font-sans`}>
                                {m.text ? (
                                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                                    {normalizePersianMarkdown(m.text)}
                                  </ReactMarkdown>
                                ) : m.isStreaming ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                                    <span>{isRtl ? 'در حال دریافت پاسخ زنده...' : 'Streaming live response...'}</span>
                                  </span>
                                ) : null}
                                {m.isStreaming && m.text && (
                                  <span
                                    aria-hidden="true"
                                    className="ms-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-cyan-400 align-middle"
                                  />
                                )}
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

                            {m.role === 'assistant' && m.id !== 'welcome' && !m.isError && !m.isStreaming && (
                              <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-400">
                                <span className="inline-flex items-center gap-1.5">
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
                            )}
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

                {loading &&
                  (loadingStep !== 'answering' ||
                    !messages.some((m) => m.isStreaming && m.text.length > 0)) && (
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
                          ? isRtl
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
              ) : (() => {
                const inputDir = detectTextDirection(input);
                const canSend =
                  (input.trim().length > 0 || pendingAttachments.length > 0) &&
                  !loading &&
                  quotaCooldownSec === 0;
                const activePlaceholder = webScrapeEnabled
                  ? isRtl
                    ? 'لینک سایت یا سوالت رو برای اسکرپ و جستجوی زنده اینترنت بنویس...'
                    : 'Paste a website URL or ask to scrape & search the live web...'
                  : composerPlaceholder;
                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendMessage();
                    }}
                    className="flex shrink-0 items-center gap-2 border-t border-white/12 bg-slate-900/90 p-3"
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
                    <button
                      type="button"
                      data-testid="ai-web-scrape-toggle"
                      disabled={loading}
                      onClick={() => setWebScrapeEnabled((prev) => !prev)}
                      aria-pressed={webScrapeEnabled}
                      aria-label={
                        isRtl
                          ? 'وب‌اسکرپینگ و جستجوی زنده اینترنت'
                          : 'Web scraping & live internet search'
                      }
                      title={
                        isRtl
                          ? webScrapeEnabled
                            ? 'وب‌اسکرپینگ اینترنت روشن است (برای خاموش کردن کلیک کنید)'
                            : 'فعال‌سازی وب‌اسکرپینگ و جستجوی زنده اینترنت'
                          : webScrapeEnabled
                            ? 'Web scraping is ON (click to disable)'
                            : 'Enable live web scraping & internet search'
                      }
                      className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                        webScrapeEnabled
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.28)]'
                          : 'border-white/15 bg-slate-950/90 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300'
                      }`}
                    >
                      <Globe className="h-4 w-4 shrink-0" />
                      {isMaximized && (
                        <span className="hidden text-[11px] sm:inline">
                          {isRtl ? 'وب‌اسکرپینگ' : 'Web Scrape'}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={loading || pendingAttachments.length >= MAX_CHAT_ATTACHMENTS}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={
                        isRtl ? 'پیوست عکس یا فایل متنی' : 'Attach image or text file'
                      }
                      title={
                        isRtl
                          ? 'پیوست عکس یا فایل متنی (حداکثر ۳ فایل)'
                          : 'Attach image or text file (up to 3)'
                      }
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <input
                      ref={inputRef}
                      type="text"
                      data-testid="ai-assistant-input"
                      dir={inputDir}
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
                      className={`lg-input flex-1 rounded-xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none sm:text-xs ${
                        inputDir === 'ltr' ? 'text-left font-mono' : 'text-right'
                      }`}
                    />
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
          </div>
        </div>
      )}

      {/* Universal Guest Login / Register Modal (works across 3D, 2D, Blog, Store & Fullscreen) */}
      {authModalOpen && !isAuthenticated && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ورود یا ثبت‌نام حساب کاربری"
          dir="rtl"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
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
                  ورود یا ثبت‌نام برای فعال‌سازی حافظه چت
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="بستن پنجره ورود"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                  <span>در حال بارگذاری فرم ورود...</span>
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
