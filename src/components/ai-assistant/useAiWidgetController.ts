import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePortfolioI18n } from '../../i18n/translations';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import { useSpaceStore } from '../../store/useSpaceStore';
import { useBlogStore } from '../../store/useBlogStore';
import { useCustomerStore } from '../../store/useCustomerStore';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { buildAiEndpointUrl } from '../../utils/aiBackendRouting';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import {
  parseArtifactsFromMarkdown,
  type ChatArtifact,
  type ChatArtifactType,
} from '../../utils/chatArtifacts';
import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
} from '../../services/modelConfig';
import type { AcademicPaperConfig } from '../../services/promptEngine';
import { offlineSyncEngine } from '../../services/offlineSync';
import type {
  SpiderCrawlController,
  SpiderCrawlOptions,
  SpiderCrawlProgress,
} from '../../services/scraper';
import type { TierActorContext } from '../../services/tiers';
import { projectContextStore } from '../../skills/projectContext';
import type { SkillDefinition } from '../../skills/registry';
import type { ExternalSkillManifest } from '../../skills/externalCatalog';
import type { LightboxImageState } from './markdownSafeMedia';
import { resolveMagmaAssistantName } from '../chat/MagmaMascot';
import type { SlashMenuItem } from '../skills/SlashCommandMenu';
import {
  INTENT_LABELS_EN,
  INTENT_LABELS_FA,
  isLightAccent,
  normalizeHexColor,
  type ChatMessage,
  type ChatPageContext,
  type ChatVoicePayload,
} from './types';
import { useAiVoiceAndAttachments } from './useAiVoiceAndAttachments';
import { useAiCheckpoints } from './useAiCheckpoints';
import { useAiChatStream } from './useAiChatStream';
import {
  clampDialogSize,
  computeWidgetLayoutClasses,
  resolveModelDisplayMeta,
} from './dialogLayout';
import {
  AI_SELECTED_MODEL_STORAGE_KEY,
  AUTO_DISCIPLINES_STORAGE_KEY,
  migrateLegacyAiPrefs,
  resetAiToolPreferences,
} from './defaultPrefs';
import {
  clearByokKey,
  isByokActive,
  loadByokConfig,
  saveByokConfig,
} from '../../features/byok/storage';
import { BYOK_PROVIDER_META, type ByokConfig } from '../../features/byok/types';
import { FRONTEND_LLAMA_EXCLUDE_RE } from '../../features/modelCatalog/types';

export function useAiWidgetController() {
  const { language, isRtl, siteSettings, data } = usePortfolioI18n();
  const viewMode = useSpaceStore((s) => s.viewMode);
  const activeSector = useSpaceStore((s) => s.activeSector);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const panelOpen = useSpaceStore((s) => s.panelOpen);
  const inspectionTarget = useSpaceStore((s) => s.inspectionTarget);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);
  const aiChatInitialPrompt = useSpaceStore((s) => s.aiChatInitialPrompt);
  const consumeAiChatInitialPrompt = useSpaceStore((s) => s.consumeAiChatInitialPrompt);

  const blogPosts = useBlogStore((s) => s.posts);
  const selectedPostSlug = useBlogStore((s) => s.selectedPostSlug);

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

  const assistantName = resolveMagmaAssistantName(
    isRtl ? siteSettings.aiAssistantNameFa : siteSettings.aiAssistantNameEn,
    isRtl
  );
  const welcomeMessage = isRtl
    ? siteSettings.aiWelcomeMessageFa
    : siteSettings.aiWelcomeMessageEn;

  const starterPrompts = useMemo(() => {
    const raw = isRtl ? siteSettings.aiQuickPromptsFa : siteSettings.aiQuickPromptsEn;
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 5);
  }, [isRtl, siteSettings.aiQuickPromptsEn, siteSettings.aiQuickPromptsFa]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: 'welcome', role: 'assistant', text: welcomeMessage },
  ]);
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectRefinedPrompt, setInspectRefinedPrompt] = useState(false);
  const [webScrapeEnabled, setWebScrapeEnabled] = useState(false);
  const [artifactModeEnabled, setArtifactModeEnabled] = useState(false);
  const [documentFormat, setDocumentFormat] = useState<AgenticDocumentFormat | null>(null);
  const [academicConfig, setAcademicConfig] = useState<AcademicPaperConfig>({
    format: 'ieee',
    language: 'en',
  });
  const [exportingDocKey, setExportingDocKey] = useState<string | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<ChatArtifact | null>(null);
  const [artifactTab, setArtifactTab] = useState<'preview' | 'code'>('preview');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [toolsPopoverTab, setToolsPopoverTab] = useState<'tools' | 'settings'>('tools');
  const [activeSkill, setActiveSkill] = useState<SkillDefinition | ExternalSkillManifest | null>(
    null
  );
  const [autoDisciplinesEnabled, setAutoDisciplinesEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    migrateLegacyAiPrefs();
    try {
      return window.localStorage.getItem(AUTO_DISCIPLINES_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [projectContextDrawerOpen, setProjectContextDrawerOpen] = useState(false);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [slashFilter, setSlashFilter] = useState('');
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const [acceptedProposalKeys, setAcceptedProposalKeys] = useState<Set<string>>(new Set());
  const [projectContextVersion, setProjectContextVersion] = useState(0);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasContent, setCanvasContent] = useState('');
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_FAST_CHAT_MODEL_ID;
    migrateLegacyAiPrefs();
    try {
      const saved = window.localStorage.getItem(AI_SELECTED_MODEL_STORAGE_KEY);
      if (
        saved &&
        !FRONTEND_LLAMA_EXCLUDE_RE.test(saved) &&
        (saved === 'auto' ||
          saved.startsWith('auto:') ||
          CHAT_MODEL_CATALOG.some((m) => m.id === saved) ||
          saved.length <= 120)
      ) {
        return saved;
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_FAST_CHAT_MODEL_ID;
  });
  const [byokConfig, setByokConfigState] = useState<ByokConfig>(() => loadByokConfig());
  const [lightboxImage, setLightboxImage] = useState<LightboxImageState | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [dialogSize, setDialogSize] = useState<{ width: number; height: number } | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768
  );
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [expandedPromptIds, setExpandedPromptIds] = useState<Record<string, boolean>>({});
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [spiderPopoverOpen, setSpiderPopoverOpen] = useState(false);
  const [spiderProgress, setSpiderProgress] = useState<SpiderCrawlProgress | null>(null);

  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const spiderControllerRef = useRef<SpiderCrawlController | null>(null);
  const spiderPopoverRef = useRef<HTMLDivElement | null>(null);
  const autoOpenedArtifactIdsRef = useRef<Set<string>>(new Set());
  const resizeWasDraggedRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const isProgrammaticScrollRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const editingMessageIdRef = useRef<string | null>(editingMessageId);
  editingMessageIdRef.current = editingMessageId;

  const streamGuardRef = useRef({
    loading: false,
    quotaCooldownSec: 0,
    guestLimitReached: false,
  });
  const sendVoiceMessageRef = useRef<(payload: ChatVoicePayload) => Promise<void>>(async () => {});

  const openGuestAuthModal = useCallback(() => {
    setCustomerAuthTab('login');
    setCustomerPanelOpen(true);
    setAuthModalOpen(true);
  }, [setCustomerAuthTab, setCustomerPanelOpen]);

  const cancelEditingMessage = useCallback(() => {
    setEditingMessageId(null);
    setEditingDraft('');
  }, []);

  const clearActiveArtifact = useCallback(() => {
    setActiveArtifact(null);
  }, []);

  const voice = useAiVoiceAndAttachments({
    isRtl,
    getStreamState: () => streamGuardRef.current,
    openGuestAuthModal,
    onVoiceReady: (payload) => sendVoiceMessageRef.current(payload),
  });

  const checkpoints = useAiCheckpoints({
    aiChatOpen,
    isMaximized,
    isAuthenticated,
    userId,
    authToken,
    welcomeMessage,
    setMessages,
    setInput,
    setPendingAttachments: voice.setPendingAttachments,
    setUploadError: voice.setUploadError,
    setExpandedPromptIds,
    setActiveArtifact: clearActiveArtifact,
    setAuthModalOpen,
    setHistoryDrawerOpen,
    attachmentPayloadsRef: voice.attachmentPayloadsRef,
    cancelEditingMessage,
    cancelRecording: voice.cancelRecording,
  });

  const guardedCheckpoints = useMemo(
    () => ({
      ...checkpoints,
      handleNewChat: () => {
        chatStreamRef.current?.resetForNewChat();
        checkpoints.handleNewChat();
      },
      handleClearChat: () => {
        chatStreamRef.current?.resetForNewChat();
        checkpoints.handleClearChat();
      },
    }),
    [checkpoints]
  );

  const spiderActor = useMemo<TierActorContext>(() => {
    if (isAdmin) {
      return { subjectId: userId || 'admin:owner', tier: 'admin', staffRole: 'super_admin' };
    }
    if (customer) {
      const vipFlag = Boolean(
        (customer as unknown as { isVip?: unknown; tier?: unknown }).isVip ||
          (customer as unknown as { tier?: unknown }).tier === 'vip'
      );
      return { subjectId: userId || 'user:authenticated', tier: vipFlag ? 'vip' : 'regular' };
    }
    return { subjectId: 'guest:browser', tier: 'guest' };
  }, [isAdmin, customer, userId]);

  const startSpiderCrawl = useCallback(
    (opts: SpiderCrawlOptions) => {
      spiderControllerRef.current?.stop();
      setSpiderPopoverOpen(false);
      setToolsMenuOpen(false);
      void import('../../services/scraper').then(({ spiderCrawlEngine }) => {
        spiderControllerRef.current = spiderCrawlEngine.start({
          ...opts,
          useBackendProxy: true,
          proxyEndpoint: buildAiEndpointUrl('/api/scraper/crawl'),
          actor: spiderActor,
          authBearerToken: authToken || undefined,
          onProgress: (nextProgress) => setSpiderProgress(nextProgress),
        });
      });
    },
    [spiderActor, authToken]
  );

  const maybeAutoOpenArtifactsFromMessage = useCallback((msgId: string, msgText: string) => {
    const parsed = parseArtifactsFromMarkdown(msgText, { isStreaming: false, messageId: msgId });
    const firstComplete = parsed.artifacts.find((a) => a.isComplete && a.code.trim().length > 0);
    if (!firstComplete || autoOpenedArtifactIdsRef.current.has(firstComplete.id)) return;
    autoOpenedArtifactIdsRef.current.add(firstComplete.id);
    setActiveArtifact(firstComplete);
    setArtifactTab('preview');
  }, []);

  const buildPageContext = useCallback((): ChatPageContext => {
    const activePost =
      viewMode === 'BLOG'
        ? blogPosts.find((p) => p.slug === selectedPostSlug || p.id === selectedPostSlug) ??
          blogPosts[0]
        : undefined;
    const inspectedProject =
      inspectionTarget?.kind === 'project'
        ? data.projects.find((p) => p.id === inspectionTarget.id.replace('project:', ''))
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
  }, [activeSector, blogPosts, data.projects, inspectionTarget, isRtl, selectedPostSlug, viewMode]);

  const chatStreamRef = useRef<ReturnType<typeof useAiChatStream> | null>(null);
  const chatStream = useAiChatStream({
    language,
    isRtl,
    aiMaxHistoryTurns: siteSettings.aiMaxHistoryTurns ?? 8,
    aiRoutingMode: siteSettings.aiRoutingMode ?? 'smart-split',
    aiThinkingLevel: siteSettings.aiThinkingLevel ?? 'minimal',
    byokConfig,
    siteAiModel: siteSettings.aiModel,
    selectedModel,
    webScrapeEnabled,
    artifactModeEnabled,
    documentFormat,
    academicConfig,
    activeSkill,
    setActiveSkill,
    autoDisciplinesEnabled,
    spiderActor,
    guestLimitReached: checkpoints.guestLimitReached,
    input,
    setInput,
    pendingAttachments: voice.pendingAttachments,
    setPendingAttachments: voice.setPendingAttachments,
    setUploadError: voice.setUploadError,
    editingDraft,
    messages,
    setMessages,
    messagesRef,
    activeSessionIdRef: checkpoints.activeSessionIdRef,
    authStateRef: checkpoints.authStateRef,
    orchestrationJobPromptsRef: checkpoints.orchestrationJobPromptsRef,
    attachmentPayloadsRef: voice.attachmentPayloadsRef,
    shouldAutoScrollRef,
    setGuestRemaining: checkpoints.setGuestRemaining,
    setExpandedPromptIds,
    setToolsMenuOpen,
    setSpiderPopoverOpen,
    startSpiderCrawl,
    persistSessionMessages: checkpoints.persistSessionMessages,
    maybeAutoOpenArtifactsFromMessage,
    openGuestAuthModal,
    cancelEditingMessage,
    buildPageContext,
  });
  chatStreamRef.current = chatStream;

  streamGuardRef.current = {
    loading: chatStream.loading,
    quotaCooldownSec: chatStream.quotaCooldownSec,
    guestLimitReached: checkpoints.guestLimitReached && !isByokActive(byokConfig),
  };
  sendVoiceMessageRef.current = chatStream.sendVoiceMessage;

  const handleUpdateByokConfig = useCallback((next: ByokConfig) => {
    const saved = saveByokConfig(next);
    setByokConfigState(saved);
  }, []);

  const handleDisableByok = useCallback(() => {
    setByokConfigState((prev) => saveByokConfig({ ...prev, enabled: false }));
    chatStream.dismissByokNotice();
  }, [chatStream]);

  const openByokSettings = useCallback(() => {
    setToolsPopoverTab('settings');
    setToolsMenuOpen(true);
  }, []);

  const currentSessionId = checkpoints.activeSessionId || 'default';
  const projectContextData = useMemo(() => {
    void projectContextVersion;
    return projectContextStore.getContext(currentSessionId);
  }, [currentSessionId, projectContextVersion]);

  const refreshProjectContext = useCallback(() => setProjectContextVersion((v) => v + 1), []);

  const exportCurrentChatJson = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        sessionId: currentSessionId,
        messageCount: messagesRef.current.length,
        messages: messagesRef.current.map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          intent: m.intent,
          routePath: m.routePath,
          routeReasonLabel: m.routeReasonLabel,
        })),
      },
      null,
      2
    );
  }, [currentSessionId]);

  const handleClearByokKey = useCallback(() => {
    const cleared = clearByokKey();
    setByokConfigState(cleared);
    chatStream.dismissByokNotice();
  }, [chatStream]);

  const handleResetToolPrefs = useCallback(() => {
    resetAiToolPreferences();
    setSelectedModel(DEFAULT_FAST_CHAT_MODEL_ID);
    setWebScrapeEnabled(false);
    setArtifactModeEnabled(false);
    setDocumentFormat(null);
    setAutoDisciplinesEnabled(false);
    setInspectRefinedPrompt(false);
    setActiveSkill(null);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const val = e.target.value;
      setInput(val);
      offlineSyncEngine.saveDraft(checkpoints.activeSessionId || 'default', val);
      if (val.startsWith('/') && !val.includes(' ')) {
        setSlashMenuOpen(true);
        setSlashFilter(val.slice(1));
        setSlashSelectedIndex(0);
      } else {
        setSlashMenuOpen(false);
      }
    },
    [checkpoints.activeSessionId]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!slashMenuOpen || e.key !== 'Escape' || e.nativeEvent.isComposing) return;
      e.preventDefault();
      setSlashMenuOpen(false);
    },
    [slashMenuOpen]
  );

  const handleSelectSlashMenuItem = useCallback((item: SlashMenuItem) => {
    setSlashMenuOpen(false);
    if (item.source === 'builtin' && item.definition) {
      setInput(item.definition.id === 'spider-crawl' ? '/crawl https://' : '');
      setActiveSkill(item.definition);
    } else if (item.source === 'external' && item.externalManifest) {
      setActiveSkill(item.externalManifest);
      setInput('');
    }
    inputRef.current?.focus();
  }, []);

  const handleExportMessageAsDocument = useCallback(
    async (msgId: string, format: AgenticDocumentFormat, markdownText: string) => {
      const key = `${msgId}:${format}`;
      if (exportingDocKey) return;
      setExportingDocKey(key);
      try {
        const { downloadAgenticDocument } = await import('../../utils/agenticDocumentExport');
        await downloadAgenticDocument({ format, markdown: markdownText });
      } catch (err) {
        console.error('Document export failed:', err);
      } finally {
        setExportingDocKey((prev) => (prev === key ? null : prev));
      }
    },
    [exportingDocKey]
  );

  const handleSelectChatModel = useCallback((modelId: string) => {
    setSelectedModel(modelId);
    try {
      window.localStorage.setItem(AI_SELECTED_MODEL_STORAGE_KEY, modelId);
    } catch {
      // Ignore storage write errors
    }
    setModelMenuOpen(false);
  }, []);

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
      setActiveArtifact({ id: `snippet-${Date.now()}`, type, title, code, isComplete: true });
      setArtifactTab('preview');
    },
    [isRtl]
  );

  const toggleRefinedPromptTab = useCallback((messageId: string) => {
    setExpandedPromptIds((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  }, []);

  const startEditingMessage = useCallback(
    (msg: ChatMessage) => {
      if (chatStream.loading || msg.role !== 'user') return;
      if (checkpoints.guestLimitReached && !isByokActive(byokConfig)) {
        openGuestAuthModal();
        return;
      }
      setEditingMessageId(msg.id);
      setEditingDraft(msg.text);
    },
    [byokConfig, chatStream.loading, checkpoints.guestLimitReached, openGuestAuthModal]
  );

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  }, []);

  const handleCloseChat = useCallback(() => {
    voice.cancelRecording();
    setAiChatOpen(false);
    setIsMaximized(false);
    setHistoryDrawerOpen(false);
    setAuthModalOpen(false);
    checkpoints.setConfirmClearAll(false);
    voice.setIsDraggingFile(false);
    voice.setUploadError(null);
    setEditingMessageId(null);
    setEditingDraft('');
    setActiveArtifact(null);
    setToolsMenuOpen(false);
    if (!isAuthenticated) {
      checkpoints.resetGuestEphemeralState(true);
    }
  }, [checkpoints, isAuthenticated, setAiChatOpen, voice]);

  const handleChatDialogEscape = useCallback(() => {
    if (slashMenuOpen) return setSlashMenuOpen(false);
    if (toolsMenuOpen || modelMenuOpen) {
      setToolsMenuOpen(false);
      setModelMenuOpen(false);
      return;
    }
    if (historyDrawerOpen) return setHistoryDrawerOpen(false);
    handleCloseChat();
  }, [handleCloseChat, historyDrawerOpen, modelMenuOpen, slashMenuOpen, toolsMenuOpen]);

  const chatDialogRef = useAccessibleDialog(Boolean(aiChatOpen && isMaximized), handleChatDialogEscape);
  const authDialogRef = useAccessibleDialog(Boolean(authModalOpen && !isAuthenticated), () =>
    setAuthModalOpen(false)
  );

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

  useEffect(() => {
    if (!spiderPopoverOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (spiderPopoverRef.current && !spiderPopoverRef.current.contains(ev.target as Node)) {
        setSpiderPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [spiderPopoverOpen]);

  useEffect(() => () => spiderControllerRef.current?.stop(), []);

  useEffect(() => {
    if (!aiChatOpen) {
      voice.cancelRecording();
      setIsMaximized(false);
      setDialogSize(null);
      setHistoryDrawerOpen(false);
      setAuthModalOpen(false);
      checkpoints.setConfirmClearAll(false);
      voice.setIsDraggingFile(false);
      voice.setUploadError(null);
      setEditingMessageId(null);
      setEditingDraft('');
      setActiveArtifact(null);
      setToolsMenuOpen(false);
      if (!isAuthenticated) {
        checkpoints.resetGuestEphemeralState(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiChatOpen, isAuthenticated, welcomeMessage]);

  useEffect(() => {
    const updateViewportMode = () => setIsDesktopViewport(window.innerWidth >= 768);
    updateViewportMode();
    window.addEventListener('resize', updateViewportMode);
    return () => window.removeEventListener('resize', updateViewportMode);
  }, []);

  useEffect(() => {
    const isSmallViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    document.body.style.overflow = aiChatOpen && (isMaximized || isSmallViewport) ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [aiChatOpen, isMaximized]);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0]?.id === 'welcome'
        ? [{ id: 'welcome', role: 'assistant', text: welcomeMessage }]
        : prev
    );
  }, [welcomeMessage]);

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

  useEffect(() => {
    if (!aiChatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (voice.isRecording) return voice.cancelRecording();
      if (lightboxImage) return setLightboxImage(null);
      if (editingMessageId) return cancelEditingMessage();
      if (authModalOpen) return setAuthModalOpen(false);
      if (
        historyDrawerOpen &&
        (!isMaximized || (typeof window !== 'undefined' && window.innerWidth < 768))
      ) {
        return setHistoryDrawerOpen(false);
      }
      if (activeArtifact) return setActiveArtifact(null);
      if (isMaximized) return setIsMaximized(false);
      handleCloseChat();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aiChatOpen,
    voice,
    lightboxImage,
    editingMessageId,
    cancelEditingMessage,
    authModalOpen,
    historyDrawerOpen,
    activeArtifact,
    isMaximized,
    handleCloseChat,
  ]);

  useEffect(() => {
    if (aiChatOpen && aiChatInitialPrompt) {
      const queued = aiChatInitialPrompt;
      consumeAiChatInitialPrompt();
      void chatStream.sendMessage(queued);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiChatOpen, aiChatInitialPrompt]);

  const layout = computeWidgetLayoutClasses({
    posChoice: siteSettings.aiWidgetPosition,
    viewMode,
    freeOrbit,
    aiShowInNavbar: siteSettings.aiShowInNavbar,
    panelOpen,
    isRtl,
  });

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
      const widthDelta = layout.dialogAnchoredLeft ? deltaX : -deltaX;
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
    const step = event.shiftKey ? 64 : 24;
    let width = dialogSize?.width ?? bounds.width;
    let height = dialogSize?.height ?? bounds.height;
    if (event.key === 'ArrowUp') height += step;
    if (event.key === 'ArrowDown') height -= step;
    if (event.key === 'ArrowRight') width += layout.dialogAnchoredLeft ? step : -step;
    if (event.key === 'ArrowLeft') width += layout.dialogAnchoredLeft ? -step : step;
    setDialogSize(clampDialogSize(width, height));
  };

  const modelDisplay = useMemo(
    () => resolveModelDisplayMeta(selectedModel, siteSettings.aiModel, isRtl),
    [isRtl, selectedModel, siteSettings.aiModel]
  );

  const accentHex = normalizeHexColor(siteSettings.aiAccentColor);
  const accentTextOnSolid = isLightAccent(accentHex) ? '#020617' : '#ffffff';
  const maxPromptLength = Math.min(3000, Math.max(200, siteSettings.aiMaxPromptLength || 1500));
  const composerPlaceholder = isRtl
    ? siteSettings.aiPlaceholderFa?.trim() || 'سوالت رو درباره علم، مقالات یا پارسا بنویس...'
    : siteSettings.aiPlaceholderEn?.trim() || 'Ask about science, blog articles, or Parsa...';

  return {
    isRtl,
    siteSettings,
    viewMode,
    aiChatOpen,
    setAiChatOpen,
    isAuthenticated,
    userId,
    assistantName,
    starterPrompts,
    messages,
    input,
    copiedId,
    inspectRefinedPrompt,
    setInspectRefinedPrompt,
    webScrapeEnabled,
    setWebScrapeEnabled,
    artifactModeEnabled,
    setArtifactModeEnabled,
    documentFormat,
    setDocumentFormat,
    academicConfig,
    setAcademicConfig,
    exportingDocKey,
    activeArtifact,
    setActiveArtifact,
    artifactTab,
    setArtifactTab,
    toolsMenuOpen,
    setToolsMenuOpen,
    toolsPopoverTab,
    setToolsPopoverTab,
    activeSkill,
    setActiveSkill,
    autoDisciplinesEnabled,
    projectContextDrawerOpen,
    setProjectContextDrawerOpen,
    slashMenuOpen,
    setSlashMenuOpen,
    slashFilter,
    slashSelectedIndex,
    setSlashSelectedIndex,
    acceptedProposalKeys,
    setAcceptedProposalKeys,
    privacyModalOpen,
    setPrivacyModalOpen,
    canvasOpen,
    setCanvasOpen,
    canvasContent,
    setCanvasContent,
    modelMenuOpen,
    setModelMenuOpen,
    selectedModel,
    lightboxImage,
    setLightboxImage,
    isMaximized,
    setIsMaximized,
    dialogSize,
    setDialogSize,
    isDesktopViewport,
    historyDrawerOpen,
    setHistoryDrawerOpen,
    authModalOpen,
    setAuthModalOpen,
    expandedPromptIds,
    editingMessageId,
    editingDraft,
    setEditingDraft,
    spiderPopoverOpen,
    setSpiderPopoverOpen,
    spiderProgress,
    setSpiderProgress,
    toolsMenuRef,
    modelMenuRef,
    spiderControllerRef,
    spiderPopoverRef,
    resizeWasDraggedRef,
    endRef,
    messagesScrollRef,
    shouldAutoScrollRef,
    lastScrollTopRef,
    isProgrammaticScrollRef,
    inputRef,
    editTextareaRef,
    chatDialogRef,
    authDialogRef,
    voice,
    checkpoints: guardedCheckpoints,
    chatStream,
    spiderActor,
    currentSessionId,
    projectContextData,
    accentHex,
    accentTextOnSolid,
    maxPromptLength,
    composerPlaceholder,
    intentLabels: isRtl ? INTENT_LABELS_FA : INTENT_LABELS_EN,
    layout,
    modelDisplay,
    openGuestAuthModal,
    cancelEditingMessage,
    startSpiderCrawl,
    refreshProjectContext,
    exportCurrentChatJson,
    handleClearByokKey,
    handleResetToolPrefs,
    handleInputChange,
    handleInputKeyDown,
    handleSelectSlashMenuItem,
    handleExportMessageAsDocument,
    handleSelectChatModel,
    handleOpenArtifact,
    handlePreviewCodeSnippet,
    toggleRefinedPromptTab,
    startEditingMessage,
    handleCopy,
    handleCloseChat,
    handleChatResizePointerDown,
    handleChatResizeKeyDown,
    byokConfig,
    hasByokKey: byokConfig.apiKey.trim().length > 0,
    byokProviderLabel: isRtl
      ? BYOK_PROVIDER_META[byokConfig.provider].nameFa
      : BYOK_PROVIDER_META[byokConfig.provider].nameEn,
    handleUpdateByokConfig,
    handleDisableByok,
    openByokSettings,
  };
}
