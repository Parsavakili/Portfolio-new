import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Brain,
  Bug,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  Download,
  FileText,
  Globe,
  GraduationCap,
  History,
  Image as ImageIcon,
  BookOpen,
  Link,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Grip,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
  Zap,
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
import { createAiNetworkDiagnostic, type AiNetworkDiagnostic } from '../utils/networkErrors';
import {
  buildAiEndpointUrl,
  fetchAiWithVercelFallback,
} from '../utils/aiBackendRouting';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';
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
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
  GEMINI_MODELS,
  isAcademicWriterModel,
  isAnyOrchestrationMode,
  isAutonomousAgentModel,
} from '../services/modelConfig';
import { getOrchestrationModeUiMeta } from '../services/orchestrationModes';
import { buildOrchestrationResumeTargets } from '../services/runtime/orchestrationResume';
import {
  AcademicConfigBar,
  AcademicPaperActionBar,
  AcademicPaperProgressTracker,
  AutonomousAgentChecklistView,
  FeaturedOrchestrationModeGrid,
  OrchestrationModeIcon,
  SymphonyOrchestrationView,
} from './AiOrchestrationPanels';
import { CodeBlock } from './CodeBlock';
import { ArtifactInlineCard, ArtifactWorkbenchPane } from './ArtifactPreviewPanel';
import { DebugInspectorPanel } from './DebugInspectorPanel';
import { VoiceMessageBubble } from './VoiceMessageBubble';
import {
  MAGMA_EMBER_ACCENT,
  resolveMagmaAssistantName,
} from './chat/MagmaMascot';
import type {
  AcademicPaperConfig,
  OrchestrationLiveState,
  PromptEngineDebugMeta,
} from '../services/promptEngine';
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
import { DocumentDeliverableCard } from './DocumentDeliverableCard';
import {
  type AgenticDocumentFormat,
  downloadAgenticDocument,
  extractDocumentDeliverables,
} from '../utils/agenticDocumentExport';
import {
  SpiderCrawlPanel,
  SpiderQuickConfigPopover,
} from './chat/SpiderCrawlPanel';
import {
  parseCrawlCommandArgs,
  spiderCrawlEngine,
  wrapUntrustedWebData,
  type SpiderCrawlController,
  type SpiderCrawlOptions,
  type SpiderCrawlProgress,
} from '../services/scraper';
import type { TierActorContext } from '../services/tiers';
import {
  orchestrator,
  type SpecializedModeId,
} from '../services/orchestrator';
import { setClientProxySettings } from '../services/llm';
import { extensionStore, type ExtensionPreferences } from '../services/extensions/extensionStore';
import {
  buildSystemPrompt,
  parseSlashSkill,
  projectContextStore,
  parseProposalBlocks,
  type SkillDefinition,
  type ExternalSkillManifest,
} from '../skills';
import {
  SlashCommandMenu,
  ActiveSkillPill,
  ProjectContextDrawer,
  SkillStoreModal,
  type SlashMenuItem,
} from './skills';
import {
  MessageActionToolbar,
  InlineCanvasDrawer,
  OfflineStatusBar,
} from './chat';
import {
  AccountModal,
  PrivacyMemoryModal,
  HelpCenterModal,
} from './user';
import { ExtensionToolsBar } from './extensions';
import { offlineSyncEngine } from '../services/offlineSync';
import {
  NVIDIA_CUOPT_SKILL_CATALOG,
  type NvidiaCuoptSkillId,
} from '../services/nvidiaCuoptSkills';
import {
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
  orchestrationData?: OrchestrationLiveState;
  diagnostic?: AiNetworkDiagnostic;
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
  const bidiDir = isRTL ? 'rtl' : 'ltr';
  const bidiStyle: React.CSSProperties = {
    direction: bidiDir,
    textAlign: isRTL ? 'right' : 'left',
  };

  return {
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1
        dir={bidiDir}
        style={bidiStyle}
        className="text-base font-bold text-[#61AFEF] mt-4 mb-2.5 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1.5 [overflow-wrap:anywhere]"
      >
        {children}
      </h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2
        dir={bidiDir}
        style={bidiStyle}
        className="text-sm font-bold text-[#61AFEF] mt-3.5 mb-2 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1 [overflow-wrap:anywhere]"
      >
        {children}
      </h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3
        dir={bidiDir}
        style={bidiStyle}
        className="text-xs font-semibold text-[#E5C07B] mt-3 mb-1.5 font-sans [overflow-wrap:anywhere]"
      >
        {children}
      </h3>
    ),
    h4: ({ children }: { children?: React.ReactNode }) => (
      <h4
        dir={bidiDir}
        style={bidiStyle}
        className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans [overflow-wrap:anywhere]"
      >
        {children}
      </h4>
    ),
    h5: ({ children }: { children?: React.ReactNode }) => (
      <h5
        dir={bidiDir}
        style={bidiStyle}
        className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans [overflow-wrap:anywhere]"
      >
        {children}
      </h5>
    ),
    h6: ({ children }: { children?: React.ReactNode }) => (
      <h6
        dir={bidiDir}
        style={bidiStyle}
        className="text-[11px] font-semibold text-[#C678DD] mt-2 mb-0.5 font-sans [overflow-wrap:anywhere]"
      >
        {children}
      </h6>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <p
        dir={bidiDir}
        style={bidiStyle}
        className="mb-2 last:mb-0 leading-relaxed text-sm text-[#D4D4D4] font-sans [overflow-wrap:anywhere]"
      >
        {children}
      </p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul
        dir={bidiDir}
        style={bidiStyle}
        className={`list-disc ${isRTL ? 'pr-5 pl-0' : 'pl-5 pr-0'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#56B6C2]`}
      >
        {children}
      </ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol
        dir={bidiDir}
        style={bidiStyle}
        className={`list-decimal ${isRTL ? 'pr-5 pl-0' : 'pl-5 pr-0'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#C678DD] marker:font-semibold`}
      >
        {children}
      </ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => (
      <li
        dir={bidiDir}
        style={bidiStyle}
        className="leading-relaxed font-sans text-[#D4D4D4] [overflow-wrap:anywhere]"
      >
        {children}
      </li>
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
        dir={bidiDir}
        style={bidiStyle}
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
    pre: ({ children }: { children?: React.ReactNode }) => (
      <pre dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>
        {children}
      </pre>
    ),
    code: ({ className, children, ...props }: { className?: string; children?: React.ReactNode }) => {
      const codeContent = String(children || '');
      const isFenced = Boolean(className && className.startsWith('language-')) || codeContent.includes('\n');
      if (isFenced) {
        const match = /language-(\w+)/.exec(className || '');
        const lang = match ? match[1] : 'code';
        return (
          <div dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>
            <CodeBlock
              code={codeContent.replace(/\n$/, '')}
              language={lang}
              onPreviewArtifact={onPreviewCodeSnippet}
            />
          </div>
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
      <blockquote
        dir={bidiDir}
        style={bidiStyle}
        className={`my-3 ${isRTL ? 'border-r-4 pr-3 pl-0 rounded-r' : 'border-l-4 pl-3 pr-0 rounded-l'} border-[#6A9955] bg-[#1E242B]/70 py-1.5 text-[#89B482] italic font-sans text-sm [overflow-wrap:anywhere]`}
      >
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

function normalizeHexColor(raw: string | undefined, fallback = '#FF5A36'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : fallback;
}

function isLightAccent(hex: string): boolean {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance >= 0.55;
}

export const AiAssistantWidget: React.FC<{ hideLauncher?: boolean }> = ({
  hideLauncher = false,
}) => {
  const { language, isRtl, siteSettings, data } = usePortfolioI18n();
  const viewMode = useSpaceStore((s) => s.viewMode);
  const activeSector = useSpaceStore((s) => s.activeSector);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const panelOpen = useSpaceStore((s) => s.panelOpen);
  const inspectionTarget = useSpaceStore((s) => s.inspectionTarget);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);
  const aiChatInitialPrompt = useSpaceStore((s) => s.aiChatInitialPrompt);
  const consumeAiChatInitialPrompt = useSpaceStore(
    (s) => s.consumeAiChatInitialPrompt
  );

  const blogPosts = useBlogStore((s) => s.posts);
  const selectedPostSlug = useBlogStore((s) => s.selectedPostSlug);

  const assistantName = resolveMagmaAssistantName(
    isRtl ? siteSettings.aiAssistantNameFa : siteSettings.aiAssistantNameEn,
    isRtl
  );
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
  const [activeSessionId, setActiveSessionId] = useState<string>('guest-session');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectRefinedPrompt, setInspectRefinedPrompt] = useState(false);
  const [webScrapeEnabled, setWebScrapeEnabled] = useState(false);
  const [artifactModeEnabled, setArtifactModeEnabled] = useState(false);
  const [activeCuoptSkills, setActiveCuoptSkills] = useState<NvidiaCuoptSkillId[]>([]);
  const [documentFormat, setDocumentFormat] = useState<AgenticDocumentFormat | null>(null);
  const [academicConfig, setAcademicConfig] = useState<AcademicPaperConfig>({
    format: 'ieee',
    language: 'en',
  });
  const [exportingDocKey, setExportingDocKey] = useState<string | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<ChatArtifact | null>(null);
  const [artifactTab, setArtifactTab] = useState<'preview' | 'code'>('preview');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [toolsPopoverTab, setToolsPopoverTab] = useState<'tools' | 'skills' | 'settings'>('tools');
  const [extensionPreferences, setExtensionPreferences] = useState<ExtensionPreferences>(() =>
    extensionStore.getPreferences()
  );
  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const userAbortedAgentRef = useRef<boolean>(false);

  const [activeSkill, setActiveSkill] = useState<SkillDefinition | ExternalSkillManifest | null>(null);
  const [autoDisciplinesEnabled, setAutoDisciplinesEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const v = window.localStorage.getItem('parsa_auto_disciplines_enabled');
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });
  const [projectContextDrawerOpen, setProjectContextDrawerOpen] = useState(false);
  const [skillStoreModalOpen, setSkillStoreModalOpen] = useState(false);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [slashFilter, setSlashFilter] = useState('');
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const [acceptedProposalKeys, setAcceptedProposalKeys] = useState<Set<string>>(new Set());
  const [projectContextVersion, setProjectContextVersion] = useState(0);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasContent, setCanvasContent] = useState('');

  const syncExtensionPreferences = useCallback((preferences: ExtensionPreferences) => {
    setExtensionPreferences(preferences);
  }, []);

  const updateExtensionPreferences = useCallback((patch: Partial<ExtensionPreferences>) => {
    setExtensionPreferences(extensionStore.updatePreferences(patch));
  }, []);

  const toggleAutoDisciplines = useCallback(() => {
    setAutoDisciplinesEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('parsa_auto_disciplines_enabled', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInput(val);
    offlineSyncEngine.saveDraft(activeSessionId || 'default', val);
    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashMenuOpen(true);
      setSlashFilter(val.slice(1));
      setSlashSelectedIndex(0);
    } else {
      setSlashMenuOpen(false);
    }
  }, [activeSessionId]);

  const handleInputKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!slashMenuOpen || e.key !== 'Escape' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    setSlashMenuOpen(false);
  }, [slashMenuOpen]);

  const handleSelectSlashMenuItem = useCallback((item: SlashMenuItem) => {
    setSlashMenuOpen(false);
    if (item.source === 'builtin' && item.definition) {
      if (item.definition.id === 'spider-crawl') {
        setInput('/crawl https://');
      } else {
        setInput('');
      }
      setActiveSkill(item.definition);
    } else if (item.source === 'external' && item.externalManifest) {
      setActiveSkill(item.externalManifest);
      setInput('');
    }
    inputRef.current?.focus();
  }, []);

  const toggleCuoptSkill = useCallback((skillId: NvidiaCuoptSkillId) => {
    setActiveCuoptSkills((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  }, []);

  const handleExportMessageAsDocument = useCallback(
    async (msgId: string, format: AgenticDocumentFormat, markdownText: string) => {
      const key = `${msgId}:${format}`;
      if (exportingDocKey) return;
      setExportingDocKey(key);
      try {
        await downloadAgenticDocument({
          format,
          markdown: markdownText,
        });
      } catch (err) {
        console.error('Document export failed:', err);
      } finally {
        setExportingDocKey((prev) => (prev === key ? null : prev));
      }
    },
    [exportingDocKey]
  );
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_FAST_CHAT_MODEL_ID;
    try {
      const saved = window.localStorage.getItem('pv_ai_selected_model_v2');
      if (
        saved &&
        (saved === 'auto' || CHAT_MODEL_CATALOG.some((m) => m.id === saved))
      ) {
        return saved;
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_FAST_CHAT_MODEL_ID;
  });
  const handleSelectChatModel = useCallback((modelId: string) => {
    setSelectedModel(modelId);
    try {
      window.localStorage.setItem('pv_ai_selected_model_v2', modelId);
    } catch {
      // Ignore storage write errors
    }
    setModelMenuOpen(false);
  }, []);
  const activeModelMeta = useMemo(() => {
    const resolvedId = selectedModel === 'auto' ? siteSettings.aiModel : selectedModel;
    return (
      CHAT_MODEL_CATALOG.find((m) => m.id === resolvedId) ??
      CHAT_MODEL_CATALOG[0]
    );
  }, [selectedModel, siteSettings.aiModel]);
  const autoOpenedArtifactIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!toolsMenuOpen && !modelMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolsMenuOpen, modelMenuOpen]);
  const [loadingStep, setLoadingStep] = useState<
    'refining' | 'orchestrating' | 'synthesizing' | 'searching' | 'scraping' | 'answering'
  >('answering');
  const [scrapingDomains, setScrapingDomains] = useState<string[]>([]);
  const [orchestratingSpecialists, setOrchestratingSpecialists] = useState<string[]>([]);
  const [quotaCooldownSec, setQuotaCooldownSec] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageState | null>(null);

  const agentConfirmResolverRef = useRef<((approved: boolean) => void) | null>(null);
  const orchestrationJobPromptsRef = useRef<
    Record<string, { mode: SpecializedModeId; prompt: string }>
  >({});

  const handleResolveAgentConfirmation = useCallback((approved: boolean) => {
    const resolver = agentConfirmResolverRef.current;
    agentConfirmResolverRef.current = null;
    if (resolver) resolver(approved);
  }, []);

  const handleStopActiveOrchestration = useCallback(() => {
    userAbortedAgentRef.current = true;
    if (agentConfirmResolverRef.current) {
      agentConfirmResolverRef.current(false);
      agentConfirmResolverRef.current = null;
    }
    activeRequestAbortRef.current?.abort();
    setMessages((prev) =>
      prev.map((m) =>
        m.isStreaming
          ? {
              ...m,
              isStreaming: false,
              orchestrationData: m.orchestrationData
                ? {
                    ...m.orchestrationData,
                    stoppedByUser: true,
                    canResume: Boolean(m.orchestrationData.jobId),
                    agentStoppedByUser:
                      m.orchestrationData.mode === 'autonomous-agent'
                        ? true
                        : m.orchestrationData.agentStoppedByUser,
                    pendingConfirmation: null,
                    phaseLabelEn: 'Execution stopped by user',
                    phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
                    agentSteps: m.orchestrationData.agentSteps?.map((s) =>
                      s.status === 'running' || s.status === 'pending' || s.status === 'retrying'
                        ? { ...s, status: 'stopped' }
                        : s
                    ),
                  }
                : undefined,
            }
          : m
      )
    );
    setLoading(false);
  }, []);

  const handleStopAutonomousAgent = handleStopActiveOrchestration;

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
  const [dialogSize, setDialogSize] = useState<{ width: number; height: number } | null>(null);
  const resizeWasDraggedRef = useRef(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768
  );
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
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

  const [spiderPopoverOpen, setSpiderPopoverOpen] = useState(false);
  const [spiderProgress, setSpiderProgress] = useState<SpiderCrawlProgress | null>(null);
  const spiderControllerRef = useRef<SpiderCrawlController | null>(null);
  const spiderPopoverRef = useRef<HTMLDivElement | null>(null);

  const spiderActor = useMemo<TierActorContext>(() => {
    if (isAdmin) {
      return {
        subjectId: userId || 'admin:owner',
        tier: 'admin',
        staffRole: 'super_admin',
      };
    }
    if (customer) {
      const vipFlag = Boolean(
        (customer as unknown as { isVip?: unknown; tier?: unknown }).isVip ||
          (customer as unknown as { tier?: unknown }).tier === 'vip'
      );
      return {
        subjectId: userId || 'user:authenticated',
        tier: vipFlag ? 'vip' : 'regular',
      };
    }
    return {
      subjectId: 'guest:browser',
      tier: 'guest',
    };
  }, [isAdmin, customer, userId]);

  const startSpiderCrawl = useCallback(
    (opts: SpiderCrawlOptions) => {
      spiderControllerRef.current?.stop();
      setSpiderPopoverOpen(false);
      setToolsMenuOpen(false);
      const controller = spiderCrawlEngine.start({
        ...opts,
        useBackendProxy: true,
        proxyEndpoint: buildAiEndpointUrl('/api/scraper/crawl'),
        actor: spiderActor,
        authBearerToken: authToken || undefined,
        onProgress: (nextProgress) => {
          setSpiderProgress(nextProgress);
        },
      });
      spiderControllerRef.current = controller;
    },
    [spiderActor, authToken]
  );

  useEffect(() => {
    if (!spiderPopoverOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        spiderPopoverRef.current &&
        !spiderPopoverRef.current.contains(ev.target as Node)
      ) {
        setSpiderPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [spiderPopoverOpen]);

  useEffect(() => {
    return () => {
      spiderControllerRef.current?.stop();
    };
  }, []);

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
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentPayloadsRef = useRef<Map<string, PendingChatAttachment[]>>(new Map());
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const authStateRef = useRef({ isAuthenticated, userId, authToken });
  authStateRef.current = { isAuthenticated, userId, authToken };

  const currentSessionId = activeSessionId || 'default';
  const projectContextData = useMemo(() => {
    void projectContextVersion;
    return projectContextStore.getContext(currentSessionId);
  }, [currentSessionId, projectContextVersion]);

  const refreshProjectContext = useCallback(() => {
    setProjectContextVersion((v) => v + 1);
  }, []);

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
    fetchAiWithVercelFallback('/api/ai/guest-quota', { headers, cache: 'no-store' })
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
        Object.assign(
          orchestrationJobPromptsRef.current,
          buildOrchestrationResumeTargets(normalized[0].messages)
        );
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
      setDialogSize(null);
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

  useEffect(() => {
    const updateViewportMode = () => setIsDesktopViewport(window.innerWidth >= 768);
    updateViewportMode();
    window.addEventListener('resize', updateViewportMode);
    return () => window.removeEventListener('resize', updateViewportMode);
  }, []);

  // Lock body scroll while chat is open in fullscreen (always full-screen on < md mobile, or maximized on desktop)
  useEffect(() => {
    const isSmallViewport =
      typeof window !== 'undefined' && window.innerWidth < 768;
    if (aiChatOpen && (isMaximized || isSmallViewport)) {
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

  const handleChatDialogEscape = useCallback(() => {
    if (slashMenuOpen) {
      setSlashMenuOpen(false);
      return;
    }
    if (toolsMenuOpen || modelMenuOpen) {
      setToolsMenuOpen(false);
      setModelMenuOpen(false);
      return;
    }
    if (historyDrawerOpen) {
      setHistoryDrawerOpen(false);
      return;
    }
    handleCloseChat();
  }, [handleCloseChat, historyDrawerOpen, modelMenuOpen, slashMenuOpen, toolsMenuOpen]);
  const chatDialogRef = useAccessibleDialog(
    Boolean(aiChatOpen && isMaximized),
    handleChatDialogEscape
  );
  const authDialogRef = useAccessibleDialog(
    Boolean(authModalOpen && !isAuthenticated),
    () => setAuthModalOpen(false)
  );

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
      Object.assign(
        orchestrationJobPromptsRef.current,
        buildOrchestrationResumeTargets(target.messages)
      );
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
    const field = inputRef.current;
    if (!field) return;
    field.style.height = 'auto';
    const isMobile = window.innerWidth < 768;
    const maxHeight = isMobile ? 96 : 128;
    const contentHeight = !input.trim() && isMobile ? 40 : field.scrollHeight;
    field.style.height = `${Math.min(contentHeight, maxHeight)}px`;
  }, [input, aiChatOpen]);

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
    resumeJobId?: string;
    overrideMode?: SpecializedModeId;
  }) => {
    const {
      rawPrompt,
      baseMessages,
      userMsg,
      attachmentsToSend,
      audioInput,
      resumeJobId,
      overrideMode,
    } = opts;
    const targetSessionId = activeSessionIdRef.current;
    const originAuth = { ...authStateRef.current };
    const useWebScrape = webScrapeEnabled;
    const useArtifactMode = artifactModeEnabled;
    const useCuoptSkills = [...activeCuoptSkills];
    const useDocumentFormat = documentFormat;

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

    const resolvedChatModel = selectedModel === 'auto' ? siteSettings.aiModel : selectedModel;
    const isFastDirectRequest =
      selectedModel === DEFAULT_FAST_CHAT_MODEL_ID && !isAnyOrchestrationMode(resolvedChatModel);
    const isAcademicMode = isAcademicWriterModel(resolvedChatModel);
    const isAgentMode = isAutonomousAgentModel(resolvedChatModel);

    const streamingMsgId = `ai-${Date.now()}`;
    let streamMessageCreated = false;
    let accumulatedText = '';
    let streamedIntent: string | undefined;
    let streamedRefinedPrompt: string | undefined;
    let streamedDebugMeta: PromptEngineDebugMeta | undefined;
    let streamedWebMedia: ChatWebMedia | undefined;
    let persistedOrchestrationSignature = '';
    let streamedOrchestrationData: OrchestrationLiveState | undefined = isAgentMode
      ? {
          mode: 'autonomous-agent',
          phaseLabelEn: 'Planning autonomous checklist...',
          phaseLabelFa: 'در حال برنامه‌ریزی مراحل اجرای خودکار...',
          agentSteps: [],
        }
      : undefined;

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
          ...(streamedOrchestrationData ? { orchestrationData: streamedOrchestrationData } : {}),
          ...patch,
        };
        return [...prev, initialMsg];
      });
    };

    // Create the pending assistant bubble immediately so live stage status appears inline
    upsertStreamingAssistantMessage({ text: '', isStreaming: true });

    const requestAbortController = new AbortController();
    activeRequestAbortRef.current = requestAbortController;
    userAbortedAgentRef.current = false;

    // ── Phase 4 Slash Skill Parsing & 6-Layer System Prompt Composition ─────
    const parsedSkill = parseSlashSkill(rawPrompt);
    if (parsedSkill) {
      setActiveSkill(parsedSkill.skill);
    }

    const curSessionId = targetSessionId || activeSessionIdRef.current || 'default';
    offlineSyncEngine.clearDraft(curSessionId);

    if (!offlineSyncEngine.isOnline()) {
      offlineSyncEngine.enqueueMessage(curSessionId, rawPrompt);
      upsertStreamingAssistantMessage({
        text: isRtl
          ? '📶 شما در وضعیت آفلاین قرار دارید. پیام شما در صف محلی ذخیره شد و پس از بازگشت اینترنت، به صورت خودکار به مدل ارسال خواهد شد.'
          : '📶 You are currently offline. Your message has been safely queued locally and will be automatically sent when network connectivity is restored.',
        isStreaming: false,
      });
      setLoading(false);
      return;
    }

    const projectCtx = projectContextStore.getContext(curSessionId);
    const composedSystemPrompt = buildSystemPrompt({
      userTier: spiderActor.tier,
      language: isRtl ? 'fa' : 'en',
      projectContext: projectCtx.enabled ? projectCtx : null,
      activeSkillId: activeSkill?.id || parsedSkill?.skill.id,
      autoEngineeringDisciplines: autoDisciplinesEnabled,
      promptText: rawPrompt,
    });

    // ── Phase 3 Modular Zero-Timeout Orchestration Modes ─────────────────────
    const activeSpecializedMode: SpecializedModeId | null =
      overrideMode ??
      (!audioInput &&
      (resolvedChatModel === 'symphony-orchestrator' ||
        resolvedChatModel === 'autonomous-agent' ||
        resolvedChatModel === 'academic-writer')
        ? resolvedChatModel
        : null);

    if (activeSpecializedMode) {
      setClientProxySettings({
        proxyEndpoint: buildAiEndpointUrl('/api/llm/chat'),
        authBearerToken: originAuth.authToken || undefined,
      });

      try {
        const modeRes = await orchestrator.runMode({
          mode: activeSpecializedMode,
          prompt: rawPrompt,
          systemPrompt: composedSystemPrompt,
          history: historySnapshot.map((h) => ({
            role: h.role === 'assistant' ? ('assistant' as const) : ('user' as const),
            content: h.text,
          })),
          attachments: attachmentsToSend.map((att) => ({
            mimeType: att.mimeType,
            sizeBytes: att.size,
            name: att.name,
            dataBase64: att.base64Data,
          })),
          actor: spiderActor,
          authBearerToken: originAuth.authToken || undefined,
          language: isRtl ? 'fa' : 'en',
          academicConfig:
            activeSpecializedMode === 'academic-writer' ? academicConfig : undefined,
          resumeJobId,
          signal: requestAbortController.signal,
          onStateChange: (nextState) => {
            streamedOrchestrationData = nextState;
            if (nextState.jobId) {
              orchestrationJobPromptsRef.current[nextState.jobId] = {
                mode: activeSpecializedMode,
                prompt: rawPrompt,
              };
            }
            upsertStreamingAssistantMessage({
              text: accumulatedText,
              isStreaming: !nextState.stoppedByUser,
              orchestrationData: nextState,
            });
            const checkpointSignature = JSON.stringify({
              jobId: nextState.jobId,
              mode: nextState.mode,
              symphonyTimeline: nextState.symphonyTimeline?.map(({ id, status, detail }) => ({ id, status, detail })),
              symphonyDebateLog: nextState.symphonyDebateLog?.map(({ role, model, status, content }) => ({ role, model, status, content })),
              symphonySpecialists: nextState.symphonySpecialists?.map(({ id, status, model }) => ({ id, status, model })),
              agentSteps: nextState.agentSteps?.map(({ id, status, attempts, summary }) => ({ id, status, attempts, summary })),
              academicSections: nextState.academicSections?.map(({ id, status, model }) => ({ id, status, model })),
            });
            if (
              checkpointSignature !== persistedOrchestrationSignature &&
              originAuth.isAuthenticated &&
              originAuth.userId
            ) {
              persistedOrchestrationSignature = checkpointSignature;
              const checkpointMessage: ChatMessage = {
                id: streamingMsgId,
                role: 'assistant',
                text: accumulatedText,
                isStreaming: !nextState.stoppedByUser,
                orchestrationData: nextState,
              };
              persistSessionMessages(
                targetSessionId,
                [...messagesWithUser.filter((message) => message.id !== streamingMsgId), checkpointMessage],
                false,
                originAuth.userId
              );
            }
          },
          onDelta: (chunk) => {
            accumulatedText += chunk;
            upsertStreamingAssistantMessage({
              text: accumulatedText,
              isStreaming: true,
              orchestrationData: streamedOrchestrationData,
            });
          },
          onRequestConfirmation: () =>
            new Promise<boolean>((resolve) => {
              agentConfirmResolverRef.current = resolve;
            }),
        });

        if (modeRes.blockedByTier) {
          const blockedMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text:
              modeRes.blockedByTier.reason ||
              (isRtl
                ? 'این حالت تخصصی برای سطح حساب فعلی شما فعال نیست. لطفاً وارد شوید یا حساب خود را ارتقا دهید.'
                : 'This specialized orchestration mode requires a higher account tier. Please sign in or upgrade.'),
            isError: true,
            isStreaming: false,
          };
          if (canUpdateLiveView()) {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamingMsgId ? blockedMsg : m))
            );
          }
          if (!originAuth.isAuthenticated) {
            openGuestAuthModal();
          }
          return;
        }

        const finalAnswer =
          modeRes.finalText ||
          accumulatedText ||
          (modeRes.stoppedByUser
            ? isRtl
              ? 'اجرا توسط کاربر متوقف شد. می‌توانید از آخرین نقطه ذخیره ادامه دهید.'
              : 'Execution stopped by user. You can resume from the last saved checkpoint.'
            : '');

        const finalAssistantMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: finalAnswer,
          isStreaming: false,
          orchestrationData: modeRes.state ?? streamedOrchestrationData,
        };

        if (canUpdateLiveView()) {
          setMessages((prev) =>
            prev.map((m) => (m.id === streamingMsgId ? finalAssistantMsg : m))
          );
          if (finalAnswer) {
            maybeAutoOpenArtifactsFromMessage(streamingMsgId, finalAnswer);
          }
        }
        if (originAuth.isAuthenticated && originAuth.userId) {
          persistSessionMessages(
            targetSessionId,
            [...messagesWithUser, finalAssistantMsg],
            true,
            originAuth.userId
          );
        }
      } catch (orchErr) {
        const errText =
          orchErr instanceof Error
            ? orchErr.message
            : isRtl
              ? 'خطا در اجرای حالت تخصصی.'
              : 'Specialized orchestration mode failed.';
        const errMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: errText,
          isError: true,
          isStreaming: false,
          orchestrationData: streamedOrchestrationData,
        };
        if (canUpdateLiveView()) {
          setMessages((prev) =>
            prev.map((m) => (m.id === streamingMsgId ? errMsg : m))
          );
        }
      } finally {
        if (activeRequestAbortRef.current === requestAbortController) {
          activeRequestAbortRef.current = null;
        }
        if (canUpdateLiveView()) {
          setLoading(false);
        }
      }
      return;
    }

    // Streaming is patient by design: elapsed time never cancels a live request.
    // The controller is only aborted by the user's Stop action or connection teardown.
    let hasReceivedFirstDelta = false;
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

      const res = await fetchAiWithVercelFallback('/api/ai/chat', {
        method: 'POST',
        headers: requestHeaders,
        signal: requestAbortController.signal,
        body: JSON.stringify({
          prompt: rawPrompt,
          systemPrompt: composedSystemPrompt,
          history: historySnapshot,
          language,
          ...(selectedModel !== 'auto' ? { model: selectedModel } : {}),
          ...(isFastDirectRequest ? { fastDirect: true } : {}),
          pageContext: buildPageContext(),
          webScrape: useWebScrape,
          artifactMode: useArtifactMode,
          ...(useCuoptSkills.length > 0 ? { cuoptSkills: useCuoptSkills } : {}),
          ...(useDocumentFormat ? { documentFormat: useDocumentFormat } : {}),
          ...(isAcademicMode ? { academicConfig } : {}),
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
          diagnostic?: AiNetworkDiagnostic;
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
              phase === 'orchestrating' ||
              phase === 'synthesizing' ||
              phase === 'searching' ||
              phase === 'scraping' ||
              phase === 'answering'
            ) {
              setLoadingStep(phase);
              if (phase === 'refining' || phase === 'answering') {
                setOrchestratingSpecialists([]);
              }
            }
            if (Array.isArray(payload.specialists)) {
              setOrchestratingSpecialists(
                payload.specialists
                  .filter((s): s is string => typeof s === 'string')
                  .map((s) => s.split('/').pop() || s)
              );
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
          } else if (eventName === 'orchestration') {
            streamedOrchestrationData = payload as unknown as OrchestrationLiveState;
            upsertStreamingAssistantMessage({
              orchestrationData: streamedOrchestrationData,
            });
          } else if (eventName === 'media') {
            streamedWebMedia = payload as unknown as ChatWebMedia;
            upsertStreamingAssistantMessage({
              webMedia: streamedWebMedia,
            });
          } else if (eventName === 'delta') {
            const deltaText = typeof payload.text === 'string' ? payload.text : '';
            if (deltaText) {
              hasReceivedFirstDelta = true;
              setLoadingStep('answering');
              accumulatedText += deltaText;
              upsertStreamingAssistantMessage({
                text: accumulatedText,
                isStreaming: true,
              });
            }
          } else if (eventName === 'done') {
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
            const finalOrchestrationData =
              (payload.orchestrationData as OrchestrationLiveState | undefined) ??
              finalDebugMeta?.orchestrationData ??
              streamedOrchestrationData;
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
              ...(finalOrchestrationData ? { orchestrationData: finalOrchestrationData } : {}),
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
              diagnostic: createAiNetworkDiagnostic({
                ...(payload.diagnostic && typeof payload.diagnostic === 'object'
                  ? (payload.diagnostic as Partial<AiNetworkDiagnostic>)
                  : {}),
                internalModelId: typeof payload.diagnostic === 'object' && payload.diagnostic && 'internalModelId' in payload.diagnostic
                  ? String((payload.diagnostic as { internalModelId?: unknown }).internalModelId ?? resolvedChatModel)
                  : resolvedChatModel,
                provider: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.provider,
                apiKeySlot: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.apiKeySlot,
                endpoint: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.endpoint,
                stage: 'chat',
                failingLayer: 'upstream',
                error: payload.detail || payload.error,
              }),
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
          diagnostic?: AiNetworkDiagnostic;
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
                ...(streamError.diagnostic ? { diagnostic: streamError.diagnostic } : {}),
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
        } else if (!receivedDone && !accumulatedText.trim() && !userAbortedAgentRef.current) {
          // SSE connection dropped before producing any text — retry once via standard JSON
          const fallbackHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          };
          if (originAuth.authToken) {
            fallbackHeaders.Authorization = `Bearer ${originAuth.authToken}`;
          } else {
            fallbackHeaders['X-Guest-Fingerprint'] = getOrComputeDeviceFingerprint();
          }
          const fallbackRes = await fetchAiWithVercelFallback('/api/ai/chat', {
            method: 'POST',
            headers: fallbackHeaders,
            signal: requestAbortController.signal,
            body: JSON.stringify({
              prompt: rawPrompt,
              history: historySnapshot,
              language,
              ...(selectedModel !== 'auto' ? { model: selectedModel } : {}),
              ...(isFastDirectRequest ? { fastDirect: true } : {}),
              pageContext: buildPageContext(),
              webScrape: useWebScrape,
              artifactMode: useArtifactMode,
              ...(useCuoptSkills.length > 0 ? { cuoptSkills: useCuoptSkills } : {}),
              ...(useDocumentFormat ? { documentFormat: useDocumentFormat } : {}),
              ...(isAcademicMode ? { academicConfig } : {}),
              stream: false,
              guestFingerprint: getOrComputeDeviceFingerprint(),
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
            diagnostic?: AiNetworkDiagnostic;
            orchestrationData?: OrchestrationLiveState;
            transcribedText?: string;
            webScrapeUsed?: boolean;
            webMedia?: ChatWebMedia;
          } | null;
          if (fallbackRes.ok && fallbackJson?.reply) {
            if (typeof fallbackJson.transcribedText === 'string') {
              applyTranscribedVoiceText(fallbackJson.transcribedText);
            }
            const recoveredOrch =
              fallbackJson.orchestrationData ??
              fallbackJson.debugMeta?.orchestrationData ??
              streamedOrchestrationData;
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
              ...(recoveredOrch ? { orchestrationData: recoveredOrch } : {}),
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
          diagnostic?: AiNetworkDiagnostic;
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
                diagnostic: dataJson?.diagnostic ?? createAiNetworkDiagnostic({
                  internalModelId: dataJson?.model || resolvedChatModel,
                  provider: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.provider,
                  apiKeySlot: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.apiKeySlot,
                  endpoint: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.endpoint,
                  stage: 'chat',
                  failingLayer: 'http',
                  httpStatus: res.status,
                  error: dataJson?.detail || dataJson?.error,
                }),
              },
            ]);
          }
        } else {
          if (typeof dataJson?.transcribedText === 'string') {
            applyTranscribedVoiceText(dataJson.transcribedText);
          }
          const assistantOrch =
            (dataJson as { orchestrationData?: OrchestrationLiveState } | null)?.orchestrationData ??
            dataJson?.debugMeta?.orchestrationData;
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
            ...(assistantOrch ? { orchestrationData: assistantOrch } : {}),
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
        if (userAbortedAgentRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamingMsgId
                ? {
                    ...m,
                    isStreaming: false,
                    orchestrationData: {
                      ...(m.orchestrationData ?? { mode: 'autonomous-agent' }),
                      mode: 'autonomous-agent',
                      agentStoppedByUser: true,
                      phaseLabelEn: 'Execution stopped by user',
                      phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
                    },
                  }
                : m
            )
          );
        } else {
          setMessages((prev) => {
            const filtered = prev.filter((m) => m.id !== streamingMsgId);
            return [
              ...filtered,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: isRtl
                  ? `ارتباط استریم با سرور قطع شد${hasReceivedFirstDelta ? ' پس از دریافت بخشی از پاسخ' : ''}. درخواست فقط با توقف دستی لغو می‌شود؛ اتصال را بررسی و دوباره تلاش کنید.`
                  : `The response connection was interrupted${hasReceivedFirstDelta ? ' after partial output' : ''}. Requests are cancelled only by manual stop; check the connection and retry.`,
                isError: true,
                diagnostic: createAiNetworkDiagnostic({
                  internalModelId: resolvedChatModel,
                  provider: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.provider,
                  apiKeySlot: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.apiKeySlot,
                  endpoint: CHAT_MODEL_CATALOG.find((model) => model.id === resolvedChatModel)?.endpoint,
                  stage: 'stream',
                  failingLayer: 'connection',
                  error: 'Client response stream disconnected before completion',
                }),
              },
            ];
          });
        }
      }
    } finally {
      activeRequestAbortRef.current = null;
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
    const rawText = (textToSend ?? input).trim();

    // Deterministic zero-token `/crawl <url> --depth=2 --max=15 --strategy=relevance`
    if (/^\/crawl(?:\s|$)/i.test(rawText)) {
      const parsedCrawl = parseCrawlCommandArgs(rawText);
      setToolsMenuOpen(false);
      setSpiderPopoverOpen(false);
      if (parsedCrawl?.seedUrl) {
        if (!textToSend) setInput('');
        startSpiderCrawl(parsedCrawl as SpiderCrawlOptions);
      } else {
        setSpiderPopoverOpen(true);
      }
      return;
    }

    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    const attachmentsToSend = textToSend ? [] : pendingAttachments;
    if ((!rawText && attachmentsToSend.length === 0) || loading) return;

    setToolsMenuOpen(false);
    setSpiderPopoverOpen(false);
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

  // Respect admin position choice ('left' | 'right' | 'auto') while keeping clear of 3D HUD & D-pad
  const posChoice = siteSettings.aiWidgetPosition || 'auto';
  const launcherPosClass =
    posChoice === 'left'
      ? viewMode === '3D' && freeOrbit
        ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
        : viewMode === '3D'
          ? 'bottom-[4.5rem] left-3.5 xl:bottom-5 xl:left-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] left-3.5 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-[4.5rem] right-3.5 xl:bottom-5 xl:right-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] right-3.5 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? freeOrbit
            ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
            : 'bottom-[4.5rem] end-3.5 xl:bottom-5 xl:left-5 xl:right-auto'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] end-3.5 sm:bottom-5 sm:end-5';

  // In 3D view on mobile/tablet (< xl), the top HUD bar already provides a dedicated Sparkles AI button
  // when aiShowInNavbar is enabled; hide the redundant floating launcher there so it never collides with
  // the bottom 3D HUD capsules or mobile details panel.
  const launcherVisibilityClass =
    viewMode === '3D'
      ? siteSettings.aiShowInNavbar
        ? 'hidden xl:inline-flex'
        : panelOpen
          ? 'hidden md:inline-flex'
          : 'inline-flex'
      : 'inline-flex';

  const dialogPosClass =
    posChoice === 'left'
      ? viewMode === '3D'
        ? 'md:bottom-16 md:left-5'
        : 'md:bottom-5 md:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'md:bottom-16 md:right-5'
          : 'md:bottom-5 md:right-5'
        : viewMode === '3D'
          ? 'md:bottom-16 md:left-5'
          : 'md:bottom-5 md:end-5';

  const dialogAnchoredLeft =
    posChoice === 'left' || (posChoice === 'auto' && (viewMode === '3D' || isRtl));

  const clampDialogSize = (width: number, height: number) => {
    const maxWidth = Math.max(320, Math.min(960, window.innerWidth - 32));
    const maxHeight = Math.max(320, window.innerHeight - 32);
    return {
      width: Math.round(Math.min(maxWidth, Math.max(320, width))),
      height: Math.round(Math.min(maxHeight, Math.max(Math.min(360, maxHeight), height))),
    };
  };

  const handleChatResizePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (isMaximized || !isDesktopViewport || event.button !== 0) return;
    const bounds = chatDialogRef.current?.getBoundingClientRect();
    if (!bounds) return;

    event.preventDefault();
    event.currentTarget.focus();
    resizeWasDraggedRef.current = false;
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const startWidth = bounds.width;
    const startHeight = bounds.height;
    let moved = false;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) moved = true;
      if (!moved) return;
      resizeWasDraggedRef.current = true;
      const widthDelta = dialogAnchoredLeft ? deltaX : -deltaX;
      setDialogSize(clampDialogSize(startWidth + widthDelta, startHeight - deltaY));
    };
    const finishResize = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
  };

  const handleChatResizeKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isMaximized || !isDesktopViewport) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const bounds = chatDialogRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const currentWidth = dialogSize?.width ?? bounds.width;
    const currentHeight = dialogSize?.height ?? bounds.height;
    const step = event.shiftKey ? 64 : 24;
    let width = currentWidth;
    let height = currentHeight;
    if (event.key === 'ArrowUp') height += step;
    if (event.key === 'ArrowDown') height -= step;
    if (event.key === 'ArrowRight') width += dialogAnchoredLeft ? step : -step;
    if (event.key === 'ArrowLeft') width += dialogAnchoredLeft ? -step : step;
    setDialogSize(clampDialogSize(width, height));
  };

  const activeOrchMeta = getOrchestrationModeUiMeta(activeModelMeta.id);
  const isFastDirectActive = selectedModel === DEFAULT_FAST_CHAT_MODEL_ID;
  const activeModelDisplayShortLabel = isFastDirectActive
    ? isRtl
      ? `حالت سریع · ${activeModelMeta.shortLabel}`
      : `Fast Direct · ${activeModelMeta.shortLabel}`
    : activeOrchMeta
      ? isRtl
        ? activeOrchMeta.shortLabelFa
        : activeOrchMeta.shortLabelEn
      : activeModelMeta.shortLabel;

  // Sculptural Low-Power OLED Obsidian shell (zero continuous blur/GPU overhead)
  const surfaceClass = 'magma-shell';

  const intentLabels = isRtl ? INTENT_LABELS_FA : INTENT_LABELS_EN;

  return (
    <>
      {!hideLauncher && !aiChatOpen && siteSettings.aiShowFloatingLauncher && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          title={assistantName}
          className={`magma-launcher-3d fixed z-30 ${launcherVisibilityClass} h-[34px] w-[34px] !min-h-0 items-center justify-center gap-2 rounded-full p-0 text-xs font-bold text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070A] lg:h-10 lg:w-auto lg:px-3 ${launcherPosClass}`}
        >
          <Brain className="h-4 w-4 shrink-0 text-[#FF5A36]" aria-hidden="true" />
          <span
            className={`hidden max-w-[160px] truncate lg:inline ${
              isRtl ? 'magma-display-fa text-[13px]' : 'magma-tech-en text-[13px]'
            }`}
          >
            {assistantName}
          </span>
        </button>
      )}

      {aiChatOpen && (
        <div
          ref={chatDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal={isMaximized ? 'true' : 'false'}
          aria-label={assistantName}
          data-testid="ai-assistant-dialog"
          dir={isRtl ? 'rtl' : 'ltr'}
          style={
            isMaximized
              ? undefined
              : dialogSize && isDesktopViewport
                ? {
                    width: `${dialogSize.width}px`,
                    height: `${dialogSize.height}px`,
                    maxWidth: 'calc(100vw - 2rem)',
                    maxHeight: 'calc(100dvh - 2rem)',
                  }
                : undefined
          }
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
          className={`fixed flex flex-col overflow-hidden bg-[#07070A] text-[#EAEAEE] transition-opacity duration-150 ${
            isMaximized
              ? 'inset-0 z-[70] h-[100dvh] w-screen rounded-none'
              : activeArtifact
                ? `inset-0 z-[70] h-[100dvh] w-screen rounded-none md:inset-auto md:z-40 ${viewMode === '3D' ? 'md:h-[min(640px,calc(100dvh-6.5rem))]' : 'md:h-[min(680px,calc(100dvh-4.5rem))]'} md:w-[min(960px,calc(100vw-2rem))] md:rounded-[22px] ${surfaceClass} ${dialogPosClass}`
                : `inset-0 z-[70] h-[100dvh] w-screen rounded-none md:inset-auto md:z-40 ${viewMode === '3D' ? 'md:h-[min(580px,calc(100dvh-7rem))]' : 'md:h-[min(610px,calc(100dvh-4.5rem))]'} md:w-[min(440px,calc(100vw-2rem))] md:rounded-[22px] ${surfaceClass} ${dialogPosClass}`
          }`}
        >
          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#FF5A36]/75 bg-[#07070A]/95 text-[#F4F4F7]">
              <Upload className="h-8 w-8 text-[#FF5A36]" />
              <p className="magma-display-fa text-sm font-bold">
                {isRtl
                  ? 'عکس یا فایل متنی را اینجا رها کنید'
                  : 'Drop an image or text file here'}
              </p>
              <p className="magma-mono text-[11px] text-[#8E8E9E]">
                PNG, JPG, WEBP, GIF, TXT, MD, JSON, CODE
              </p>
            </div>
          )}
          {/* Compact Floating 3D Header */}
          <div className="magma-header-bar relative flex shrink-0 items-center justify-between gap-2 px-3.5 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 md:px-4 md:py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="magma-key-indented group flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-[#121218] transition-transform duration-150 hover:scale-[1.04]">
                <Brain className="h-4 w-4 text-[#FF5A36]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p
                    className={`truncate font-bold text-[#F6F6F9] ${
                      isRtl ? 'magma-display-fa text-[14.5px] leading-tight' : 'magma-tech-en text-[14px] leading-tight'
                    }`}
                  >
                    {assistantName}
                  </p>
                  <span
                    data-testid="magma-eco-status"
                    className="magma-eco-badge inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                    <span className="whitespace-nowrap sm:hidden">
                      {isRtl ? 'کم‌مصرف' : 'Eco'}
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">
                      {isRtl ? 'کم‌مصرف • Eco-Mode' : 'Eco-Mode'}
                    </span>
                  </span>
                </div>
                <div ref={modelMenuRef} className="relative mt-1">
                  <button
                    type="button"
                    data-testid="ai-header-model-btn"
                    disabled={loading}
                    onClick={() => setModelMenuOpen((prev) => !prev)}
                    aria-expanded={modelMenuOpen}
                    aria-label={isRtl ? 'انتخاب مدل هوش مصنوعی' : 'Select AI model'}
                    className="magma-pill-3d inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium disabled:opacity-50"
                  >
                    {isFastDirectActive ? (
                      <Zap className="h-3 w-3 shrink-0 text-[#FF5A36]" />
                    ) : activeOrchMeta ? (
                      <OrchestrationModeIcon
                        iconKey={activeOrchMeta.iconKey}
                        className="h-3 w-3 shrink-0 text-[#FF5A36]"
                      />
                    ) : (
                      <Cpu className="h-3 w-3 shrink-0 text-[#FF5A36]" />
                    )}
                    <span
                      dir={isRtl && (isFastDirectActive || Boolean(activeOrchMeta)) ? 'rtl' : 'ltr'}
                      className={`truncate ${isFastDirectActive || activeOrchMeta ? '' : 'magma-tech-en font-semibold'}`}
                    >
                      {selectedModel === 'auto'
                        ? `Auto · ${activeModelDisplayShortLabel}`
                        : activeModelDisplayShortLabel}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 text-[#9C9CAA] transition-transform duration-150 ${
                        modelMenuOpen ? 'rotate-180 text-[#FF5A36]' : ''
                      }`}
                    />
                  </button>

                  {modelMenuOpen && (
                    <div
                      dir={isRtl ? 'rtl' : 'ltr'}
                      data-testid="ai-header-model-menu"
                      style={{
                        maxHeight: isMaximized ? 'min(66dvh, 520px)' : 'min(58dvh, 420px)',
                        overflowY: 'auto',
                        WebkitOverflowScrolling: 'touch',
                      }}
                      className={`magma-popover fixed inset-x-3 top-[calc(env(safe-area-inset-top)_+_4.6rem)] z-50 mx-auto w-auto max-w-md overflow-y-auto overscroll-contain rounded-2xl p-2.5 pb-4 md:absolute md:inset-x-auto md:top-full md:mt-2 md:w-[23rem] md:max-w-none md:mx-0 ${
                        isRtl ? 'md:left-auto md:right-0' : 'md:right-auto md:left-0'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/[0.06] px-2 pb-2">
                        <span className="magma-display-fa text-[11px] font-bold text-[#EAEAEE]">
                          {isRtl ? 'انتخاب مدل و حالت هوش مصنوعی' : 'Model & Orchestration'}
                        </span>
                        <span className="magma-eco-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                          <span>{isRtl ? 'کم‌مصرف • Eco' : 'Eco Battery'}</span>
                        </span>
                      </div>

                      <div className="mb-2 rounded-xl border border-white/[0.06] bg-[#08080B] p-2">
                        <p className="mb-1.5 px-1 text-[10px] font-medium text-[#8E8E9E]">
                          {isRtl ? 'سبک گفتگو' : 'Chat style'}
                        </p>
                        <ExtensionToolsBar isRtl={isRtl} variant="modes" preferences={extensionPreferences} onPreferencesChange={syncExtensionPreferences} />
                      </div>

                      {/* Fast Direct Default Mode */}
                      <div className="mb-2">
                        <button
                          type="button"
                          aria-pressed={isFastDirectActive}
                          data-testid="ai-model-option-fast-direct"
                          onClick={() => handleSelectChatModel(DEFAULT_FAST_CHAT_MODEL_ID)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors ${
                            isFastDirectActive
                              ? 'magma-surface-raised border-[#FF5A36]/60 bg-[#171316] text-[#F5F5F8]'
                              : 'magma-surface-raised text-[#EAEAEE]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Zap className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
                              <span className="truncate text-xs font-bold text-[#F4F4F7]">
                                {isRtl ? 'حالت سریع (پاسخ مستقیم)' : 'Fast Direct Mode'}
                              </span>
                              <span className="magma-eco-badge shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold">
                                {isRtl ? 'پیش‌فرض' : 'Default'}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-[#9C9CAA]">
                              {isRtl
                                ? 'پاسخ‌دهی فوری و مستقیم بدون تاخیر ارکستراسیون چندمرحله‌ای'
                                : 'Instant direct answers with zero multi-stage orchestrator overhead'}
                            </p>
                          </div>
                          {isFastDirectActive && (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
                              <Check className="h-3 w-3 stroke-[2.5]" />
                            </span>
                          )}
                        </button>
                      </div>

                      <div className="px-2 py-1 text-[10px] font-semibold text-[#8E8E9E]">
                        {isRtl ? 'حالت‌های ارکستراسیون چندمدله' : 'Multi-Agent Orchestration Modes'}
                      </div>
                      <FeaturedOrchestrationModeGrid
                        selectedModel={selectedModel}
                        isRtl={isRtl}
                        actorTier={spiderActor.tier}
                        onSelect={handleSelectChatModel}
                        onLockedSelect={() => {
                          setModelMenuOpen(false);
                          openGuestAuthModal();
                        }}
                      />

                      <div className="mt-2 border-t border-white/[0.06] px-2 pt-2.5 pb-1.5 text-[10px] font-semibold text-[#8E8E9E]">
                        {isRtl ? 'مدل‌های تکی مستقیم' : 'Direct Individual Models'}
                      </div>
                      <div className="space-y-1.5 p-0.5">
                        {CHAT_MODEL_CATALOG.filter((m) => !isAnyOrchestrationMode(m.id)).map((m) => {
                          const active = selectedModel === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`ai-model-option-${m.id}`}
                              onClick={() => handleSelectChatModel(m.id)}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start ${
                                active
                                  ? 'magma-surface-raised border-[#FF5A36]/55 bg-[#171316] text-[#F5F5F8]'
                                  : 'magma-surface-raised text-[#EAEAEE]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span dir="ltr" className="magma-tech-en truncate text-xs font-semibold text-[#F4F4F7]">
                                    {m.label}
                                  </span>
                                  <span
                                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
                                      m.provider === 'nvidia'
                                        ? 'magma-eco-badge'
                                        : 'border border-white/[0.08] bg-white/[0.04] text-[#B8B8C6]'
                                    }`}
                                  >
                                    {isRtl ? m.badgeFa : m.badgeEn}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[10px] text-[#9C9CAA]">
                                  {isRtl ? m.descFa : m.descEn}
                                </p>
                              </div>
                              {active && (
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={selectedModel === 'auto'}
                          onClick={() => handleSelectChatModel('auto')}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start ${
                            selectedModel === 'auto'
                              ? 'magma-surface-raised border-[#FF5A36]/55 bg-[#171316] text-[#F5F5F8]'
                              : 'magma-surface-raised text-[#EAEAEE]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                              {isRtl ? 'پیش‌فرض تنظیمات سایت (Auto)' : 'Auto (Site Default)'}
                            </p>
                            <p className="magma-mono truncate text-[10px] text-[#8E8E9E]">
                              {siteSettings.aiModel}
                            </p>
                          </div>
                          {selectedModel === 'auto' && (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
                              <Check className="h-3 w-3 stroke-[2.5]" />
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Indented circular 3D utility keys */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHistoryDrawerOpen(!historyDrawerOpen)}
                aria-label={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
                title={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
                className={`magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full ${
                  historyDrawerOpen
                    ? 'border-[#FF5A36]/55 text-[#FF5A36]'
                    : ''
                }`}
              >
                <History className="h-3.5 w-3.5" />
              </button>
              {!isMaximized && isDesktopViewport && (
                <button
                  type="button"
                  data-testid="ai-assistant-resize"
                  onPointerDown={handleChatResizePointerDown}
                  onKeyDown={handleChatResizeKeyDown}
                  onClick={() => {
                    if (resizeWasDraggedRef.current) {
                      resizeWasDraggedRef.current = false;
                      return;
                    }
                    setDialogSize(null);
                  }}
                  aria-label={isRtl ? 'تغییر اندازه پنجره چت؛ با فلش‌ها تغییر دهید و برای بازنشانی کلیک کنید' : 'Resize chat window; use arrow keys to adjust or click to reset'}
                  title={isRtl ? 'برای تغییر اندازه بکشید · کلیدهای جهت‌دار یا کلیک برای بازنشانی' : 'Drag to resize · use arrow keys or click to reset'}
                  className={`magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] ${dialogAnchoredLeft ? 'cursor-nesw-resize' : 'cursor-nwse-resize'}`}
                >
                  <Grip className="h-3.5 w-3.5" />
                </button>
              )}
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
                className="magma-key-indented hidden h-8 w-8 items-center justify-center rounded-full md:inline-flex"
              >
                {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  aria-label={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  title={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  className="magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseChat}
                data-testid="ai-assistant-close"
                aria-label={isRtl ? 'بستن چت‌بات' : 'Close assistant'}
                className="magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Main Body with History Sidebar / Drawer & Chat Stream */}
          <div dir="rtl" className="relative flex flex-1 overflow-hidden">
            {/* Backdrop overlay for smooth slide-over drawer in normal mode or mobile (no GPU blur) */}
            <div
              aria-hidden={!historyDrawerOpen}
              onClick={() => setHistoryDrawerOpen(false)}
              className={`absolute inset-0 z-[55] bg-black/70 transition-opacity duration-200 ${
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
              className={`flex shrink-0 flex-col bg-[#0B0B0F] ${
                isRtl ? 'text-right' : 'text-left'
              } transition-all duration-200 ease-out ${
                isMaximized
                  ? historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-white/[0.08] opacity-100 shadow-2xl md:relative md:inset-auto md:z-20 md:w-72 md:translate-x-0 md:shadow-none'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-transparent opacity-0 md:relative md:inset-auto md:w-0 md:translate-x-0 md:overflow-hidden md:border-l-0'
                  : historyDrawerOpen
                    ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-white/[0.08] opacity-100 shadow-2xl'
                    : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-white/[0.08] opacity-0'
              }`}
            >
              <div className="magma-header-bar flex w-72 shrink-0 items-center justify-between px-4 py-3">
                <span className="magma-display-fa flex items-center gap-2 text-xs font-bold text-[#F4F4F7]">
                  <Clock className="h-4 w-4 text-[#FF5A36]" />
                  {isRtl ? 'تاریخچه گفتگوها' : 'Chat History'}
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  aria-label={isRtl ? 'بستن تاریخچه' : 'Close history'}
                  className="magma-key-indented inline-flex h-7 w-7 items-center justify-center rounded-full"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="w-72 shrink-0 border-b border-white/[0.06] p-3">
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="magma-send-3d inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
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
                    <p className="py-6 text-center text-xs text-[#8E8E9E]">
                      {isRtl ? 'هیچ گفتگویی ذخیره نشده است.' : 'No saved conversations yet.'}
                    </p>
                  ) : (
                    sessions.map((s) => (
                      <div key={s.id} className="group flex items-stretch gap-1.5 rounded-xl">
                        <button
                          type="button"
                          aria-pressed={s.id === activeSessionId}
                          onClick={() => handleSelectSession(s.id)}
                          className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-start ${
                            s.id === activeSessionId
                              ? 'magma-surface-raised border-[#FF5A36]/50 font-medium text-[#F4F4F7]'
                              : 'border border-transparent text-[#B8B8C6] hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="block truncate text-xs font-medium text-[#EAEAEE]">
                            {s.title === 'گفتگوی جدید' && !isRtl ? 'New Chat' : s.title}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-[#8E8E9E]">
                            {isRtl
                              ? formatRelativeTimeFa(s.updatedAt)
                              : formatRelativeTimeEn(s.updatedAt)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          aria-label={isRtl ? `حذف گفتگوی ${s.title}` : `Delete conversation ${s.title}`}
                          title={isRtl ? 'حذف گفتگو' : 'Delete conversation'}
                          className="self-center rounded-lg p-1 text-[#8E8E9E] opacity-75 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )
                ) : (
                  <div className="magma-surface-sunken space-y-3 rounded-2xl p-4 text-center">
                    <Lock className="mx-auto h-7 w-7 text-[#FF5A36] opacity-90" />
                    <p className="text-xs leading-relaxed text-[#B8B8C6]">
                      {isRtl
                        ? 'تاریخچه و حافظه چندگانه گفتگو مخصوص کاربران عضو است.'
                        : 'Saved chat history and unlimited sessions are available for signed-in users.'}
                    </p>
                    <button
                      type="button"
                      onClick={openGuestAuthModal}
                      className="magma-send-3d rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      {isRtl ? 'ورود / ثبت‌نام' : 'Sign In / Register'}
                    </button>
                  </div>
                )}
              </div>

              {isAuthenticated && sessions.length > 0 && (
                <div className="w-72 border-t border-white/[0.06] bg-[#09090D] p-3">
                  {confirmClearAll ? (
                    <div className="space-y-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-center">
                      <p className="text-[11px] font-medium text-rose-200">
                        {isRtl
                          ? 'همه گفتگوهای ذخیره‌شده پاک شوند؟'
                          : 'Delete all saved conversations?'}
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleClearAllHistory}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500"
                        >
                          {isRtl ? 'تأیید و پاک‌سازی' : 'Confirm Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-[#EAEAEE] transition-colors hover:bg-white/20"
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
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#07070A] md:min-w-[320px]"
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
                <OfflineStatusBar isRtl={isRtl} />
                {!isAuthenticated && (
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    data-testid="ai-guest-banner"
                    className={`magma-surface-sunken mx-3 mt-2 mb-1 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[10.5px] ${
                      guestLimitReached
                        ? 'border-rose-500/35 text-rose-200'
                        : 'text-[#A6A6B4]'
                    }`}
                  >
                    <span className="min-w-0 leading-snug sm:leading-relaxed">
                      <span className="sm:hidden">
                        {guestLimitReached
                          ? isRtl
                            ? 'سقف ۱ سوال رایگان تکمیل شد — برای چت نامحدود وارد شوید.'
                            : '1 free guest question used — sign in for unlimited chat.'
                          : isRtl
                            ? 'حالت مهمان (۱ سوال رایگان) · برای چت نامحدود وارد شوید.'
                            : 'Guest mode (1 free question) · Sign in for unlimited chat.'}
                      </span>
                      <span className="hidden sm:inline">
                        {guestLimitReached
                          ? isRtl
                            ? 'سقف ۱ سوال رایگان حالت مهمان تکمیل شد. برای استفاده نامحدود از هوش مصنوعی و ذخیره تاریخچه چت وارد حساب کاربری شوید.'
                            : 'Free guest limit reached (1 question). Sign in for unlimited AI chat and saved chat history.'
                          : isRtl
                            ? 'حالت مهمان (یک‌بارمصرف · ۱ سوال رایگان باقی‌مانده): گفتگو ذخیره نمی‌شود. برای پرسش نامحدود و حافظه چت وارد شوید.'
                            : 'Guest mode (ephemeral · 1 free question left): Chats are not saved. Sign in for unlimited questions and chat history.'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={openGuestAuthModal}
                      className="magma-pill-3d shrink-0 rounded-full border-[#FF5A36]/45 px-3 py-1 text-[10.5px] font-semibold text-[#F6F6F9]"
                    >
                      <span className="sm:hidden">{isRtl ? 'ورود' : 'Sign In'}</span>
                      <span className="hidden sm:inline">
                        {isRtl ? 'ورود / ثبت‌نام' : 'Sign In / Register'}
                      </span>
                    </button>
                  </div>
                )}

              {/* Spacious OLED Chat Thread */}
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
                className="min-h-[120px] min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain bg-[#07070A] px-4 py-4 text-xs"
              >
                {messages.map((m, idx) => {
                  const textToCheck = m.transcribedText || m.text || '';
                  const isMsgRTL = textToCheck ? /[\u0600-\u06FF]/.test(textToCheck) : isRtl;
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
                            style={{
                              direction: isMsgRTL ? 'rtl' : 'ltr',
                              textAlign: isMsgRTL ? 'right' : 'left',
                            }}
                            className={`group min-w-0 max-w-[90%] overflow-hidden [overflow-wrap:anywhere] rounded-[20px] px-4 py-3.5 ${
                              isMsgRTL ? 'text-right' : 'text-left'
                            } ${
                              m.role === 'user'
                                ? 'magma-user-bubble font-medium'
                                : m.isError
                                  ? 'border border-rose-500/40 bg-rose-950/35 text-rose-100'
                                  : 'magma-surface-sunken text-[#EAEAEE]'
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
                                  <p
                                    dir={isMsgRTL ? 'rtl' : 'ltr'}
                                    style={{
                                      direction: isMsgRTL ? 'rtl' : 'ltr',
                                      textAlign: isMsgRTL ? 'right' : 'left',
                                    }}
                                    className="whitespace-pre-wrap leading-relaxed font-sans [overflow-wrap:anywhere]"
                                  >
                                    {m.text}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div
                                dir={isMsgRTL ? 'rtl' : 'ltr'}
                                style={{
                                  direction: isMsgRTL ? 'rtl' : 'ltr',
                                  textAlign: isMsgRTL ? 'right' : 'left',
                                }}
                                className={`magma-body-fa min-w-0 max-w-full ${isMsgRTL ? 'text-right' : 'text-left'} text-[14px] leading-[1.75] text-[#EAEAEE] [overflow-wrap:anywhere]`}
                              >
                                {m.orchestrationData?.mode === 'symphony-orchestrator' && (
                                  <SymphonyOrchestrationView
                                    state={m.orchestrationData}
                                    isStreaming={m.isStreaming}
                                    isRtl={isRtl}
                                    onStopSymphony={
                                      m.isStreaming ? handleStopActiveOrchestration : undefined
                                    }
                                    onResumeCheckpoint={(jobId) => {
                                      const meta = orchestrationJobPromptsRef.current[jobId];
                                      if (!meta || loading) return;
                                      void executeChatRequest({
                                        rawPrompt: meta.prompt,
                                        baseMessages: messagesRef.current,
                                        userMsg: {
                                          id: `resume-${Date.now()}`,
                                          role: 'user',
                                          text: isRtl
                                            ? `ادامه سمفونی از نقطه ذخیره (${jobId})`
                                            : `Resume Symphony checkpoint (${jobId})`,
                                        },
                                        attachmentsToSend: [],
                                        resumeJobId: jobId,
                                        overrideMode: 'symphony-orchestrator',
                                      });
                                    }}
                                  />
                                )}
                                {m.orchestrationData?.mode === 'autonomous-agent' && (
                                  <AutonomousAgentChecklistView
                                    state={m.orchestrationData}
                                    isStreaming={m.isStreaming}
                                    isRtl={isRtl}
                                    onStopAgent={m.isStreaming ? handleStopAutonomousAgent : undefined}
                                    onResolveConfirmation={handleResolveAgentConfirmation}
                                    onResumeAgent={(jobId) => {
                                      const meta = orchestrationJobPromptsRef.current[jobId];
                                      if (!meta || loading) return;
                                      void executeChatRequest({
                                        rawPrompt: meta.prompt,
                                        baseMessages: messagesRef.current,
                                        userMsg: {
                                          id: `resume-${Date.now()}`,
                                          role: 'user',
                                          text: isRtl
                                            ? `ادامه ایجنت خودکار از نقطه ذخیره (${jobId})`
                                            : `Resume Autonomous Agent (${jobId})`,
                                        },
                                        attachmentsToSend: [],
                                        resumeJobId: jobId,
                                        overrideMode: 'autonomous-agent',
                                      });
                                    }}
                                  />
                                )}
                                {m.orchestrationData?.mode === 'academic-writer' && (
                                  <AcademicPaperProgressTracker
                                    state={m.orchestrationData}
                                    isStreaming={m.isStreaming}
                                    isRtl={isRtl}
                                    onStopPaper={
                                      m.isStreaming ? handleStopActiveOrchestration : undefined
                                    }
                                    onResumePaper={(jobId) => {
                                      const meta = orchestrationJobPromptsRef.current[jobId];
                                      if (!meta || loading) return;
                                      void executeChatRequest({
                                        rawPrompt: meta.prompt,
                                        baseMessages: messagesRef.current,
                                        userMsg: {
                                          id: `resume-${Date.now()}`,
                                          role: 'user',
                                          text: isRtl
                                            ? `ادامه نگارش مقاله از نقطه ذخیره (${jobId})`
                                            : `Resume Academic Paper (${jobId})`,
                                        },
                                        attachmentsToSend: [],
                                        resumeJobId: jobId,
                                        overrideMode: 'academic-writer',
                                      });
                                    }}
                                  />
                                )}
                                {m.text ? (() => {
                                  const docParsed = extractDocumentDeliverables(m.text, {
                                    isStreaming: Boolean(m.isStreaming),
                                    messageId: m.id,
                                  });
                                  const lastDocSeg =
                                    docParsed.segments[docParsed.segments.length - 1];
                                  return (
                                    <>
                                      {docParsed.segments.map((docSeg, docSegIdx) => {
                                        if (docSeg.kind === 'document') {
                                          return (
                                            <DocumentDeliverableCard
                                              key={docSeg.deliverable.id}
                                              deliverable={docSeg.deliverable}
                                              isRtl={isRtl}
                                            />
                                          );
                                        }
                                        const parsed = parseArtifactsFromMarkdown(docSeg.content, {
                                          isStreaming: Boolean(m.isStreaming),
                                          messageId: `${m.id}-seg${docSegIdx}`,
                                        });
                                        const isLastTextSeg = docSeg === lastDocSeg;
                                        const lastArtifactSeg =
                                          parsed.segments[parsed.segments.length - 1];
                                        return (
                                          <React.Fragment key={`${m.id}-docseg-${docSegIdx}`}>
                                            {parsed.segments.map((seg, segIdx) =>
                                              seg.kind === 'markdown' ? (
                                                <ReactMarkdown
                                                  key={`${m.id}-md-${docSegIdx}-${segIdx}`}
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
                                            {m.isStreaming &&
                                              isLastTextSeg &&
                                              lastArtifactSeg?.kind === 'markdown' && (
                                                <span
                                                  aria-hidden="true"
                                                  className="ms-1 inline-block h-3.5 w-1.5 rounded-xs bg-[#FF5A36] align-middle"
                                                />
                                              )}
                                          </React.Fragment>
                                        );
                                      })}
                                    </>
                                  );
                                })() : m.isStreaming ? (
                                  <span
                                    data-testid="ai-live-stage-indicator"
                                    className="inline-flex items-center gap-2 text-xs font-medium"
                                    style={{
                                      color:
                                        loadingStep === 'searching' || loadingStep === 'scraping'
                                          ? '#A7F3D0'
                                          : MAGMA_EMBER_ACCENT,
                                    }}
                                  >
                                    {loadingStep === 'searching' || loadingStep === 'scraping' ? (
                                      <Globe className="h-3.5 w-3.5 shrink-0" />
                                    ) : loadingStep === 'orchestrating' ||
                                      loadingStep === 'synthesizing' ? (
                                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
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
                                            ? 'در حال مهندسی و تحلیل سوال...'
                                            : 'Engineering & analyzing prompt...'
                                        : loadingStep === 'orchestrating'
                                          ? isRtl
                                            ? orchestratingSpecialists.length > 0
                                              ? `در حال مشورت هم‌زمان با مدل‌های متخصص (${orchestratingSpecialists.slice(0, 3).join('، ')})...`
                                              : 'در حال مشورت هم‌زمان با مدل‌های متخصص...'
                                            : orchestratingSpecialists.length > 0
                                              ? `Consulting specialist APIs (${orchestratingSpecialists.slice(0, 3).join(', ')})...`
                                              : 'Consulting specialist APIs in parallel...'
                                          : loadingStep === 'synthesizing'
                                            ? isRtl
                                              ? 'در حال جمع‌بندی نهایی پاسخ از خروجی مدل‌ها...'
                                              : 'Synthesizing final answer from specialist outputs...'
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
                                {!m.isStreaming &&
                                  !m.isError &&
                                  m.orchestrationData?.mode === 'academic-writer' &&
                                  m.text.trim().length > 0 && (
                                    <AcademicPaperActionBar
                                      markdownText={m.text}
                                      config={m.orchestrationData.academicConfig ?? academicConfig}
                                      bibtex={m.orchestrationData.bibtex}
                                      isRtl={isRtl}
                                      busyKey={exportingDocKey}
                                      messageId={m.id}
                                      onExportPdf={() =>
                                        void handleExportMessageAsDocument(m.id, 'pdf', m.text)
                                      }
                                      onExportDocx={() =>
                                        void handleExportMessageAsDocument(m.id, 'docx', m.text)
                                      }
                                    />
                                  )}
                                {!m.isStreaming &&
                                  !m.isError &&
                                  m.role === 'assistant' &&
                                  m.text &&
                                  (() => {
                                    const proposals = parseProposalBlocks(m.text);
                                    if (
                                      proposals.glossaryProposals.length === 0 &&
                                      proposals.adrProposals.length === 0
                                    ) {
                                      return null;
                                    }
                                    return (
                                      <div
                                        data-testid={`proposals-card-${m.id}`}
                                        className="magma-surface-raised mt-3 rounded-xl p-3 text-xs text-[#EAEAEE] space-y-2.5"
                                      >
                                        <div className="flex items-center justify-between border-b border-white/[0.08] pb-1.5 font-semibold text-[#F4F4F7]">
                                          <span className="flex items-center gap-1.5">
                                            <span className="inline-block h-2 w-2 rounded-full bg-[#FF5A36]" />
                                            {isRtl
                                              ? 'پیشنهادهای ثبت در زمینه پروژه (Living Context)'
                                              : 'Proposed Living Project Context'}
                                          </span>
                                          <span className="magma-mono text-[10px] text-[#8E8E9E]">
                                            {proposals.glossaryProposals.length + proposals.adrProposals.length}{' '}
                                            {isRtl ? 'مورد' : 'items'}
                                          </span>
                                        </div>

                                        {proposals.glossaryProposals.map((item, pIdx) => {
                                          const key = `glossary-${item.term}-${pIdx}`;
                                          const isAccepted = acceptedProposalKeys.has(key);
                                          return (
                                            <div
                                              key={key}
                                              className="flex items-start justify-between gap-3 rounded-lg border border-indigo-500/20 bg-indigo-900/30 p-2 text-[11px]"
                                            >
                                              <div className="flex-1 space-y-0.5 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                  <span className="rounded bg-indigo-500/30 px-1.5 py-0.2 text-[9px] font-mono text-indigo-200 uppercase">
                                                    Glossary
                                                  </span>
                                                  <strong className="text-white truncate">{item.term}</strong>
                                                </div>
                                                <p className="text-indigo-200/90 leading-relaxed text-[11px]">
                                                  {item.definition}
                                                </p>
                                                {item.category && (
                                                  <p className="text-[10px] text-indigo-300/60 italic">
                                                    {item.category}
                                                  </p>
                                                )}
                                              </div>
                                              <button
                                                type="button"
                                                disabled={isAccepted}
                                                onClick={() => {
                                                  projectContextStore.addGlossaryEntry(currentSessionId, {
                                                    term: item.term,
                                                    definition: item.definition,
                                                    category: item.category,
                                                  });
                                                  setAcceptedProposalKeys((prev) => new Set([...prev, key]));
                                                  refreshProjectContext();
                                                }}
                                                className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                                                  isAccepted
                                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                                                }`}
                                              >
                                                {isAccepted
                                                  ? isRtl
                                                    ? '✓ ذخیره شد'
                                                    : '✓ Saved'
                                                  : isRtl
                                                    ? 'تأیید و ذخیره'
                                                    : 'Accept & Save'}
                                              </button>
                                            </div>
                                          );
                                        })}

                                        {proposals.adrProposals.map((adr, pIdx) => {
                                          const key = `adr-${adr.title}-${pIdx}`;
                                          const isAccepted = acceptedProposalKeys.has(key);
                                          return (
                                            <div
                                              key={key}
                                              className="flex items-start justify-between gap-3 rounded-lg border border-indigo-500/20 bg-indigo-900/30 p-2 text-[11px]"
                                            >
                                              <div className="flex-1 space-y-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                  <span className="rounded bg-purple-500/30 px-1.5 py-0.2 text-[9px] font-mono text-purple-200 uppercase">
                                                    ADR
                                                  </span>
                                                  <strong className="text-white truncate">{adr.title}</strong>
                                                </div>
                                                <p className="text-indigo-200/90 leading-relaxed text-[11px]">
                                                  <span className="text-indigo-300/70 font-semibold">
                                                    {isRtl ? 'تصمیم:' : 'Decision:'}{' '}
                                                  </span>
                                                  {adr.decision}
                                                </p>
                                                {adr.context && (
                                                  <p className="text-[10px] text-indigo-300/60 leading-tight">
                                                    <span className="font-semibold">{isRtl ? 'زمینه:' : 'Context:'} </span>
                                                    {adr.context}
                                                  </p>
                                                )}
                                                {adr.consequences && (
                                                  <p className="text-[10px] text-indigo-300/60 leading-tight">
                                                    <span className="font-semibold">{isRtl ? 'پیامدها:' : 'Consequences:'} </span>
                                                    {adr.consequences}
                                                  </p>
                                                )}
                                              </div>
                                              <button
                                                type="button"
                                                disabled={isAccepted}
                                                onClick={() => {
                                                  projectContextStore.addAdrEntry(currentSessionId, {
                                                    title: adr.title,
                                                    context: adr.context,
                                                    decision: adr.decision,
                                                    consequences: adr.consequences,
                                                    status: adr.status ?? 'accepted',
                                                  });
                                                  setAcceptedProposalKeys((prev) => new Set([...prev, key]));
                                                  refreshProjectContext();
                                                }}
                                                className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                                                  isAccepted
                                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                                                }`}
                                              >
                                                {isAccepted
                                                  ? isRtl
                                                    ? '✓ ذخیره شد'
                                                    : '✓ Saved'
                                                  : isRtl
                                                    ? 'تأیید و ذخیره'
                                                    : 'Accept & Save'}
                                              </button>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    );
                                  })()}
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
                            {m.role === 'assistant' && m.isError && m.diagnostic && (
                              <details className="mt-2 rounded-md border border-rose-500/25 bg-black/20 p-2 text-[10px] text-rose-100" dir="ltr">
                                <summary className="cursor-pointer font-semibold">AI request diagnostics</summary>
                                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 font-mono">
                                  <dt>model</dt><dd className="break-all">{m.diagnostic.internalModelId}</dd>
                                  <dt>provider / slot</dt><dd className="break-all">{m.diagnostic.provider} / {m.diagnostic.apiKeySlot}</dd>
                                  <dt>endpoint</dt><dd className="break-all">{m.diagnostic.endpoint}</dd>
                                  <dt>stage / layer</dt><dd>{m.diagnostic.stage} / {m.diagnostic.failingLayer}</dd>
                                  <dt>HTTP / elapsed</dt><dd>{m.diagnostic.httpStatus ?? '—'} / {m.diagnostic.elapsedSeconds.toFixed(2)}s</dd>
                                  <dt>fallback</dt><dd>{m.diagnostic.fallbackUsed ? 'used' : 'not used'}</dd>
                                  <dt>upstream</dt><dd className="break-words">{m.diagnostic.upstreamError}</dd>
                                </dl>
                              </details>
                            )}

                            {m.role === 'assistant' && m.id !== 'welcome' && !m.isError && !m.isStreaming && m.text.trim().length > 0 && (() => {
                              const tables = extractMarkdownTables(m.text);
                              const jsonBlocks = extractJsonBlocks(m.text);
                              const isAcademicPaperMsg =
                                m.orchestrationData?.mode === 'academic-writer';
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
                                    {(
                                      [
                                        {
                                          format: 'pdf' as const,
                                          label: 'PDF',
                                          testId: 'ai-export-pdf-btn',
                                          colorClass: 'text-rose-300 hover:border-rose-400/60',
                                          ariaFa: 'دانلود پاسخ به صورت PDF',
                                          ariaEn: 'Export response as PDF',
                                        },
                                        {
                                          format: 'docx' as const,
                                          label: 'Word',
                                          testId: 'ai-export-docx-btn',
                                          colorClass: 'text-sky-300 hover:border-sky-400/60',
                                          ariaFa: 'دانلود پاسخ به صورت Word (DOCX)',
                                          ariaEn: 'Export response as Word (DOCX)',
                                        },
                                        {
                                          format: 'pptx' as const,
                                          label: 'PPT',
                                          testId: 'ai-export-pptx-btn',
                                          colorClass: 'text-amber-300 hover:border-amber-400/60',
                                          ariaFa: 'دانلود پاسخ به صورت PowerPoint (PPTX)',
                                          ariaEn: 'Export response as PowerPoint (PPTX)',
                                        },
                                      ] as const
                                    )
                                      .filter(
                                        (btn) =>
                                          !isAcademicPaperMsg || btn.format === 'pptx'
                                      )
                                      .map((btn) => {
                                      const busy = exportingDocKey === `${m.id}:${btn.format}`;
                                      return (
                                        <button
                                          key={btn.format}
                                          type="button"
                                          data-testid={btn.testId}
                                          disabled={exportingDocKey !== null}
                                          onClick={() =>
                                            void handleExportMessageAsDocument(
                                              m.id,
                                              btn.format,
                                              m.text
                                            )
                                          }
                                          aria-label={isRtl ? btn.ariaFa : btn.ariaEn}
                                          className={`inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 transition-colors hover:bg-[#282C34] disabled:opacity-45 ${btn.colorClass}`}
                                        >
                                          {busy ? (
                                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                          ) : (
                                            <Download className="h-2.5 w-2.5" />
                                          )}
                                          <span>{btn.label}</span>
                                        </button>
                                      );
                                    })}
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
                          {m.id !== 'welcome' && !m.isStreaming && !m.isError && m.text.trim().length > 0 && (
                              <MessageActionToolbar
                                messageId={m.id}
                                text={m.text}
                                role={m.role}
                                isRtl={isRtl}
                                isDeterministic={Boolean(m.intent === 'exact_match')}
                                crawledPagesCount={m.webMedia ? m.webMedia.sources?.length : undefined}
                                onCopy={() => handleCopy(m.id, m.text)}
                                onRegenerate={m.role === 'assistant' ? () => void handleRetryErrorMessage(idx) : undefined}
                                onOpenCanvas={m.role === 'assistant' ? () => {
                                  setCanvasContent(m.text);
                                  setCanvasOpen(true);
                                } : undefined}
                              />
                            )}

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
                      className="magma-surface-sunken inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-medium"
                      style={{
                        color:
                          loadingStep === 'searching' || loadingStep === 'scraping'
                            ? '#A7F3D0'
                            : MAGMA_EMBER_ACCENT,
                      }}
                    >
                      {loadingStep === 'searching' || loadingStep === 'scraping' ? (
                        <Globe className="h-3.5 w-3.5" />
                      ) : loadingStep === 'orchestrating' || loadingStep === 'synthesizing' ? (
                        <Sparkles className="h-3.5 w-3.5" />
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
                              ? 'در حال مهندسی و بهینه‌سازی سوال...'
                              : 'Engineering and refining prompt...'
                          : loadingStep === 'orchestrating'
                            ? isRtl
                              ? orchestratingSpecialists.length > 0
                                ? `در حال مشورت هم‌زمان با مدل‌های متخصص (${orchestratingSpecialists.slice(0, 3).join('، ')})...`
                                : 'در حال ارسال هوشمند به APIهای متخصص...'
                              : orchestratingSpecialists.length > 0
                                ? `Consulting specialist APIs (${orchestratingSpecialists.slice(0, 3).join(', ')})...`
                                : 'Dispatching to specialist APIs in parallel...'
                            : loadingStep === 'synthesizing'
                              ? isRtl
                                ? 'در حال جمع‌بندی نهایی پاسخ از خروجی مدل‌ها...'
                                : 'Synthesizing final answer from specialist outputs...'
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

              {/* Tactile Quiet Suggestion Chips (horizontally scrolling above the Floating 3D Input Dock) */}
              {siteSettings.aiShowStarterPrompts &&
                !guestLimitReached &&
                messages.length === 1 &&
                !input.trim() &&
                starterPrompts.length > 0 &&
                !loading && (
                  <div
                    data-allow-scroll="true"
                    data-testid="magma-starter-chips"
                    style={{
                      maskImage: isRtl
                        ? 'linear-gradient(to left, #000 0%, #000 90%, transparent 100%)'
                        : 'linear-gradient(to right, #000 0%, #000 90%, transparent 100%)',
                    }}
                    className="flex shrink-0 flex-nowrap gap-2 overflow-x-auto scrollbar-none [touch-action:pan-x] bg-[#07070A] px-3.5 pt-1 pb-2"
                  >
                    {starterPrompts.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        className="magma-chip-3d shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-start text-[11.5px] leading-snug font-medium"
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

              {(webScrapeEnabled || artifactModeEnabled || documentFormat || activeCuoptSkills.length > 0 || inspectRefinedPrompt || activeSkill || autoDisciplinesEnabled || extensionPreferences.tutorModeEnabled || extensionPreferences.practiceModeEnabled || extensionPreferences.citationVerifierEnabled || extensionPreferences.activeAssistantId || (projectContextData.enabled && projectContextData.glossary.length + projectContextData.adrs.length > 0)) && (
                <div dir={isRtl ? 'rtl' : 'ltr'} style={{ maskImage: isRtl ? 'linear-gradient(to left, #000 0%, #000 90%, transparent 100%)' : 'linear-gradient(to right, #000 0%, #000 90%, transparent 100%)' }} className="mx-3.5 mb-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none [&>button]:shrink-0" data-testid="ai-active-tools">
                  {webScrapeEnabled && (
                    <button type="button" onClick={() => setWebScrapeEnabled(false)} aria-label={isRtl ? 'خاموش کردن جستجوی وب' : 'Turn off web search'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Globe className="h-3 w-3 text-[#FF5A36]" /><span>Web</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {artifactModeEnabled && (
                    <button type="button" onClick={() => setArtifactModeEnabled(false)} aria-label={isRtl ? 'خاموش کردن آرتیفکت' : 'Turn off artifacts'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Layers className="h-3 w-3 text-[#FF5A36]" /><span>Artifacts</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {documentFormat && (
                    <button type="button" onClick={() => setDocumentFormat(null)} aria-label={isRtl ? 'خاموش کردن تولید فایل' : 'Turn off document generation'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <FileText className="h-3 w-3 text-[#FF5A36]" /><span className="magma-mono">{documentFormat.toUpperCase()}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {activeCuoptSkills.length > 0 && (
                    <button type="button" onClick={() => setActiveCuoptSkills([])} aria-label={isRtl ? 'پاک کردن مهارت‌های cuOpt' : 'Clear cuOpt skills'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Cpu className="h-3 w-3 text-[#22C55E]" /><span className="magma-mono">cuOpt {activeCuoptSkills.length}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {inspectRefinedPrompt && (
                    <button type="button" onClick={() => setInspectRefinedPrompt(false)} aria-label={isRtl ? 'خاموش کردن دیباگ' : 'Turn off prompt inspector'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Settings className="h-3 w-3 text-[#FF5A36]" /><span>Debug</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {activeSkill && (
                    <button type="button" onClick={() => setActiveSkill(null)} aria-label={isRtl ? 'خروج از مهارت فعال' : 'Exit active skill'} className="magma-pill-3d inline-flex max-w-[150px] items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Sparkles className="h-3 w-3 shrink-0 text-[#FF5A36]" /><span className="truncate">{'command' in activeSkill && activeSkill.command ? activeSkill.command : (isRtl ? 'مهارت فعال' : 'Active skill')}</span><X className="h-2.5 w-2.5 shrink-0 text-[#8E8E9E]" />
                    </button>
                  )}
                  {autoDisciplinesEnabled && (
                    <button type="button" onClick={toggleAutoDisciplines} aria-label={isRtl ? 'خاموش کردن انضباط خودکار' : 'Turn off auto disciplines'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Cpu className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'انضباط خودکار' : 'Auto-discipline'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {projectContextData.enabled && projectContextData.glossary.length + projectContextData.adrs.length > 0 && (
                    <button type="button" onClick={() => { projectContextStore.toggleEnabled(currentSessionId, false); refreshProjectContext(); }} aria-label={isRtl ? 'خاموش کردن زمینه پروژه' : 'Turn off project context'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <FileText className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'زمینه' : 'Context'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {extensionPreferences.activeAssistantId && (
                    <button type="button" onClick={() => updateExtensionPreferences({ activeAssistantId: null })} aria-label={isRtl ? 'حذف دستیار انتخاب‌شده' : 'Clear selected assistant'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Bot className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'دستیار سفارشی' : 'Custom assistant'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {extensionPreferences.tutorModeEnabled && (
                    <button type="button" onClick={() => updateExtensionPreferences({ tutorModeEnabled: false })} aria-label={isRtl ? 'خاموش کردن حالت تدریس' : 'Turn off tutor mode'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <GraduationCap className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'تدریس' : 'Tutor'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {extensionPreferences.practiceModeEnabled && (
                    <button type="button" onClick={() => updateExtensionPreferences({ practiceModeEnabled: false })} aria-label={isRtl ? 'خاموش کردن حالت تمرین' : 'Turn off practice mode'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <BookOpen className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'تمرین' : 'Practice'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                  {extensionPreferences.citationVerifierEnabled && (
                    <button type="button" onClick={() => updateExtensionPreferences({ citationVerifierEnabled: false })} aria-label={isRtl ? 'خاموش کردن بررسی ارجاعات' : 'Turn off citation checks'} className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]">
                      <Link className="h-3 w-3 text-[#FF5A36]" /><span>{isRtl ? 'ارجاع' : 'Citations'}</span><X className="h-2.5 w-2.5 text-[#8E8E9E]" />
                    </button>
                  )}
                </div>
              )}

              {!guestLimitReached &&
                isAcademicWriterModel(
                  selectedModel === 'auto' ? siteSettings.aiModel : selectedModel
                ) && (
                  <AcademicConfigBar
                    config={academicConfig}
                    isRtl={isRtl}
                    disabled={loading}
                    onChange={setAcademicConfig}
                  />
                )}

              {spiderProgress && (
                <SpiderCrawlPanel
                  progress={spiderProgress}
                  isRtl={isRtl}
                  onPause={() => spiderControllerRef.current?.pause()}
                  onResume={() => spiderControllerRef.current?.resume()}
                  onStop={() => spiderControllerRef.current?.stop()}
                  onDismiss={() => {
                    spiderControllerRef.current?.stop();
                    spiderControllerRef.current = null;
                    setSpiderProgress(null);
                  }}
                  onOpenAuth={() => openGuestAuthModal()}
                  onSynthesizeWithAi={(prog) => {
                    const contextBody =
                      prog.compressedContext?.markdownContext ||
                      prog.pages
                        .filter((p) => p.status === 'crawled')
                        .map((p) => `## ${p.title}\nSource: ${p.canonicalUrl}\n${p.markdown}`)
                        .join('\n\n')
                        .slice(0, 12_000);
                    if (!contextBody.trim()) return;
                    const safeBlock = wrapUntrustedWebData(prog.seedUrl, contextBody);
                    const promptText = isRtl
                      ? `لطفاً داده‌های استخراج‌شده از خزش وب (${prog.crawledCount} صفحه از ${prog.seedUrl}) را تحلیل، جمع‌بندی و نکات کلیدی آن را با ارجاع به آدرس صفحات ارائه بده:\n\n${safeBlock}`
                      : `Please analyze and synthesize the following crawled web dataset (${prog.crawledCount} pages from ${prog.seedUrl}), highlighting key findings and citing source URLs:\n\n${safeBlock}`;
                    void sendMessage(promptText);
                  }}
                />
              )}

              {/* Input Composer (or Guest 1-Question Limit Gate) */}
              {guestLimitReached ? (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid="ai-guest-limit-gate"
                  className="magma-surface-sunken mx-3 mb-3 flex shrink-0 flex-col gap-2.5 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5 text-xs text-[#EAEAEE]">
                    <span className="magma-key-indented mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#FF5A36]">
                      <Lock className="h-4 w-4" />
                    </span>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#F6F6F9]">
                        {isRtl
                          ? 'سقف ۱ سوال رایگان مهمان تکمیل شد'
                          : 'Free guest limit reached (1 question)'}
                      </p>
                      <p className="text-[11px] leading-relaxed text-[#A6A6B4]">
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
                    className="magma-send-3d inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{isRtl ? 'ورود / ثبت‌نام رایگان' : 'Sign In / Register Free'}</span>
                  </button>
                </div>
              ) : isRecording ? (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid="ai-voice-recorder-bar"
                  className="magma-input-dock mx-3 mb-3 flex shrink-0 items-center justify-between gap-2.5 rounded-[20px] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#FF5A36]" />
                    </span>
                    <div className="flex shrink-0 flex-col">
                      <span
                        className={`magma-mono text-xs font-semibold tabular-nums ${
                          recordingTimeSec >= VOICE_WARNING_THRESHOLD_SEC
                            ? 'text-amber-300'
                            : 'text-[#F4F4F7]'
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

                    {/* Live Web Audio API AnalyserNode Bars */}
                    <div
                      aria-hidden="true"
                      className="flex h-7 flex-1 items-center justify-center gap-1 overflow-hidden px-1"
                    >
                      {audioLevels.map((level, i) => (
                        <span
                          key={i}
                          style={{
                            height: `${Math.round(Math.max(18, Math.min(100, level * 100)))}%`,
                          }}
                          className={`w-1 rounded-full transition-[height] duration-75 ${
                            recordingTimeSec >= VOICE_WARNING_THRESHOLD_SEC
                              ? 'bg-amber-400/85'
                              : 'bg-[#FF5A36]'
                          }`}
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
                      className="magma-key-indented inline-flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isRtl ? 'لغو' : 'Cancel'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="ai-voice-send-btn"
                      onClick={() => stopRecording(true)}
                      aria-label={isRtl ? 'ارسال پیام صوتی' : 'Send voice message'}
                      className="magma-send-3d inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold"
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
                const activePlaceholder = documentFormat
                  ? isRtl
                    ? `موضوع فایل ${
                        documentFormat === 'pdf'
                          ? 'PDF'
                          : documentFormat === 'docx'
                            ? 'Word'
                            : 'پاورپوینت'
                      } که می‌خوای ایجنت برات بسازه رو بنویس...`
                    : `Describe the ${documentFormat.toUpperCase()} document you want the AI agent to generate...`
                  : activeCuoptSkills.length > 0
                    ? isRtl
                      ? 'مسئله بهینه‌سازی (LP/MILP/VRP، پورتفولیو یا چندهدفه) را برای حل با NVIDIA cuOpt بنویس...'
                      : 'Describe your LP/MILP/VRP, portfolio, or multi-objective problem for NVIDIA cuOpt...'
                    : webScrapeEnabled
                      ? isRtl
                        ? 'لینک سایت یا سوالت رو برای اسکرپ و جستجوی زنده اینترنت بنویس...'
                        : 'Paste a website URL or ask to scrape & search the live web...'
                      : artifactModeEnabled
                        ? isRtl
                          ? 'نمودار، فلوچارت، شماتیک مدار یا وب‌ویو تعاملی که می‌خوای بکشه رو بنویس...'
                          : 'Describe the interactive chart, diagram, schematic, or WebView to build...'
                        : isRtl
                          ? 'پیامتان را بنویسید...'
                          : composerPlaceholder || 'Write a message...';
                return (
                  <div className="relative flex shrink-0 flex-col bg-[#07070A] px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendMessage();
                      }}
                      className="magma-input-dock flex shrink-0 flex-col gap-2 rounded-[22px] px-3 py-2.5"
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
                    <div className="relative w-full min-w-0">
                      {slashMenuOpen && (
                        <SlashCommandMenu
                          filter={slashFilter}
                          selectedIndex={slashSelectedIndex}
                          isRtl={isRtl}
                          onSelect={handleSelectSlashMenuItem}
                          onMoveSelection={(direction, itemCount) => {
                            setSlashSelectedIndex((prev) =>
                              direction === 'down'
                                ? (prev + 1) % itemCount
                                : (prev - 1 + itemCount) % itemCount
                            );
                          }}
                          onClose={() => setSlashMenuOpen(false)}
                        />
                      )}
                      <textarea
                        ref={inputRef}
                        rows={1}
                        data-testid="ai-assistant-input"
                        dir={input.length === 0 ? (isRtl ? 'rtl' : 'ltr') : 'auto'}
                        value={input}
                        onChange={handleInputChange}
                        onKeyDown={(e) => {
                          handleInputKeyDown(e);
                          const isImeConfirmation =
                            e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229;
                          if (
                            e.key === 'Enter' &&
                            !e.shiftKey &&
                            !isImeConfirmation &&
                            !e.defaultPrevented
                          ) {
                            e.preventDefault();
                            void sendMessage();
                          }
                        }}
                        onBlur={(e) => {
                          const nextTarget = e.relatedTarget;
                          if (
                            !(nextTarget instanceof HTMLElement) ||
                            !nextTarget.closest('[data-testid="slash-command-menu"]')
                          ) {
                            setSlashMenuOpen(false);
                          }
                        }}
                        onPaste={(e) => {
                          const pastedFiles = Array.from(e.clipboardData?.files ?? []);
                          if (pastedFiles.length > 0) {
                            e.preventDefault();
                            void handleAddFiles(pastedFiles);
                          }
                        }}
                        placeholder={
                          isDesktopViewport
                            ? activePlaceholder
                            : isRtl
                              ? 'پیامتان را بنویسید...'
                              : 'Write a message...'
                        }
                        aria-label={isRtl ? 'متن پیام برای دستیار هوشمند' : 'Message for the AI assistant'}
                        aria-describedby="ai-composer-shortcuts"
                        maxLength={maxPromptLength}
                        className={`magma-body-fa max-h-[120px] min-h-[36px] w-full resize-none overflow-y-auto border-0 !border-0 bg-transparent px-1.5 py-1 text-[15px] leading-6 text-[#F4F4F7] placeholder:text-[#787888] outline-none !outline-none ring-0 !ring-0 shadow-none !shadow-none focus:border-0 focus:!border-0 focus:outline-none focus:!outline-none focus:ring-0 focus:!ring-0 focus:shadow-none sm:text-[14px] ${
                          input.length === 0 && isRtl ? 'text-right' : 'text-start'
                        }`}
                      />
                      <span id="ai-composer-shortcuts" className="sr-only">
                        {isRtl
                          ? 'برای ارسال Enter و برای رفتن به خط بعد Shift و Enter را بزنید. هنگام نمایش فهرست دستورها، با کلیدهای جهت‌دار جابه‌جا شوید و با Enter انتخاب کنید.'
                          : 'Press Enter to send, or Shift plus Enter for a new line. When the command menu is open, use the arrow keys to navigate and Enter to select.'}
                      </span>
                    </div>
                    <div className="flex w-full flex-row items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-row items-center gap-1.5">
                    {/* Low-Profile 3D Active Control Drawer Trigger */}
                    <div ref={toolsMenuRef} className="shrink-0">
                      <button
                        type="button"
                        data-testid="ai-chat-tools-menu-toggle"
                        disabled={loading}
                        onClick={() => setToolsMenuOpen((prev) => !prev)}
                        aria-expanded={toolsMenuOpen}
                        aria-label={isRtl ? 'ابزارها و تنظیمات گفتگو' : 'Chat tools and settings'}
                        title={isRtl ? 'ابزارها و تنظیمات گفتگو' : 'Chat tools and settings'}
                        className={`magma-key-indented relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45 ${
                          toolsMenuOpen ? 'border-[#FF5A36]/55 text-[#FF5A36]' : ''
                        }`}
                      >
                        <Sliders className="h-4 w-4" />
                        {(webScrapeEnabled || artifactModeEnabled || inspectRefinedPrompt || Boolean(documentFormat) || activeCuoptSkills.length > 0 || pendingAttachments.length > 0) && (
                          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#FF5A36]" />
                        )}
                      </button>

                      {/* Low-Profile 3D Control Panel / Bottom Drawer (zero backdrop-blur) */}
                      {toolsMenuOpen && (
                        <div
                          dir={isRtl ? 'rtl' : 'ltr'}
                          data-testid="ai-chat-tools-dropdown"
                          className={`magma-popover absolute bottom-full mb-2.5 left-3 right-3 z-50 mx-auto flex w-auto max-w-md flex-col overflow-hidden rounded-2xl p-2 ${
                            isMaximized ? 'max-h-[min(480px,62dvh)]' : 'max-h-[min(365px,54dvh)]'
                          }`}
                        >
                          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 pt-1 pb-2">
                            <span className="magma-display-fa text-[11.5px] font-bold text-[#F4F4F7]">
                              {isRtl ? 'پنل کنترل و ابزارها' : 'Control Panel & Tools'}
                            </span>
                            <span
                              data-testid="magma-drawer-eco-badge"
                              className="magma-eco-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                              <span>
                                {isRtl ? 'کم‌مصرف • Eco Battery Optimized' : 'Eco Battery Optimized'}
                              </span>
                            </span>
                          </div>
                          {/* Tactile 3D Indented Segmented Tab Selector */}
                          <div
                            role="tablist"
                            aria-label={isRtl ? 'دسته‌بندی ابزارها' : 'Tool categories'}
                            className="magma-segment-well mt-2 grid shrink-0 grid-cols-3 gap-1 rounded-xl p-1"
                          >
                            {(['tools', 'skills', 'settings'] as const).map((tab) => {
                              const label = tab === 'tools'
                                ? (isRtl ? 'ابزارها' : 'Tools')
                                : tab === 'skills'
                                  ? (isRtl ? 'مهارت‌ها' : 'Skills')
                                  : (isRtl ? 'تنظیمات' : 'Settings');
                              const isSelected = toolsPopoverTab === tab;
                              return (
                                <button
                                  key={tab}
                                  type="button"
                                  id={`ai-tools-tab-${tab}`}
                                  role="tab"
                                  aria-selected={isSelected}
                                  aria-controls="ai-chat-tools-content"
                                  onClick={() => setToolsPopoverTab(tab)}
                                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all duration-150 ${
                                    isSelected
                                      ? 'magma-pill-3d border-[#FF5A36]/45 text-[#FFFFFF]'
                                      : 'text-[#8E8E9E] hover:text-[#EAEAEE]'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                          <div id="ai-chat-tools-content" role="tabpanel" aria-labelledby={`ai-tools-tab-${toolsPopoverTab}`} data-testid="ai-chat-tools-content" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pt-2.5 pb-1">
                            {toolsPopoverTab === 'tools' && (
                              <div className="space-y-2">
                                <ExtensionToolsBar isRtl={isRtl} variant="settings" layout="quick-grid" preferences={extensionPreferences} onPreferencesChange={syncExtensionPreferences} />
                                <ActiveSkillPill
                                  activeSkill={activeSkill}
                                  autoDisciplinesEnabled={autoDisciplinesEnabled}
                                  projectContextCount={{ glossary: projectContextData.glossary.length, adrs: projectContextData.adrs.length }}
                                  projectContextEnabled={projectContextData.enabled}
                                  isRtl={isRtl}
                                  onExitSkill={() => setActiveSkill(null)}
                                  onToggleAutoDisciplines={toggleAutoDisciplines}
                                  onOpenProjectContext={() => { setToolsMenuOpen(false); setProjectContextDrawerOpen(true); }}
                                  onOpenSkillStore={() => { setToolsMenuOpen(false); setSkillStoreModalOpen(true); }}
                                  showActiveSkill={false}
                                  showContext
                                  showAutoDisciplines
                                  showSkillStore={false}
                                  showSkillHint={false}
                                  layout="quick-grid"
                                />
                                <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
                            {/* 1. Web Scraping & Live Search Toggle */}
                            <button
                              type="button"
                              data-testid="ai-web-scrape-toggle"
                              disabled={loading}
                              onClick={() => {
                                setWebScrapeEnabled((prev) => !prev);
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start ${
                                webScrapeEnabled
                                  ? 'magma-surface-raised border-[#FF5A36]/50 text-[#F4F4F7]'
                                  : 'magma-surface-sunken text-[#D4D4DE] hover:border-white/15'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    webScrapeEnabled ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'
                                  }`}
                                >
                                  <Globe className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                                    {isRtl ? 'وب‌اسکرپینگ و جستجوی زنده' : 'Web Scraping & Live Search'}
                                  </p>
                                  <p className="truncate text-[10px] text-[#8E8E9E]">
                                    {isRtl ? 'جستجوی اینترنت و استخراج لینک' : 'Search live web & extract links'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-white/10 p-0.5 transition-colors duration-150 ${
                                  webScrapeEnabled ? 'bg-[#FF5A36]' : 'bg-[#181820]'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition duration-150 ${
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
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start ${
                                artifactModeEnabled
                                  ? 'magma-surface-raised border-[#FF5A36]/50 text-[#F4F4F7]'
                                  : 'magma-surface-sunken text-[#D4D4DE] hover:border-white/15'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    artifactModeEnabled ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'
                                  }`}
                                >
                                  <Layers className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                                    {isRtl ? 'آرتیفکت و وب‌ویو تعاملی' : 'Artifacts & Interactive WebViews'}
                                  </p>
                                  <p className="truncate text-[10px] text-[#8E8E9E]">
                                    {isRtl ? 'رسم نمودار، فلوچارت و شماتیک' : 'Generate charts, schematics & WebViews'}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-white/10 p-0.5 transition-colors duration-150 ${
                                  artifactModeEnabled ? 'bg-[#FF5A36]' : 'bg-[#181820]'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition duration-150 ${
                                    artifactModeEnabled
                                      ? isRtl
                                        ? '-translate-x-4'
                                        : 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>
                            {/* 0b. Agentic File Generator (PDF / Word / PowerPoint) */}
                            <div
                              data-testid="ai-tools-doc-generator"
                              className="magma-surface-sunken rounded-xl p-2.5"
                            >
                              <div className="mb-2 flex items-center justify-between px-0.5">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#EAEAEE]">
                                  <FileText className="h-3.5 w-3.5 text-[#FF5A36]" />
                                  {isRtl ? 'تولید فایل ایجنتیک (PDF / Word / PPT)' : 'Agentic Document Generator'}
                                </span>
                                {documentFormat && (
                                  <span
                                    dir="ltr"
                                    className="magma-mono rounded-md bg-[#FF5A36]/18 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#FF8C72]"
                                  >
                                    {documentFormat}
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {(
                                  [
                                    {
                                      id: 'pdf' as const,
                                      labelFa: 'فایل PDF',
                                      labelEn: 'PDF',
                                    },
                                    {
                                      id: 'docx' as const,
                                      labelFa: 'فایل Word',
                                      labelEn: 'Word',
                                    },
                                    {
                                      id: 'pptx' as const,
                                      labelFa: 'پاورپوینت',
                                      labelEn: 'PPTX',
                                    },
                                  ] as const
                                ).map((opt) => {
                                  const active = documentFormat === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      data-testid={`ai-doc-mode-${opt.id}`}
                                      disabled={loading}
                                      onClick={() =>
                                        setDocumentFormat((prev) =>
                                          prev === opt.id ? null : opt.id
                                        )
                                      }
                                      className={`rounded-lg px-2 py-1.5 text-center text-[10.5px] font-semibold ${
                                        active
                                          ? 'magma-pill-3d border-[#FF5A36]/55 text-[#FFFFFF]'
                                          : 'magma-key-indented text-[#B8B8C6]'
                                      }`}
                                    >
                                      {isRtl ? opt.labelFa : opt.labelEn}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                                </div>
                              </div>
                            )}
                            {toolsPopoverTab === 'skills' && (
                              <div className="space-y-2">
                                <ActiveSkillPill
                                  activeSkill={activeSkill}
                                  autoDisciplinesEnabled={autoDisciplinesEnabled}
                                  projectContextCount={{ glossary: projectContextData.glossary.length, adrs: projectContextData.adrs.length }}
                                  projectContextEnabled={projectContextData.enabled}
                                  isRtl={isRtl}
                                  onExitSkill={() => setActiveSkill(null)}
                                  onToggleAutoDisciplines={toggleAutoDisciplines}
                                  onOpenProjectContext={() => { setToolsMenuOpen(false); setProjectContextDrawerOpen(true); }}
                                  onOpenSkillStore={() => { setToolsMenuOpen(false); setSkillStoreModalOpen(true); }}
                                  showActiveSkill
                                  showContext={false}
                                  showAutoDisciplines={false}
                                  showSkillStore
                                />
                                <div className="space-y-1 border-t border-white/[0.06] pt-2">
                            {/* 0c. NVIDIA cuOpt Agentic Skills */}
                            <div
                              data-testid="ai-tools-cuopt-skills"
                              className="magma-surface-sunken rounded-xl p-2.5"
                            >
                              <div className="mb-2 flex items-center justify-between px-0.5">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#EAEAEE]">
                                  <Cpu className="h-3.5 w-3.5 text-[#22C55E]" />
                                  <span className="magma-tech-en">
                                    {isRtl ? 'مهارت‌های NVIDIA cuOpt' : 'NVIDIA cuOpt Skills'}
                                  </span>
                                </span>
                                {activeCuoptSkills.length > 0 && (
                                  <span className="magma-eco-badge magma-mono rounded-md px-1.5 py-0.5 text-[9px] font-semibold">
                                    {activeCuoptSkills.length}/4
                                  </span>
                                )}
                              </div>
                              <div className="space-y-1.5">
                                {NVIDIA_CUOPT_SKILL_CATALOG.map((skill) => {
                                  const active = activeCuoptSkills.includes(skill.id);
                                  return (
                                    <button
                                      key={skill.id}
                                      type="button"
                                      data-testid={`ai-cuopt-skill-${skill.id}`}
                                      disabled={loading}
                                      onClick={() => toggleCuoptSkill(skill.id)}
                                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start ${
                                        active
                                          ? 'magma-surface-raised border-[#FF5A36]/55 text-[#F4F4F7]'
                                          : 'magma-surface-raised text-[#D4D4DE]'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate text-[10.5px] font-semibold text-[#F4F4F7]">
                                          {isRtl ? skill.titleFa : skill.titleEn}
                                        </p>
                                        <p className="truncate text-[9.5px] text-[#8E8E9E]">
                                          {isRtl ? skill.descFa : skill.descEn}
                                        </p>
                                      </div>
                                      <span
                                        dir="ltr"
                                        className={`magma-mono shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
                                          active
                                            ? 'bg-[#FF5A36]/20 text-[#FF8C72]'
                                            : 'border border-white/[0.08] bg-white/[0.04] text-[#9C9CAA]'
                                        }`}
                                      >
                                        {active ? 'ON' : skill.shortLabel}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                                </div>
                              </div>
                            )}
                            {toolsPopoverTab === 'settings' && (
                              <div className="space-y-1.5">
                            {/* 5. Account & Quotas */}
                            <button
                              type="button"
                              onClick={() => {
                                setAccountModalOpen(true);
                                setToolsMenuOpen(false);
                              }}
                              className="magma-surface-raised flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start text-[#EAEAEE]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#FF5A36]">
                                  <Lock className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                                    {isRtl ? 'حساب کاربری، سهمیه‌ها و ارتقا' : 'Account & Quotas'}
                                  </p>
                                  <p className="truncate text-[10px] text-[#8E8E9E]">
                                    {isRtl ? 'مدیریت اعتبار، مصرف توکن و پلن' : 'Manage usage caps & upgrade'}
                                  </p>
                                </div>
                              </div>
                            </button>
                            {/* 6. Privacy & Memory Opt-Out */}
                            <button
                              type="button"
                              onClick={() => {
                                setPrivacyModalOpen(true);
                                setToolsMenuOpen(false);
                              }}
                              className="magma-surface-raised flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start text-[#EAEAEE]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#C8C8D4]">
                                  <History className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                                    {isRtl ? 'حریم خصوصی و حافظه هوش مصنوعی' : 'Privacy & AI Memory'}
                                  </p>
                                  <p className="truncate text-[10px] text-[#8E8E9E]">
                                    {isRtl ? 'عدم آموزش مدل، حذف حافظه و خروجی داده' : 'Zero model training & memory inspector'}
                                  </p>
                                </div>
                              </div>
                            </button>
                            {/* 7. Help Center */}
                            <button
                              type="button"
                              onClick={() => {
                                setHelpModalOpen(true);
                                setToolsMenuOpen(false);
                              }}
                              className="magma-surface-raised flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start text-[#EAEAEE]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#C8C8D4]">
                                  <FileText className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                                    {isRtl ? 'راهنما، آموزش و پشتیبانی فنی' : 'Help Center & FAQ'}
                                  </p>
                                  <p className="truncate text-[10px] text-[#8E8E9E]">
                                    {isRtl ? 'پرسش‌های متداول و تیکت مهندسی' : 'Documentation & human support'}
                                  </p>
                                </div>
                              </div>
                            </button>

                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="ai-composer-attach"
                      disabled={loading || pendingAttachments.length >= MAX_CHAT_ATTACHMENTS}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={isRtl ? 'پیوست عکس یا فایل' : 'Attach image or file'}
                      title={isRtl ? 'پیوست عکس یا فایل' : 'Attach image or file'}
                      className="magma-key-indented inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <div ref={spiderPopoverRef} className="shrink-0">
                      <button
                        type="button"
                        data-testid="ai-spider-crawl-btn"
                        disabled={loading}
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setSpiderPopoverOpen((v) => !v);
                        }}
                        aria-label={
                          isRtl ? 'خزنده وب بدون توکن (Spider Crawl)' : 'Zero-Token Spider Crawl'
                        }
                        title={
                          isRtl ? 'خزنده وب بدون توکن (Spider Crawl)' : 'Zero-Token Spider Crawl'
                        }
                        className={`magma-key-indented inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          spiderPopoverOpen || spiderProgress?.status === 'running'
                            ? 'border-[#FF5A36]/55 text-[#FF5A36]'
                            : ''
                        }`}
                      >
                        <Bug className="h-4 w-4" />
                      </button>
                      <SpiderQuickConfigPopover
                        open={spiderPopoverOpen}
                        isRtl={isRtl}
                        disabled={loading}
                        onClose={() => setSpiderPopoverOpen(false)}
                        onStartCrawl={startSpiderCrawl}
                      />
                    </div>
                      </div>
                      <div className="flex shrink-0 flex-row items-center gap-2">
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
                      className="magma-key-indented inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Mic className="h-4 w-4" />
                    </button>
                    {loading ? (
                      <button
                        type="button"
                        data-testid="ai-stop-generation"
                        onClick={handleStopActiveOrchestration}
                        aria-label={isRtl ? 'توقف تولید پاسخ' : 'Stop generating response'}
                        title={isRtl ? 'توقف تولید پاسخ' : 'Stop response'}
                        className="magma-key-indented inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[#FF5A36]/45 text-[#FF5A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        data-testid="ai-assistant-send"
                        disabled={!canSend}
                        aria-label={isRtl ? 'ارسال پیام' : 'Send message'}
                        className="magma-send-3d inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070A]"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    )}
                      </div>
                    </div>
                  </form>
                </div>
              );
              })()}
              </div>
            </div>

            {activeArtifact && (
              <div
                className={
                  isMaximized
                    ? 'absolute inset-0 z-30 flex flex-col bg-[#0A0A0E] md:relative md:inset-auto md:z-auto md:w-[50%] md:min-w-[380px] md:max-w-[740px] md:shrink-0 md:border-r md:border-white/[0.08]'
                    : 'absolute inset-0 z-30 flex flex-col bg-[#0A0A0E] md:relative md:inset-auto md:z-auto md:w-[53%] md:min-w-[360px] md:shrink-0 md:border-r md:border-white/[0.08]'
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
          ref={authDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? 'ورود یا ثبت‌نام حساب کاربری' : 'Sign in or create an account'}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            data-allow-scroll="true"
            className="magma-popover max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl p-4 text-[#EAEAEE]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#FF5A36]" />
                <span className="magma-display-fa text-xs font-bold text-[#F6F6F9]">
                  {isRtl
                    ? 'ورود یا ثبت‌نام برای گفتگوی نامحدود و حافظه چت'
                    : 'Sign in or register for unlimited AI chat & history'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label={isRtl ? 'بستن پنجره ورود' : 'Close sign-in modal'}
                className="magma-key-indented inline-flex h-7 w-7 items-center justify-center rounded-full"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#A6A6B4]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF5A36]" />
                  <span>{isRtl ? 'در حال بارگذاری فرم ورود...' : 'Loading sign-in form...'}</span>
                </div>
              }
            >
              <LazyCustomerAccountBar context="blog" />
            </Suspense>
          </div>
        </div>
      )}
      <ProjectContextDrawer
        isOpen={projectContextDrawerOpen}
        sessionId={currentSessionId}
        isRtl={isRtl}
        onClose={() => setProjectContextDrawerOpen(false)}
        onContextChanged={refreshProjectContext}
      />
      <SkillStoreModal
        isOpen={skillStoreModalOpen}
        isRtl={isRtl}
        onClose={() => setSkillStoreModalOpen(false)}
        onStoreChanged={refreshProjectContext}
      />
      <AccountModal
        isOpen={accountModalOpen}
        isRtl={isRtl}
        isAuthenticated={isAuthenticated}
        userEmail={userId}
        userTier={spiderActor.tier}
        onClose={() => setAccountModalOpen(false)}
        onLoginSuccess={() => setAccountModalOpen(false)}
        onLogout={() => {
          useCustomerStore.getState().logout?.();
          setAccountModalOpen(false);
        }}
      />
      <PrivacyMemoryModal
        isOpen={privacyModalOpen}
        isRtl={isRtl}
        onClose={() => setPrivacyModalOpen(false)}
      />
      <HelpCenterModal
        isOpen={helpModalOpen}
        isRtl={isRtl}
        onClose={() => setHelpModalOpen(false)}
      />

      <InlineCanvasDrawer
        isOpen={canvasOpen}
        initialContent={canvasContent}
        isRtl={isRtl}
        onClose={() => setCanvasOpen(false)}
        onSave={(updated) => setCanvasContent(updated)}
      />
      <WebImageLightbox
        image={lightboxImage}
        isRtl={isRtl}
        onClose={() => setLightboxImage(null)}
      />
    </>
  );
};
