import type React from 'react';
import type { SpecializedModeId } from '../../../services/orchestrator';
import type { TierActorContext } from '../../../services/tiers';
import type { AcademicPaperConfig } from '../../../services/promptEngine';
import type { PendingChatAttachment } from '../../../utils/chatAttachmentUtils';
import type { AgenticDocumentFormat } from '../../../utils/agenticDocumentExport';
import type { SpiderCrawlOptions } from '../../../services/scraper';
import type { SkillDefinition } from '../../../skills/registry';
import type { ExternalSkillManifest } from '../../../skills/externalCatalog';
import type { AiRoutingMode } from '../../../utils/aiBackendRouting';
import type { ByokConfig } from '../../../features/byok/types';
import type {
  ChatAudioInput,
  ChatAuthSnapshot,
  ChatMessage,
  ChatPageContext,
  OrchestrationJobTarget,
} from '../types';

export interface UseAiChatStreamArgs {
  language: string;
  isRtl: boolean;
  aiMaxHistoryTurns: number;
  aiRoutingMode?: AiRoutingMode;
  aiThinkingLevel?: string;
  byokConfig?: ByokConfig;
  siteAiModel: string;
  selectedModel: string;
  webScrapeEnabled: boolean;
  artifactModeEnabled: boolean;
  documentFormat: AgenticDocumentFormat | null;
  academicConfig: AcademicPaperConfig;
  activeSkill: SkillDefinition | ExternalSkillManifest | null;
  setActiveSkill: React.Dispatch<
    React.SetStateAction<SkillDefinition | ExternalSkillManifest | null>
  >;
  autoDisciplinesEnabled: boolean;
  spiderActor: TierActorContext;
  guestLimitReached: boolean;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  pendingAttachments: PendingChatAttachment[];
  setPendingAttachments: React.Dispatch<React.SetStateAction<PendingChatAttachment[]>>;
  setUploadError: React.Dispatch<React.SetStateAction<string | null>>;
  editingDraft: string;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  messagesRef: React.MutableRefObject<ChatMessage[]>;
  activeSessionIdRef: React.MutableRefObject<string>;
  authStateRef: React.MutableRefObject<ChatAuthSnapshot>;
  orchestrationJobPromptsRef: React.MutableRefObject<
    Record<string, OrchestrationJobTarget>
  >;
  attachmentPayloadsRef: React.MutableRefObject<Map<string, PendingChatAttachment[]>>;
  shouldAutoScrollRef: React.MutableRefObject<boolean>;
  setGuestRemaining: React.Dispatch<React.SetStateAction<number>>;
  setExpandedPromptIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSpiderPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  startSpiderCrawl: (opts: SpiderCrawlOptions) => void;
  persistSessionMessages: (
    targetSessionId: string,
    nextMessages: ChatMessage[],
    touchTimestamp: boolean,
    expectedUserId?: string
  ) => void;
  maybeAutoOpenArtifactsFromMessage: (msgId: string, msgText: string) => void;
  openGuestAuthModal: () => void;
  cancelEditingMessage: () => void;
  buildPageContext: () => ChatPageContext;
}

export interface ExecuteChatRequestOpts {
  rawPrompt: string;
  baseMessages: ChatMessage[];
  userMsg: ChatMessage;
  attachmentsToSend: PendingChatAttachment[];
  audioInput?: ChatAudioInput;
  resumeJobId?: string;
  overrideMode?: SpecializedModeId;
  existingAssistantMsgId?: string;
  isSilentRecoveryRetry?: boolean;
}
