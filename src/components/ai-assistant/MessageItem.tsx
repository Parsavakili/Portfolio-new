import React, { Suspense, lazy } from 'react';
import {
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import type { SpecializedModeId } from '../../services/orchestrator';
import type { AcademicPaperConfig } from '../../services/promptEngine';
import {
  formatAttachmentSize,
  type PendingChatAttachment,
} from '../../utils/chatAttachmentUtils';
import {
  type AgenticDocumentFormat,
  extractDocumentDeliverables,
} from '../../utils/export/sharedTemplate';
import {
  type ChatArtifact,
  type ChatArtifactType,
  parseArtifactsFromMarkdown,
} from '../../utils/chatArtifacts';
import type { LightboxImageState } from './markdownSafeMedia';
import { MessageActionToolbar } from '../chat';
import { MAGMA_EMBER_ACCENT } from '../chat/MagmaMascot';
import { normalizePersianMarkdown } from './markdownNormalize';
import { MessageExportBar } from './MessageExportBar';
import { detectMessageDirection } from './messageDirection';
import type { ChatLoadingStep, ChatMessage } from './types';

const LazyMarkdownRenderer = lazy(() => import('./MarkdownRenderer'));
const LazyMathMarkdown = lazy(() => import('./MathMarkdown'));
const LazySymphonyOrchestrationView = lazy(() =>
  import('../AiOrchestrationPanels').then((m) => ({ default: m.SymphonyOrchestrationView }))
);
const LazyAutonomousAgentChecklistView = lazy(() =>
  import('../AiOrchestrationPanels').then((m) => ({ default: m.AutonomousAgentChecklistView }))
);
const LazyAcademicPaperProgressTracker = lazy(() =>
  import('../AiOrchestrationPanels').then((m) => ({ default: m.AcademicPaperProgressTracker }))
);
const LazyAcademicPaperActionBar = lazy(() =>
  import('../AiOrchestrationPanels').then((m) => ({ default: m.AcademicPaperActionBar }))
);
const LazyArtifactInlineCard = lazy(() =>
  import('../ArtifactPreviewPanel').then((m) => ({ default: m.ArtifactInlineCard }))
);
const LazyChatWebMediaCards = lazy(() =>
  import('../ChatWebMediaCards').then((m) => ({ default: m.ChatWebMediaCards }))
);
const LazyDebugInspectorPanel = lazy(() =>
  import('../DebugInspectorPanel').then((m) => ({ default: m.DebugInspectorPanel }))
);
const LazyDocumentDeliverableCard = lazy(() =>
  import('../DocumentDeliverableCard').then((m) => ({ default: m.DocumentDeliverableCard }))
);
const LazyVoiceMessageBubble = lazy(() =>
  import('../VoiceMessageBubble').then((m) => ({ default: m.VoiceMessageBubble }))
);
const LazyMessageLivingProposals = lazy(() =>
  import('./MessageLivingProposals').then((m) => ({ default: m.MessageLivingProposals }))
);

const LATEX_MATH_TOKEN_RE = /\$\$|\$[^\s$\n][^$\n]*\$|\\\[|\\\(|\\begin\{/;

interface MessageItemProps {
  message: ChatMessage;
  idx: number;
  messages: ChatMessage[];
  isRtl: boolean;
  loading: boolean;
  loadingStep: ChatLoadingStep;
  orchestratingSpecialists: string[];
  scrapingDomains: string[];
  quotaCooldownSec: number;
  guestLimitReached: boolean;
  editingMessageId: string | null;
  editingDraft: string;
  setEditingDraft: React.Dispatch<React.SetStateAction<string>>;
  editTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  storedPayloadsForMsg: PendingChatAttachment[];
  maxPromptLength: number;
  accentHex: string;
  accentTextOnSolid: string;
  inspectRefinedPrompt: boolean;
  expandedPromptIds: Record<string, boolean>;
  toggleRefinedPromptTab: (messageId: string) => void;
  activeArtifact: ChatArtifact | null;
  academicConfig: AcademicPaperConfig;
  exportingDocKey: string | null;
  copiedId: string | null;
  currentSessionId: string;
  acceptedProposalKeys: Set<string>;
  onAcceptProposalKey: (key: string) => void;
  onRefreshProjectContext: () => void;
  aiShowIntentBadge: boolean;
  intentLabels: Record<string, string>;
  onSetLightboxImage: (img: LightboxImageState) => void;
  onPreviewCodeSnippet: (type: ChatArtifactType, code: string) => void;
  onOpenArtifact: (artifact: ChatArtifact, initialTab?: 'preview' | 'code') => void;
  onStopActiveOrchestration: () => void;
  onResolveAgentConfirmation: (approved: boolean) => void;
  onResumeOrchestrationJob: (jobId: string, mode: SpecializedModeId) => void;
  onStartEditingMessage: (msg: ChatMessage) => void;
  onCancelEditingMessage: () => void;
  onSaveEditedMessage: (messageId: string) => Promise<void>;
  onRetryErrorMessage: (errorIndex: number) => Promise<void>;
  onExportMessageAsDocument: (
    msgId: string,
    format: AgenticDocumentFormat,
    markdownText: string
  ) => Promise<void>;
  onCopy: (id: string, text: string) => void;
  onOpenCanvas: (text: string) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message: m,
  idx,
  messages,
  isRtl,
  loading,
  loadingStep,
  orchestratingSpecialists,
  scrapingDomains,
  quotaCooldownSec,
  guestLimitReached,
  editingMessageId,
  editingDraft,
  setEditingDraft,
  editTextareaRef,
  storedPayloadsForMsg,
  maxPromptLength,
  accentHex,
  accentTextOnSolid,
  inspectRefinedPrompt,
  expandedPromptIds,
  toggleRefinedPromptTab,
  activeArtifact,
  academicConfig,
  exportingDocKey,
  copiedId,
  currentSessionId,
  acceptedProposalKeys,
  onAcceptProposalKey,
  onRefreshProjectContext,
  aiShowIntentBadge,
  intentLabels,
  onSetLightboxImage,
  onPreviewCodeSnippet,
  onOpenArtifact,
  onStopActiveOrchestration,
  onResolveAgentConfirmation,
  onResumeOrchestrationJob,
  onStartEditingMessage,
  onCancelEditingMessage,
  onSaveEditedMessage,
  onRetryErrorMessage,
  onExportMessageAsDocument,
  onCopy,
  onOpenCanvas,
}) => {
  const textToCheck = m.transcribedText || m.text || '';
  const isMsgRTL = textToCheck
    ? detectMessageDirection(textToCheck) === 'rtl'
    : isRtl;
  const isEditingThis = m.role === 'user' && editingMessageId === m.id;
  const canSaveEdit =
    !loading && (editingDraft.trim().length > 0 || storedPayloadsForMsg.length > 0);
  const hasFollowingMessages = idx < messages.length - 1;

  return (
    <div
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
              {isRtl
                ? 'Enter ارسال · Shift+Enter خط جدید'
                : 'Enter to send · Shift+Enter newline'}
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
                  void onSaveEditedMessage(m.id);
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onCancelEditingMessage();
              }
            }}
            rows={Math.min(6, Math.max(2, editingDraft.split('\n').length))}
            maxLength={maxPromptLength}
            aria-label={isRtl ? 'متن اصلاح‌شده پیام' : 'Edited message text'}
            className={`typo-chat w-full resize-none rounded-xl border border-[#3E4451] bg-[#0D1117] px-3 py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none sm:text-xs ${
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
                onClick={onCancelEditingMessage}
                className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                {isRtl ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="ai-edit-message-save"
                disabled={!canSaveEdit}
                onClick={() => void onSaveEditedMessage(m.id)}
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
                <Suspense fallback={null}>
                  <LazyDebugInspectorPanel
                    debugMeta={m.debugMeta}
                    refinedPrompt={m.refinedPrompt}
                    intent={m.intent}
                    isExpanded={Boolean(expandedPromptIds[m.id])}
                    onToggle={() => toggleRefinedPromptTab(m.id)}
                    isRtl={isRtl}
                  />
                </Suspense>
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
                  <Suspense fallback={<p className="typo-chat">{m.transcribedText || m.text}</p>}>
                    <LazyVoiceMessageBubble
                      audioUrl={m.audioUrl}
                      durationSec={m.voiceDurationSec}
                      transcribedText={m.transcribedText}
                      fallbackText={m.text}
                      isTranscribing={
                        loading && !m.transcribedText && idx === messages.length - 1
                      }
                      isRtl={isRtl}
                    />
                  </Suspense>
                ) : (
                  <p
                    dir={isMsgRTL ? 'rtl' : 'ltr'}
                    style={{
                      direction: isMsgRTL ? 'rtl' : 'ltr',
                      textAlign: isMsgRTL ? 'right' : 'left',
                    }}
                    className="typo-chat whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]"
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
                className={`ai-chat-prose ${
                  m.orchestrationData?.mode === 'academic-writer'
                    ? 'ai-chat-prose--academic typo-editorial'
                    : 'typo-chat'
                } min-w-0 max-w-full ${
                  isMsgRTL ? 'text-right' : 'text-left'
                } text-[14px] leading-[1.75] text-[#EAEAEE] [overflow-wrap:anywhere]`}
              >
                {m.orchestrationData?.mode === 'symphony-orchestrator' && (
                  <Suspense fallback={null}>
                    <LazySymphonyOrchestrationView
                      state={m.orchestrationData}
                      isStreaming={m.isStreaming}
                      isRtl={isRtl}
                      onStopSymphony={
                        m.isStreaming ? onStopActiveOrchestration : undefined
                      }
                      onResumeCheckpoint={(jobId) =>
                        onResumeOrchestrationJob(jobId, 'symphony-orchestrator')
                      }
                    />
                  </Suspense>
                )}
                {m.orchestrationData?.mode === 'autonomous-agent' && (
                  <Suspense fallback={null}>
                    <LazyAutonomousAgentChecklistView
                      state={m.orchestrationData}
                      isStreaming={m.isStreaming}
                      isRtl={isRtl}
                      onStopAgent={m.isStreaming ? onStopActiveOrchestration : undefined}
                      onResolveConfirmation={onResolveAgentConfirmation}
                      onResumeAgent={(jobId) =>
                        onResumeOrchestrationJob(jobId, 'autonomous-agent')
                      }
                    />
                  </Suspense>
                )}
                {m.orchestrationData?.mode === 'academic-writer' && (
                  <Suspense fallback={null}>
                    <LazyAcademicPaperProgressTracker
                      state={m.orchestrationData}
                      isStreaming={m.isStreaming}
                      isRtl={isRtl}
                      onStopPaper={m.isStreaming ? onStopActiveOrchestration : undefined}
                      onResumePaper={(jobId) =>
                        onResumeOrchestrationJob(jobId, 'academic-writer')
                      }
                    />
                  </Suspense>
                )}
                {m.text ? (
                  (() => {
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
                              <Suspense key={docSeg.deliverable.id} fallback={null}>
                                <LazyDocumentDeliverableCard
                                  deliverable={docSeg.deliverable}
                                  isRtl={isRtl}
                                />
                              </Suspense>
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
                              {parsed.segments.map((seg, segIdx) => {
                                if (seg.kind === 'markdown') {
                                  const normalized = normalizePersianMarkdown(seg.content);
                                  const plainFallback = (
                                    <div
                                      dir={isMsgRTL ? 'rtl' : 'ltr'}
                                      className="whitespace-pre-wrap text-sm leading-relaxed text-[#D4D4D4] [overflow-wrap:anywhere]"
                                    >
                                      {seg.content}
                                    </div>
                                  );
                                  if (LATEX_MATH_TOKEN_RE.test(seg.content)) {
                                    return (
                                      <Suspense
                                        key={`${m.id}-md-${docSegIdx}-${segIdx}`}
                                        fallback={plainFallback}
                                      >
                                        <LazyMathMarkdown
                                          isRTL={isMsgRTL}
                                          onOpenLightbox={onSetLightboxImage}
                                          onPreviewCodeSnippet={onPreviewCodeSnippet}
                                        >
                                          {normalized}
                                        </LazyMathMarkdown>
                                      </Suspense>
                                    );
                                  }
                                  return (
                                    <Suspense
                                      key={`${m.id}-md-${docSegIdx}-${segIdx}`}
                                      fallback={plainFallback}
                                    >
                                      <LazyMarkdownRenderer
                                        isRTL={isMsgRTL}
                                        onOpenLightbox={onSetLightboxImage}
                                        onPreviewCodeSnippet={onPreviewCodeSnippet}
                                      >
                                        {normalized}
                                      </LazyMarkdownRenderer>
                                    </Suspense>
                                  );
                                }
                                return (
                                  <Suspense key={seg.artifact.id} fallback={null}>
                                    <LazyArtifactInlineCard
                                      artifact={seg.artifact}
                                      isActive={activeArtifact?.id === seg.artifact.id}
                                      isRtl={isRtl}
                                      onOpen={onOpenArtifact}
                                    />
                                  </Suspense>
                                );
                              })}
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
                        {m.isSyncing && (
                          <div
                            data-testid="ai-background-sync-indicator"
                            className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-amber-300/90"
                          >
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            <span>
                              {isRtl
                                ? 'در حال دریافت ادامه پاسخ از پس‌زمینه...'
                                : 'Syncing response from background...'}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()
                ) : m.isStreaming || m.isSyncing ? (
                  <span
                    data-testid={
                      m.isSyncing || loadingStep === 'syncing'
                        ? 'ai-background-sync-indicator'
                        : 'ai-live-stage-indicator'
                    }
                    className="inline-flex items-center gap-2 text-xs font-medium"
                    style={{
                      color:
                        m.isSyncing || loadingStep === 'syncing'
                          ? '#FCD34D'
                          : loadingStep === 'searching' || loadingStep === 'scraping'
                            ? '#A7F3D0'
                            : MAGMA_EMBER_ACCENT,
                    }}
                  >
                    {m.isSyncing || loadingStep === 'syncing' ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : loadingStep === 'searching' || loadingStep === 'scraping' ? (
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                    ) : loadingStep === 'orchestrating' ||
                      loadingStep === 'synthesizing' ? (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    )}
                    <span>
                      {m.isSyncing || loadingStep === 'syncing'
                        ? isRtl
                          ? 'در حال دریافت ادامه پاسخ از پس‌زمینه...'
                          : 'Syncing response from background...'
                        : loadingStep === 'refining'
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
                  <Suspense fallback={null}>
                    <LazyChatWebMediaCards
                      media={m.webMedia}
                      isRtl={isRtl}
                      onOpenLightbox={onSetLightboxImage}
                    />
                  </Suspense>
                )}
                {!m.isStreaming &&
                  !m.isError &&
                  m.orchestrationData?.mode === 'academic-writer' &&
                  m.text.trim().length > 0 && (
                    <Suspense fallback={null}>
                      <LazyAcademicPaperActionBar
                        markdownText={m.text}
                        config={m.orchestrationData.academicConfig ?? academicConfig}
                        bibtex={m.orchestrationData.bibtex}
                        isRtl={isRtl}
                        busyKey={exportingDocKey}
                        messageId={m.id}
                        onExportPdf={() =>
                          void onExportMessageAsDocument(m.id, 'pdf', m.text)
                        }
                        onExportDocx={() =>
                          void onExportMessageAsDocument(m.id, 'docx', m.text)
                        }
                      />
                    </Suspense>
                  )}
                {!m.isStreaming &&
                  !m.isError &&
                  m.role === 'assistant' &&
                  m.text &&
                  /```proposal:(glossary|adr)/i.test(m.text) && (
                    <Suspense fallback={null}>
                      <LazyMessageLivingProposals
                        messageId={m.id}
                        text={m.text}
                        currentSessionId={currentSessionId}
                        isRtl={isRtl}
                        acceptedProposalKeys={acceptedProposalKeys}
                        onAcceptProposalKey={onAcceptProposalKey}
                        onRefreshProjectContext={onRefreshProjectContext}
                      />
                    </Suspense>
                  )}
              </div>
            )}

            {m.role === 'assistant' && m.isError && (
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-rose-500/20 pt-1.5 text-[10px]">
                <button
                  type="button"
                  disabled={loading || quotaCooldownSec > 0}
                  onClick={() => void onRetryErrorMessage(idx)}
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
              <details
                className="mt-2 rounded-md border border-rose-500/25 bg-black/20 p-2 text-[10px] text-rose-100"
                dir="ltr"
              >
                <summary className="cursor-pointer font-semibold">
                  AI request diagnostics
                </summary>
                <dl className="typo-code mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 font-mono">
                  <dt>model</dt>
                  <dd className="break-all">{m.diagnostic.internalModelId}</dd>
                  <dt>provider / slot</dt>
                  <dd className="break-all">
                    {m.diagnostic.provider} / {m.diagnostic.apiKeySlot}
                  </dd>
                  <dt>endpoint</dt>
                  <dd className="break-all">{m.diagnostic.endpoint}</dd>
                  <dt>stage / layer</dt>
                  <dd>
                    {m.diagnostic.stage} / {m.diagnostic.failingLayer}
                  </dd>
                  <dt>HTTP / elapsed</dt>
                  <dd>
                    {m.diagnostic.httpStatus ?? '—'} /{' '}
                    {m.diagnostic.elapsedSeconds.toFixed(2)}s
                  </dd>
                  <dt>fallback</dt>
                  <dd>{m.diagnostic.fallbackUsed ? 'used' : 'not used'}</dd>
                  <dt>upstream</dt>
                  <dd className="break-words">{m.diagnostic.upstreamError}</dd>
                </dl>
              </details>
            )}

            {(m.failoverNotice ||
              m.debugMeta?.failoverNotice ||
              m.routePath === 'gemini-failover' ||
              m.routePath === 'vercel-failover') && (
              <div
                data-testid="ai-failover-notice"
                className="typo-hud mt-2 inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200"
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                <span>
                  {m.failoverNotice ||
                    m.debugMeta?.failoverNotice ||
                    (m.routePath === 'gemini-failover'
                      ? isRtl
                        ? 'پاسخ از طریق مسیر پشتیبان سریع Gemini بازیابی شد.'
                        : 'Recovered automatically via fast Gemini failover.'
                      : isRtl
                        ? 'ارسال از مسیر پشتیبان Vercel انجام شد.'
                        : 'Completed via Vercel failover path.')}
                </span>
              </div>
            )}

            {m.role === 'assistant' &&
              m.id !== 'welcome' &&
              !m.isError &&
              !m.isStreaming &&
              m.text.trim().length > 0 && (
                <MessageExportBar
                  message={m}
                  isRtl={isRtl}
                  aiShowIntentBadge={aiShowIntentBadge}
                  intentLabels={intentLabels}
                  exportingDocKey={exportingDocKey}
                  copiedId={copiedId}
                  onExportMessageAsDocument={onExportMessageAsDocument}
                  onCopy={onCopy}
                />
              )}
          </div>
          {m.id !== 'welcome' && !m.isStreaming && !m.isError && m.text.trim().length > 0 && (
            <MessageActionToolbar
              messageId={m.id}
              text={m.text}
              role={m.role}
              isRtl={isRtl}
              isDeterministic={Boolean(m.intent === 'exact_match')}
              crawledPagesCount={m.webMedia ? m.webMedia.sources?.length : undefined}
              onCopy={() => onCopy(m.id, m.text)}
              onRegenerate={
                m.role === 'assistant' ? () => void onRetryErrorMessage(idx) : undefined
              }
              onOpenCanvas={
                m.role === 'assistant' ? () => onOpenCanvas(m.text) : undefined
              }
            />
          )}

          {m.role === 'user' && (
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-400"
            >
              {m.isEdited && (
                <span className="text-slate-500">{isRtl ? 'اصلاح‌شده' : 'Edited'}</span>
              )}
              <button
                type="button"
                data-testid="ai-edit-message-btn"
                disabled={loading || guestLimitReached}
                onClick={() => onStartEditingMessage(m)}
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
            </div>
          )}
        </>
      )}
    </div>
  );
};
