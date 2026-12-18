import React from 'react';
import { FileText, Globe, Loader2, Sparkles, X } from 'lucide-react';
import { shouldAutoScrollContainer } from '../../utils/chatDirection';
import {
  formatAttachmentSize,
  type PendingChatAttachment,
} from '../../utils/chatAttachmentUtils';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import type { ChatArtifact, ChatArtifactType } from '../../utils/chatArtifacts';
import type { SpecializedModeId } from '../../services/orchestrator';
import type { AcademicPaperConfig } from '../../services/promptEngine';
import type { LightboxImageState } from '../ChatWebMediaCards';
import { OfflineStatusBar } from '../chat';
import { MAGMA_EMBER_ACCENT } from '../chat/MagmaMascot';
import { MessageItem } from './MessageItem';
import type { ChatLoadingStep, ChatMessage } from './types';

interface ChatMessageListProps {
  isRtl: boolean;
  isAuthenticated: boolean;
  guestLimitReached: boolean;
  onOpenGuestAuthModal: () => void;
  messagesScrollRef: React.RefObject<HTMLDivElement | null>;
  endRef: React.RefObject<HTMLDivElement | null>;
  shouldAutoScrollRef: React.MutableRefObject<boolean>;
  lastScrollTopRef: React.MutableRefObject<number>;
  isProgrammaticScrollRef: React.MutableRefObject<boolean>;
  messages: ChatMessage[];
  loading: boolean;
  loadingStep: ChatLoadingStep;
  orchestratingSpecialists: string[];
  scrapingDomains: string[];
  quotaCooldownSec: number;
  setQuotaCooldownSec: React.Dispatch<React.SetStateAction<number>>;
  editingMessageId: string | null;
  editingDraft: string;
  setEditingDraft: React.Dispatch<React.SetStateAction<string>>;
  editTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  attachmentPayloadsRef: React.MutableRefObject<Map<string, PendingChatAttachment[]>>;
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
  aiShowStarterPrompts: boolean;
  starterPrompts: string[];
  input: string;
  intentLabels: Record<string, string>;
  uploadError: string | null;
  setUploadError: React.Dispatch<React.SetStateAction<string | null>>;
  pendingAttachments: PendingChatAttachment[];
  onRemovePendingAttachment: (id: string) => void;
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
  onSendStarterPrompt: (prompt: string) => void;
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  isRtl,
  isAuthenticated,
  guestLimitReached,
  onOpenGuestAuthModal,
  messagesScrollRef,
  endRef,
  shouldAutoScrollRef,
  lastScrollTopRef,
  isProgrammaticScrollRef,
  messages,
  loading,
  loadingStep,
  orchestratingSpecialists,
  scrapingDomains,
  quotaCooldownSec,
  setQuotaCooldownSec,
  editingMessageId,
  editingDraft,
  setEditingDraft,
  editTextareaRef,
  attachmentPayloadsRef,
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
  aiShowStarterPrompts,
  starterPrompts,
  input,
  intentLabels,
  uploadError,
  setUploadError,
  pendingAttachments,
  onRemovePendingAttachment,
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
  onSendStarterPrompt,
}) => {
  return (
    <>
      <OfflineStatusBar isRtl={isRtl} />
      {!isAuthenticated && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          data-testid="ai-guest-banner"
          className={`magma-surface-sunken mx-3 mt-2 mb-1 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[10.5px] ${
            guestLimitReached ? 'border-rose-500/35 text-rose-200' : 'text-[#A6A6B4]'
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
            onClick={onOpenGuestAuthModal}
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
        {messages.map((m, idx) => (
          <MessageItem
            key={m.id}
            message={m}
            idx={idx}
            messages={messages}
            isRtl={isRtl}
            loading={loading}
            loadingStep={loadingStep}
            orchestratingSpecialists={orchestratingSpecialists}
            scrapingDomains={scrapingDomains}
            quotaCooldownSec={quotaCooldownSec}
            guestLimitReached={guestLimitReached}
            editingMessageId={editingMessageId}
            editingDraft={editingDraft}
            setEditingDraft={setEditingDraft}
            editTextareaRef={editTextareaRef}
            storedPayloadsForMsg={attachmentPayloadsRef.current.get(m.id) ?? []}
            maxPromptLength={maxPromptLength}
            accentHex={accentHex}
            accentTextOnSolid={accentTextOnSolid}
            inspectRefinedPrompt={inspectRefinedPrompt}
            expandedPromptIds={expandedPromptIds}
            toggleRefinedPromptTab={toggleRefinedPromptTab}
            activeArtifact={activeArtifact}
            academicConfig={academicConfig}
            exportingDocKey={exportingDocKey}
            copiedId={copiedId}
            currentSessionId={currentSessionId}
            acceptedProposalKeys={acceptedProposalKeys}
            onAcceptProposalKey={onAcceptProposalKey}
            onRefreshProjectContext={onRefreshProjectContext}
            aiShowIntentBadge={aiShowIntentBadge}
            intentLabels={intentLabels}
            onSetLightboxImage={onSetLightboxImage}
            onPreviewCodeSnippet={onPreviewCodeSnippet}
            onOpenArtifact={onOpenArtifact}
            onStopActiveOrchestration={onStopActiveOrchestration}
            onResolveAgentConfirmation={onResolveAgentConfirmation}
            onResumeOrchestrationJob={onResumeOrchestrationJob}
            onStartEditingMessage={onStartEditingMessage}
            onCancelEditingMessage={onCancelEditingMessage}
            onSaveEditedMessage={onSaveEditedMessage}
            onRetryErrorMessage={onRetryErrorMessage}
            onExportMessageAsDocument={onExportMessageAsDocument}
            onCopy={onCopy}
            onOpenCanvas={onOpenCanvas}
          />
        ))}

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
      {aiShowStarterPrompts &&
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
                onClick={() => onSendStarterPrompt(q)}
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
                onClick={() => onRemovePendingAttachment(att.id)}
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
    </>
  );
};
