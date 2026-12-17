export {
  GUEST_AI_QUESTION_LIMIT,
  commitGuestQuestionSlot,
  extractGuestClientIdentifiers,
  getGuestQuestionQuotaStatus,
  handleGeminiGuestQuota,
  releaseGuestQuestionSlot,
  reserveGuestQuestionSlot,
  resetGuestQuestionQuotaForTests,
} from './ai/guestQuota';

export { GEMINI_FREE_CHAT_MODEL } from './ai/geminiConfig';
export type { WebMediaPayload } from './ai/geminiConfig';

export {
  parseChatAttachments,
  parseChatAudioInput,
} from './ai/attachments';
export type {
  ParsedChatAttachment,
  ParsedImageAttachment,
  ParsedTextAttachment,
  ParsedVoiceAudioInput,
} from './ai/attachments';

export {
  GeminiStageExecutionError,
  buildStage2ModelConfig,
  createGeminiClient,
  mapGeminiFailureResponse,
} from './ai/geminiClient';

export {
  normalizeRefinedPromptSpec,
  refineUserPrompt,
} from './ai/promptRefiner';
export type {
  RefinedPromptResult,
  RefinedPromptSpec,
} from './ai/promptRefiner';

export { handleGeminiAiChat } from './ai/chatHandler';
export type { HandleGeminiAiChatOptions } from './ai/chatHandler';

export {
  handleGeminiAdminStatus,
  handleGeminiAdminTestChat,
  handleGeminiPromptPreview,
} from './ai/adminHandlers';
