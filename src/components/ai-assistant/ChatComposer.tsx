import React from 'react';
import {
  BookOpen,
  Bot,
  Bug,
  Cpu,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Link,
  Lock,
  Mic,
  Paperclip,
  Send,
  Settings,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  MAX_VOICE_DURATION_SEC,
  VOICE_WARNING_THRESHOLD_SEC,
  formatVoiceDuration,
} from '../../utils/voiceRecorder';
import {
  CHAT_FILE_INPUT_ACCEPT,
  MAX_CHAT_ATTACHMENTS,
  type PendingChatAttachment,
} from '../../utils/chatAttachmentUtils';
import { isAcademicWriterModel } from '../../services/modelConfig';
import type { AcademicPaperConfig } from '../../services/promptEngine';
import type { AgenticDocumentFormat } from '../../utils/agenticDocumentExport';
import type { NvidiaCuoptSkillId } from '../../services/nvidiaCuoptSkills';
import type { ExtensionPreferences } from '../../services/extensions/extensionStore';
import {
  wrapUntrustedWebData,
  type SpiderCrawlOptions,
  type SpiderCrawlProgress,
} from '../../services/scraper';
import {
  projectContextStore,
  type ExternalSkillManifest,
  type SkillDefinition,
} from '../../skills';
import { AcademicConfigBar } from '../AiOrchestrationPanels';
import {
  SpiderCrawlPanel,
  SpiderQuickConfigPopover,
} from '../chat/SpiderCrawlPanel';
import { SlashCommandMenu, type SlashMenuItem } from '../skills';
import { ToolsControlPopover } from './ToolsControlPopover';

interface ChatComposerProps {
  isRtl: boolean;
  isMaximized: boolean;
  isDesktopViewport: boolean;
  loading: boolean;
  quotaCooldownSec: number;
  guestLimitReached: boolean;
  onOpenGuestAuthModal: () => void;
  input: string;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  maxPromptLength: number;
  composerPlaceholder: string;
  onInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onInputKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onAddFiles: (fileList: FileList | File[]) => Promise<void>;
  pendingAttachments: PendingChatAttachment[];
  slashMenuOpen: boolean;
  setSlashMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  slashFilter: string;
  slashSelectedIndex: number;
  setSlashSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  onSelectSlashMenuItem: (item: SlashMenuItem) => void;
  isRecording: boolean;
  recordingTimeSec: number;
  audioLevels: number[];
  onStartRecording: () => Promise<void>;
  onStopRecording: (shouldSend: boolean) => void;
  onCancelRecording: () => void;
  onSendMessage: (textToSend?: string) => Promise<void>;
  onStopActiveOrchestration: () => void;
  selectedModel: string;
  siteAiModel: string;
  academicConfig: AcademicPaperConfig;
  setAcademicConfig: React.Dispatch<React.SetStateAction<AcademicPaperConfig>>;
  spiderPopoverRef: React.RefObject<HTMLDivElement | null>;
  spiderPopoverOpen: boolean;
  setSpiderPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  spiderProgress: SpiderCrawlProgress | null;
  onStartSpiderCrawl: (opts: SpiderCrawlOptions) => void;
  onPauseSpiderCrawl: () => void;
  onResumeSpiderCrawl: () => void;
  onStopSpiderCrawl: () => void;
  onDismissSpiderCrawl: () => void;
  toolsMenuRef: React.RefObject<HTMLDivElement | null>;
  toolsMenuOpen: boolean;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toolsPopoverTab: 'tools' | 'skills' | 'settings';
  setToolsPopoverTab: React.Dispatch<
    React.SetStateAction<'tools' | 'skills' | 'settings'>
  >;
  webScrapeEnabled: boolean;
  setWebScrapeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  artifactModeEnabled: boolean;
  setArtifactModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  inspectRefinedPrompt: boolean;
  setInspectRefinedPrompt: React.Dispatch<React.SetStateAction<boolean>>;
  documentFormat: AgenticDocumentFormat | null;
  setDocumentFormat: React.Dispatch<React.SetStateAction<AgenticDocumentFormat | null>>;
  activeCuoptSkills: NvidiaCuoptSkillId[];
  setActiveCuoptSkills: React.Dispatch<React.SetStateAction<NvidiaCuoptSkillId[]>>;
  onToggleCuoptSkill: (skillId: NvidiaCuoptSkillId) => void;
  activeSkill: SkillDefinition | ExternalSkillManifest | null;
  setActiveSkill: React.Dispatch<
    React.SetStateAction<SkillDefinition | ExternalSkillManifest | null>
  >;
  autoDisciplinesEnabled: boolean;
  onToggleAutoDisciplines: () => void;
  currentSessionId: string;
  projectContextCount: { glossary: number; adrs: number };
  projectContextEnabled: boolean;
  onRefreshProjectContext: () => void;
  extensionPreferences: ExtensionPreferences;
  onSyncExtensionPreferences: (preferences: ExtensionPreferences) => void;
  onUpdateExtensionPreferences: (patch: Partial<ExtensionPreferences>) => void;
  onOpenProjectContext: () => void;
  onOpenSkillStore: () => void;
  onOpenAccountModal: () => void;
  onOpenPrivacyModal: () => void;
  onOpenHelpModal: () => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  isRtl,
  isMaximized,
  isDesktopViewport,
  loading,
  quotaCooldownSec,
  guestLimitReached,
  onOpenGuestAuthModal,
  input,
  inputRef,
  fileInputRef,
  maxPromptLength,
  composerPlaceholder,
  onInputChange,
  onInputKeyDown,
  onAddFiles,
  pendingAttachments,
  slashMenuOpen,
  setSlashMenuOpen,
  slashFilter,
  slashSelectedIndex,
  setSlashSelectedIndex,
  onSelectSlashMenuItem,
  isRecording,
  recordingTimeSec,
  audioLevels,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  onSendMessage,
  onStopActiveOrchestration,
  selectedModel,
  siteAiModel,
  academicConfig,
  setAcademicConfig,
  spiderPopoverRef,
  spiderPopoverOpen,
  setSpiderPopoverOpen,
  spiderProgress,
  onStartSpiderCrawl,
  onPauseSpiderCrawl,
  onResumeSpiderCrawl,
  onStopSpiderCrawl,
  onDismissSpiderCrawl,
  toolsMenuRef,
  toolsMenuOpen,
  setToolsMenuOpen,
  toolsPopoverTab,
  setToolsPopoverTab,
  webScrapeEnabled,
  setWebScrapeEnabled,
  artifactModeEnabled,
  setArtifactModeEnabled,
  inspectRefinedPrompt,
  setInspectRefinedPrompt,
  documentFormat,
  setDocumentFormat,
  activeCuoptSkills,
  setActiveCuoptSkills,
  onToggleCuoptSkill,
  activeSkill,
  setActiveSkill,
  autoDisciplinesEnabled,
  onToggleAutoDisciplines,
  currentSessionId,
  projectContextCount,
  projectContextEnabled,
  onRefreshProjectContext,
  extensionPreferences,
  onSyncExtensionPreferences,
  onUpdateExtensionPreferences,
  onOpenProjectContext,
  onOpenSkillStore,
  onOpenAccountModal,
  onOpenPrivacyModal,
  onOpenHelpModal,
}) => {
  const hasActiveTools =
    webScrapeEnabled ||
    artifactModeEnabled ||
    Boolean(documentFormat) ||
    activeCuoptSkills.length > 0 ||
    inspectRefinedPrompt ||
    Boolean(activeSkill) ||
    autoDisciplinesEnabled ||
    extensionPreferences.tutorModeEnabled ||
    extensionPreferences.practiceModeEnabled ||
    extensionPreferences.citationVerifierEnabled ||
    Boolean(extensionPreferences.activeAssistantId) ||
    (projectContextEnabled &&
      projectContextCount.glossary + projectContextCount.adrs > 0);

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
    <>
      {hasActiveTools && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            maskImage: isRtl
              ? 'linear-gradient(to left, #000 0%, #000 90%, transparent 100%)'
              : 'linear-gradient(to right, #000 0%, #000 90%, transparent 100%)',
          }}
          className="typo-ui mx-3.5 mb-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none [&>button]:shrink-0"
          data-testid="ai-active-tools"
        >
          {webScrapeEnabled && (
            <button
              type="button"
              onClick={() => setWebScrapeEnabled(false)}
              aria-label={isRtl ? 'خاموش کردن جستجوی وب' : 'Turn off web search'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Globe className="h-3 w-3 text-[#FF5A36]" />
              <span>Web</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {artifactModeEnabled && (
            <button
              type="button"
              onClick={() => setArtifactModeEnabled(false)}
              aria-label={isRtl ? 'خاموش کردن آرتیفکت' : 'Turn off artifacts'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Layers className="h-3 w-3 text-[#FF5A36]" />
              <span>Artifacts</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {documentFormat && (
            <button
              type="button"
              onClick={() => setDocumentFormat(null)}
              aria-label={isRtl ? 'خاموش کردن تولید فایل' : 'Turn off document generation'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <FileText className="h-3 w-3 text-[#FF5A36]" />
              <span className="typo-code magma-mono">{documentFormat.toUpperCase()}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {activeCuoptSkills.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveCuoptSkills([])}
              aria-label={isRtl ? 'پاک کردن مهارت‌های cuOpt' : 'Clear cuOpt skills'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Cpu className="h-3 w-3 text-[#22C55E]" />
              <span className="typo-code magma-mono">cuOpt {activeCuoptSkills.length}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {inspectRefinedPrompt && (
            <button
              type="button"
              onClick={() => setInspectRefinedPrompt(false)}
              aria-label={isRtl ? 'خاموش کردن دیباگ' : 'Turn off prompt inspector'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Settings className="h-3 w-3 text-[#FF5A36]" />
              <span>Debug</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {activeSkill && (
            <button
              type="button"
              onClick={() => setActiveSkill(null)}
              aria-label={isRtl ? 'خروج از مهارت فعال' : 'Exit active skill'}
              className="magma-pill-3d inline-flex max-w-[150px] items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Sparkles className="h-3 w-3 shrink-0 text-[#FF5A36]" />
              <span className="truncate">
                {'command' in activeSkill && activeSkill.command
                  ? activeSkill.command
                  : isRtl
                    ? 'مهارت فعال'
                    : 'Active skill'}
              </span>
              <X className="h-2.5 w-2.5 shrink-0 text-[#8E8E9E]" />
            </button>
          )}
          {autoDisciplinesEnabled && (
            <button
              type="button"
              onClick={onToggleAutoDisciplines}
              aria-label={
                isRtl ? 'خاموش کردن انضباط خودکار' : 'Turn off auto disciplines'
              }
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Cpu className="h-3 w-3 text-[#FF5A36]" />
              <span>{isRtl ? 'انضباط خودکار' : 'Auto-discipline'}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {projectContextEnabled &&
            projectContextCount.glossary + projectContextCount.adrs > 0 && (
              <button
                type="button"
                onClick={() => {
                  projectContextStore.toggleEnabled(currentSessionId, false);
                  onRefreshProjectContext();
                }}
                aria-label={
                  isRtl ? 'خاموش کردن زمینه پروژه' : 'Turn off project context'
                }
                className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
              >
                <FileText className="h-3 w-3 text-[#FF5A36]" />
                <span>{isRtl ? 'زمینه' : 'Context'}</span>
                <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
              </button>
            )}
          {extensionPreferences.activeAssistantId && (
            <button
              type="button"
              onClick={() => onUpdateExtensionPreferences({ activeAssistantId: null })}
              aria-label={
                isRtl ? 'حذف دستیار انتخاب‌شده' : 'Clear selected assistant'
              }
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Bot className="h-3 w-3 text-[#FF5A36]" />
              <span>{isRtl ? 'دستیار سفارشی' : 'Custom assistant'}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {extensionPreferences.tutorModeEnabled && (
            <button
              type="button"
              onClick={() => onUpdateExtensionPreferences({ tutorModeEnabled: false })}
              aria-label={isRtl ? 'خاموش کردن حالت تدریس' : 'Turn off tutor mode'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <GraduationCap className="h-3 w-3 text-[#FF5A36]" />
              <span>{isRtl ? 'تدریس' : 'Tutor'}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {extensionPreferences.practiceModeEnabled && (
            <button
              type="button"
              onClick={() => onUpdateExtensionPreferences({ practiceModeEnabled: false })}
              aria-label={isRtl ? 'خاموش کردن حالت تمرین' : 'Turn off practice mode'}
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <BookOpen className="h-3 w-3 text-[#FF5A36]" />
              <span>{isRtl ? 'تمرین' : 'Practice'}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
          {extensionPreferences.citationVerifierEnabled && (
            <button
              type="button"
              onClick={() =>
                onUpdateExtensionPreferences({ citationVerifierEnabled: false })
              }
              aria-label={
                isRtl ? 'خاموش کردن بررسی ارجاعات' : 'Turn off citation checks'
              }
              className="magma-pill-3d inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[#EAEAEE]"
            >
              <Link className="h-3 w-3 text-[#FF5A36]" />
              <span>{isRtl ? 'ارجاع' : 'Citations'}</span>
              <X className="h-2.5 w-2.5 text-[#8E8E9E]" />
            </button>
          )}
        </div>
      )}

      {!guestLimitReached &&
        isAcademicWriterModel(
          selectedModel === 'auto' ? siteAiModel : selectedModel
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
          onPause={onPauseSpiderCrawl}
          onResume={onResumeSpiderCrawl}
          onStop={onStopSpiderCrawl}
          onDismiss={onDismissSpiderCrawl}
          onOpenAuth={onOpenGuestAuthModal}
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
            void onSendMessage(promptText);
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
              <p className="typo-heading font-semibold text-[#F6F6F9]">
                {isRtl
                  ? 'سقف ۱ سوال رایگان مهمان تکمیل شد'
                  : 'Free guest limit reached (1 question)'}
              </p>
              <p className="typo-ui text-[11px] leading-relaxed text-[#A6A6B4]">
                {isRtl
                  ? 'کاربران عضو به‌صورت کاملاً آزاد و نامحدود می‌توانند با هوش مصنوعی گفتگو کنند و تاریخچه چت داشته باشند.'
                  : 'Sign in or create a free account for unlimited AI chat and saved conversation history.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="ai-guest-limit-login-btn"
            onClick={onOpenGuestAuthModal}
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
                className={`typo-hud magma-mono text-xs font-semibold tabular-nums ${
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
              onClick={onCancelRecording}
              aria-label={isRtl ? 'لغو ضبط صدا' : 'Cancel recording'}
              className="magma-key-indented inline-flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
            >
              <X className="h-3.5 w-3.5" />
              <span>{isRtl ? 'لغو' : 'Cancel'}</span>
            </button>
            <button
              type="button"
              data-testid="ai-voice-send-btn"
              onClick={() => onStopRecording(true)}
              aria-label={isRtl ? 'ارسال پیام صوتی' : 'Send voice message'}
              className="magma-send-3d inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isRtl ? 'ارسال صدا' : 'Send Voice'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative flex shrink-0 flex-col bg-[#07070A] px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSendMessage();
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
                  void onAddFiles(e.target.files);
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
                  onSelect={onSelectSlashMenuItem}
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
                onChange={onInputChange}
                onKeyDown={(e) => {
                  onInputKeyDown(e);
                  const isImeConfirmation =
                    e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229;
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !isImeConfirmation &&
                    !e.defaultPrevented
                  ) {
                    e.preventDefault();
                    void onSendMessage();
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
                    void onAddFiles(pastedFiles);
                  }
                }}
                placeholder={
                  isDesktopViewport
                    ? activePlaceholder
                    : isRtl
                      ? 'پیامتان را بنویسید...'
                      : 'Write a message...'
                }
                aria-label={
                  isRtl ? 'متن پیام برای دستیار هوشمند' : 'Message for the AI assistant'
                }
                aria-describedby="ai-composer-shortcuts"
                maxLength={maxPromptLength}
                className={`typo-chat max-h-[120px] min-h-[36px] w-full resize-none overflow-y-auto border-0 !border-0 bg-transparent px-1.5 py-1 text-[15px] leading-6 text-[#F4F4F7] placeholder:text-[#787888] outline-none !outline-none ring-0 !ring-0 shadow-none !shadow-none focus:border-0 focus:!border-0 focus:outline-none focus:!outline-none focus:ring-0 focus:!ring-0 focus:shadow-none sm:text-[14px] ${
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
                <ToolsControlPopover
                  toolsMenuRef={toolsMenuRef}
                  toolsMenuOpen={toolsMenuOpen}
                  setToolsMenuOpen={setToolsMenuOpen}
                  toolsPopoverTab={toolsPopoverTab}
                  setToolsPopoverTab={setToolsPopoverTab}
                  isRtl={isRtl}
                  isMaximized={isMaximized}
                  loading={loading}
                  webScrapeEnabled={webScrapeEnabled}
                  setWebScrapeEnabled={setWebScrapeEnabled}
                  artifactModeEnabled={artifactModeEnabled}
                  setArtifactModeEnabled={setArtifactModeEnabled}
                  inspectRefinedPrompt={inspectRefinedPrompt}
                  documentFormat={documentFormat}
                  setDocumentFormat={setDocumentFormat}
                  activeCuoptSkills={activeCuoptSkills}
                  onToggleCuoptSkill={onToggleCuoptSkill}
                  pendingAttachmentsCount={pendingAttachments.length}
                  activeSkill={activeSkill}
                  setActiveSkill={setActiveSkill}
                  autoDisciplinesEnabled={autoDisciplinesEnabled}
                  onToggleAutoDisciplines={onToggleAutoDisciplines}
                  projectContextCount={projectContextCount}
                  projectContextEnabled={projectContextEnabled}
                  extensionPreferences={extensionPreferences}
                  onSyncExtensionPreferences={onSyncExtensionPreferences}
                  onOpenProjectContext={onOpenProjectContext}
                  onOpenSkillStore={onOpenSkillStore}
                  onOpenAccountModal={onOpenAccountModal}
                  onOpenPrivacyModal={onOpenPrivacyModal}
                  onOpenHelpModal={onOpenHelpModal}
                />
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
                      isRtl
                        ? 'خزنده وب بدون توکن (Spider Crawl)'
                        : 'Zero-Token Spider Crawl'
                    }
                    title={
                      isRtl
                        ? 'خزنده وب بدون توکن (Spider Crawl)'
                        : 'Zero-Token Spider Crawl'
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
                    onStartCrawl={onStartSpiderCrawl}
                  />
                </div>
              </div>
              <div className="flex shrink-0 flex-row items-center gap-2">
                <button
                  type="button"
                  data-testid="ai-voice-mic-btn"
                  disabled={loading || quotaCooldownSec > 0}
                  onClick={() => void onStartRecording()}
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
                    onClick={onStopActiveOrchestration}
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
      )}
    </>
  );
};
