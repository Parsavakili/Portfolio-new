export {
  NVIDIA_API_BASE_URL,
  NVIDIA_STRUCTURED_DATA_BASE_URL,
  getNvidiaModelUsageSnapshot,
  isChatbothelperKeyConfigured,
  isNvidiaRateLimitOrQuotaError,
  markNvidiaKeyRateLimited,
  orderNvidiaKeyPoolByHealth,
  resetNvidiaKeyCooldownsForTests,
  resetNvidiaModelUsageForTests,
  resolveChatbothelperApiKey,
  resolveNvidiaApiKeyPool,
} from './ai/nvidiaKeyPool';
export type {
  NvidiaApiKeySlot,
  NvidiaApiKeySlotLabel,
  NvidiaModelUsage,
} from './ai/nvidiaKeyPool';

export {
  buildNvidiaChatRequestPayload,
  convertGeminiContentsToOpenAiMessages,
  getNvidiaEndpointForModel,
  isNvidiaDecisionModel,
  isNvidiaStructuredDataModel,
  mapThinkingLevelToReasoningEffort,
  nvidiaModelSupportsVision,
  parseNvidiaSseLine,
  sanitizeNvidiaErrorReason,
} from './ai/nvidiaChatPayloads';
export type {
  NvidiaChatModelId,
  NvidiaDecisionModelId,
  NvidiaDecisionQuestion,
  NvidiaOpenAiChatMessage,
  NvidiaOpenAiMessageContent,
  NvidiaStructuredDataModelId,
} from './ai/nvidiaChatPayloads';

export {
  buildNvidiaDecisionRequestPayload,
  buildNvidiaStructuredDataPayload,
  formatNvidiaDecisionMarkdown,
  formatNvidiaStructuredDataMarkdown,
  parseAttachedTableData,
  repairDecisionJson,
} from './ai/nvidiaStructuredAdapters';
export type { ParsedAttachedTable } from './ai/nvidiaStructuredAdapters';

export { executeNvidiaNimRequest } from './ai/nvidiaExecutor';
export type { NvidiaNimExecutionResult } from './ai/nvidiaExecutor';
