/**
 * Centralized task-based Gemini model routing & token-budget constants for shared/client reference.
 * All live Gemini API calls execute strictly on the server (`/api/ai/chat`) using
 * these exact task-based model IDs and retry chains (mirrored in `api/_lib/modelConfig.ts`).
 */

export const MAIN_MODEL_CHAIN = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-preview',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
] as const;

export const REFINER_TEXT_MODEL = 'gemini-3.5-flash-lite' as const;
export const REFINER_AUDIO_MODEL = 'gemini-3.5-flash-lite' as const;

export const GEMINI_MODELS = {
  MAIN_ANSWER_ENGINE: MAIN_MODEL_CHAIN[0],
  MAIN_ANSWER_FALLBACK: MAIN_MODEL_CHAIN[1],
  PROMPT_REFINER_TEXT: REFINER_TEXT_MODEL,
  PROMPT_REFINER_AUDIO: REFINER_AUDIO_MODEL,
} as const;

export type TaskGeminiModelId = (typeof GEMINI_MODELS)[keyof typeof GEMINI_MODELS];

export const STAGE1_TOKEN_CONFIG = {
  maxOutputTokens: 650,
} as const;

export const STAGE2_TOKEN_CONFIG = {
  maxOutputTokens: 8192,
  thinkingBudget: 0,
} as const;

export const STAGE1_TIMEOUT_MS = 8_000;
export const STAGE2_FIRST_CHUNK_TIMEOUT_MS = 45_000;
export const STAGE2_CHUNK_IDLE_TIMEOUT_MS = 20_000;
export const STREAM_TIMEOUT_MS = STAGE2_FIRST_CHUNK_TIMEOUT_MS;

export const MAX_TOKENS_FOOTER_FA =
  '\n\n*(ادامه پاسخ به دلیل محدودیت طول پیام متوقف شد؛ برای دریافت ادامه بنویسید «ادامه بده»)*';

export function resolveStage1Model(hasAudio: boolean): string {
  return hasAudio ? REFINER_AUDIO_MODEL : REFINER_TEXT_MODEL;
}

export function resolveMainFallbackChain(primaryModel?: string): string[] {
  const trimmed = (primaryModel || '').trim();
  const allowAsPrimary =
    trimmed.length > 0 &&
    !trimmed.includes('2.5') &&
    !trimmed.includes('-lite') &&
    (MAIN_MODEL_CHAIN as readonly string[]).includes(trimmed);

  const candidates = allowAsPrimary
    ? [trimmed, ...MAIN_MODEL_CHAIN]
    : [...MAIN_MODEL_CHAIN];
  return Array.from(new Set(candidates));
}

export const DEFAULT_FAST_CHAT_MODEL_ID = 'nvidia/nemotron-3.5-bolt-e4b' as const;

export const SMART_ORCHESTRATOR_MODEL_ID = 'smart-orchestrator' as const;
export const SYMPHONY_ORCHESTRATOR_MODEL_ID = 'symphony-orchestrator' as const;
export const AUTONOMOUS_AGENT_MODEL_ID = 'autonomous-agent' as const;
export const ACADEMIC_WRITER_MODEL_ID = 'academic-writer' as const;

export const ORCHESTRATION_MODE_IDS = [
  SMART_ORCHESTRATOR_MODEL_ID,
  SYMPHONY_ORCHESTRATOR_MODEL_ID,
  AUTONOMOUS_AGENT_MODEL_ID,
  ACADEMIC_WRITER_MODEL_ID,
] as const;

export type OrchestrationModeId = (typeof ORCHESTRATION_MODE_IDS)[number];

export const NVIDIA_MODEL_IDS = [
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-bolt-e4b',
  'moonshotai/kimi-k3.1-pro',
  'minimaxai/minimax-m3.1-flash',
  'z-ai/glm-5.3-flash',
  'perplexity-ai/pplx-decider-v1.3',
  'nvidia/nemotron-3.5-decision-8b',
  'kumo-tabular',
  'kumo-relational',
] as const;

export type NvidiaModelId = (typeof NVIDIA_MODEL_IDS)[number];

export const ORCAROUTER_MODEL_IDS = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
] as const;

export type OrcaRouterModelId = (typeof ORCAROUTER_MODEL_IDS)[number];

export function isOrcaRouterModel(model?: string | null): model is OrcaRouterModelId {
  return Boolean(
    model && (ORCAROUTER_MODEL_IDS as readonly string[]).includes(model.trim())
  );
}

export function isSmartOrchestratorModel(model?: string | null): boolean {
  return (model || '').trim() === SMART_ORCHESTRATOR_MODEL_ID;
}

export function isSymphonyOrchestratorModel(model?: string | null): boolean {
  return (model || '').trim() === SYMPHONY_ORCHESTRATOR_MODEL_ID;
}

export function isAutonomousAgentModel(model?: string | null): boolean {
  return (model || '').trim() === AUTONOMOUS_AGENT_MODEL_ID;
}

export function isAcademicWriterModel(model?: string | null): boolean {
  return (model || '').trim() === ACADEMIC_WRITER_MODEL_ID;
}

export function isAnyOrchestrationMode(model?: string | null): model is OrchestrationModeId {
  const trimmed = (model || '').trim();
  return (ORCHESTRATION_MODE_IDS as readonly string[]).includes(trimmed);
}

export function isNvidiaModel(model?: string | null): model is NvidiaModelId {
  return Boolean(
    model && (NVIDIA_MODEL_IDS as readonly string[]).includes(model.trim())
  );
}

export interface ChatModelCatalogEntry {
  id: string;
  provider: 'smart' | 'gemini' | 'nvidia' | 'orcarouter';
  modeKind?: 'smart' | 'symphony' | 'agent' | 'academic';
  shortLabel: string;
  label: string;
  descFa: string;
  descEn: string;
  badgeFa: string;
  badgeEn: string;
  supportsVision: boolean;
  isDecisionModel?: boolean;
  isStructuredDataModel?: boolean;
  endpoint?: string;
  upstreamModelId?: string;
  apiKeyEnvVar?: string;
  apiKeySlot?: string;
}

const CHAT_MODEL_CATALOG_BASE: readonly ChatModelCatalogEntry[] = [
  {
    id: 'smart-orchestrator',
    provider: 'smart',
    modeKind: 'smart',
    shortLabel: 'هوشمند چندمدله',
    label: 'Smart Multi-Model Mode',
    descFa: 'مهندسی پرامپت چندمرحله‌ای + ارسال به APIهای متخصص + جمع‌بندی نهایی',
    descEn: 'Multi-stage prompt engineering + specialist APIs fan-out + final synthesis',
    badgeFa: 'حالت هوشمند',
    badgeEn: 'Smart Mode',
    supportsVision: true,
  },
  {
    id: 'symphony-orchestrator',
    provider: 'smart',
    modeKind: 'symphony',
    shortLabel: 'سمفونی دانشمندان',
    label: 'Symphony Mode (Council of Scientists)',
    descFa: 'همکاری ۴ مرحله‌ای دانشمندان: رهبر ارکستر، متخصصان موازی، داور علمی و جمع‌بندی نهایی',
    descEn: '4-stage Council of Scientists: Conductor, Parallel Specialists, Peer-Review Critic & Chief Synthesizer',
    badgeFa: 'داوری علمی',
    badgeEn: 'Peer Review',
    supportsVision: true,
  },
  {
    id: 'autonomous-agent',
    provider: 'smart',
    modeKind: 'agent',
    shortLabel: 'ایجنت خودکار',
    label: 'Autonomous Agent Mode (Goal-Driven)',
    descFa: 'برنامه‌ریز ReAct تا ۵ گام خودکار با جستجوی وب، cuOpt، آرتیفکت و خوداصلاحی',
    descEn: 'Autonomous ReAct loop (up to 5 verified steps) with Web Search, cuOpt, Artifacts & self-correction',
    badgeFa: 'ReAct Loop',
    badgeEn: 'ReAct Loop',
    supportsVision: true,
  },
  {
    id: 'academic-writer',
    provider: 'smart',
    modeKind: 'academic',
    shortLabel: 'مقاله‌نویس آکادمیک',
    label: 'Academic Paper Writer (Publication)',
    descFa: 'پژوهش و نگارش مقاله IEEE / ACM / Nature با فرمول‌های LaTeX، منابع و خروجی PDF/Word',
    descEn: 'Publication-grade research paper drafting (IEEE/ACM/Nature) with LaTeX math, citations & PDF/Word export',
    badgeFa: 'LaTeX + IEEE',
    badgeEn: 'LaTeX + IEEE',
    supportsVision: true,
  },
  {
    id: 'orcarouter/free',
    provider: 'orcarouter',
    shortLabel: 'OrcaRouter Free',
    label: 'OrcaRouter Auto (Free)',
    descFa: 'مسیریابی هوشمند رایگان OrcaRouter برای پاسخ‌های عمومی و سریع',
    descEn: 'General auto-routed free tier via OrcaRouter API',
    badgeFa: 'رایگان',
    badgeEn: 'Free',
    supportsVision: false,
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1214-free',
    provider: 'orcarouter',
    shortLabel: 'DeepSeek V4.1 Free',
    label: 'DeepSeek V4.1 Flash (Free)',
    descFa: 'مدل سریع استدلالی و کدنویسی رایگان از طریق OrcaRouter',
    descEn: 'Fast reasoning & general-purpose free model on OrcaRouter',
    badgeFa: 'استدلالی رایگان',
    badgeEn: 'Free Reasoning',
    supportsVision: false,
  },
  {
    id: 'z-ai/glm-5.3-flash-free',
    provider: 'orcarouter',
    shortLabel: 'GLM 5.3 Free',
    label: 'Z.AI GLM 5.3 Flash (Free)',
    descFa: 'مدل چندزبانه فوق‌سریع فارسی و انگلیسی رایگان روی OrcaRouter',
    descEn: 'Fast multilingual (Persian/English) general-purpose model on OrcaRouter',
    badgeFa: 'چندزبانه رایگان',
    badgeEn: 'Free Fast',
    supportsVision: false,
  },
  {
    id: 'gemini-3.5-flash',
    provider: 'gemini',
    shortLabel: 'Gemini 3.5',
    label: 'Gemini 3.5 Flash',
    descFa: 'موتور اصلی سریع، چندوجهی و جستجوی زنده وب',
    descEn: 'Primary fast multimodal engine & live web search',
    badgeFa: 'گوگل',
    badgeEn: 'Google',
    supportsVision: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    shortLabel: 'Gemini 3.5 Lite',
    label: 'Gemini 3.5 Flash Lite',
    descFa: 'نسخه سبک، سریع و سهمیه‌دوست گوگل جمنای',
    descEn: 'Fast lightweight high-quota Google Gemini Flash Lite',
    badgeFa: 'سبک',
    badgeEn: 'Lite',
    supportsVision: true,
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b',
    provider: 'nvidia',
    shortLabel: 'Nemotron Ultra 550B',
    label: 'NVIDIA Nemotron 3 Ultra 550B',
    descFa: 'قدرتمندترین مدل ۵۵۰B ان‌ویدیا برای استدلال عمیق و مهندسی پیچیده',
    descEn: 'Flagship 550B-A55B deep reasoning & complex engineering',
    badgeFa: 'Ultra 550B',
    badgeEn: 'Ultra 550B',
    supportsVision: false,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    provider: 'nvidia',
    shortLabel: 'Nemotron 3.5 VL',
    label: 'NVIDIA Nemotron 3.5 Super VL 120B',
    descFa: 'استدلال عمیق (Thinking) و درک تصویر ۱۲۰B',
    descEn: 'Deep thinking & multimodal vision 120B-A12B',
    badgeFa: 'Vision + Think',
    badgeEn: 'Vision + Think',
    supportsVision: true,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    provider: 'nvidia',
    shortLabel: 'Nemotron Lightning',
    label: 'NVIDIA Nemotron 3.5 Lightning 30B',
    descFa: 'استدلال سریع با بودجه تفکر بالا (30B-A3B)',
    descEn: 'High-speed reasoning with deep thinking budget (30B-A3B)',
    badgeFa: 'Fast Think',
    badgeEn: 'Fast Think',
    supportsVision: false,
  },
  {
    id: 'nvidia/nemotron-3.5-bolt-e4b',
    provider: 'nvidia',
    shortLabel: 'Nemotron Bolt E4B',
    label: 'NVIDIA Nemotron 3.5 Bolt E4B',
    descFa: 'مدل فوق‌سریع و سبک با قابلیت تفکر (Thinking)',
    descEn: 'Ultra-fast lightweight model with thinking enabled',
    badgeFa: 'Ultra Fast',
    badgeEn: 'Ultra Fast',
    supportsVision: false,
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    provider: 'nvidia',
    shortLabel: 'Kimi K3.1 Pro',
    label: 'Moonshot Kimi K3.1 Pro',
    descFa: 'مدل پیشرفته Kimi با تحلیل تصویر و استدلال ساختاریافته',
    descEn: 'Multimodal vision & structured reasoning effort',
    badgeFa: 'Vision NIM',
    badgeEn: 'Vision NIM',
    supportsVision: true,
  },
  {
    id: 'minimaxai/minimax-m3.1-flash',
    provider: 'nvidia',
    shortLabel: 'MiniMax M3.1',
    label: 'MiniMax M3.1 Flash',
    descFa: 'مدل سریع چندوجهی (متن و تصویر) با خروجی طولانی',
    descEn: 'Fast multimodal vision + long-output chat model',
    badgeFa: 'Vision Flash',
    badgeEn: 'Vision Flash',
    supportsVision: true,
  },
  {
    id: 'z-ai/glm-5.3-flash',
    provider: 'nvidia',
    shortLabel: 'GLM 5.3 Flash',
    label: 'Z.AI GLM 5.3 Flash',
    descFa: 'پاسخ‌دهی دقیق، منظم و سریع متنی و تحلیلی',
    descEn: 'Crisp, fast analytical & coding text model',
    badgeFa: 'Fast NIM',
    badgeEn: 'Fast NIM',
    supportsVision: false,
  },
  {
    id: 'perplexity-ai/pplx-decider-v1.3',
    provider: 'nvidia',
    shortLabel: 'PPLX Decider',
    label: 'Perplexity Decider v1.3',
    descFa: 'ارزیابی تصمیم و ریسک اکشن‌ها (/v1/decisions)',
    descEn: 'Action safety & policy decisions (/v1/decisions)',
    badgeFa: 'Decision API',
    badgeEn: 'Decision API',
    supportsVision: false,
    isDecisionModel: true,
  },
  {
    id: 'nvidia/nemotron-3.5-decision-8b',
    provider: 'nvidia',
    shortLabel: 'Nemotron Decider',
    label: 'NVIDIA Nemotron 3.5 Decision 8B',
    descFa: 'تصمیم‌گیری سریع SystemOne (/v1/systemone)',
    descEn: 'Fast SystemOne action decision (/v1/systemone)',
    badgeFa: 'SystemOne',
    badgeEn: 'SystemOne',
    supportsVision: false,
    isDecisionModel: true,
  },
  {
    id: 'kumo-tabular',
    provider: 'nvidia',
    shortLabel: 'Kumo Tabular',
    label: 'NVIDIA Kumo Tabular',
    descFa: 'پیش‌بینی روی داده‌های جدولی ساختاریافته (Tabular ML)',
    descEn: 'Structured tabular data predictions & probabilities',
    badgeFa: 'Tabular AI',
    badgeEn: 'Tabular AI',
    supportsVision: false,
    isStructuredDataModel: true,
  },
  {
    id: 'kumo-relational',
    provider: 'nvidia',
    shortLabel: 'Kumo Relational',
    label: 'NVIDIA Kumo Relational',
    descFa: 'پیش‌بینی روی جداول رابطه‌ای و سری زمانی (Relational ML)',
    descEn: 'Multi-table relational & temporal predictions',
    badgeFa: 'Relational AI',
    badgeEn: 'Relational AI',
    supportsVision: false,
    isStructuredDataModel: true,
  },
] as const;


export const DIRECT_MODEL_BINDINGS: Readonly<Record<string, Pick<ChatModelCatalogEntry, 'endpoint' | 'upstreamModelId' | 'apiKeyEnvVar' | 'apiKeySlot'>>> = {
  'orcarouter/free': { endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'orcarouter/free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  'deepseek/deepseek-v4.1-flash-1214-free': { endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'deepseek/deepseek-v4.1-flash-1214-free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  'z-ai/glm-5.3-flash-free': { endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'z-ai/glm-5.3-flash-free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  'gemini-3.5-flash': { endpoint: '/api/ai/chat', upstreamModelId: 'gemini-3.5-flash', apiKeyEnvVar: 'GEMINI_API_KEY', apiKeySlot: 'gemini:server' },
  'gemini-3.5-flash-lite': { endpoint: '/api/ai/chat', upstreamModelId: 'gemini-3.5-flash-lite', apiKeyEnvVar: 'GEMINI_API_KEY', apiKeySlot: 'gemini:server' },
  'nvidia/nemotron-3-ultra-550b-a55b': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3-ultra-550b-a55b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'nvidia/nemotron-3.5-super-vl-120b-a12b': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'nvidia/nemotron-3.5-lightning-30b-a3b': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-lightning-30b-a3b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'nvidia/nemotron-3.5-bolt-e4b': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-bolt-e4b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'moonshotai/kimi-k3.1-pro': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'moonshotai/kimi-k3.1-pro', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'minimaxai/minimax-m3.1-flash': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'minimaxai/minimax-m3.1-flash', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'z-ai/glm-5.3-flash': { endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'z-ai/glm-5.3-flash', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'perplexity-ai/pplx-decider-v1.3': { endpoint: 'https://integrate.api.nvidia.com/v1/decisions', upstreamModelId: 'perplexity-ai/pplx-decider-v1.3', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'nvidia/nemotron-3.5-decision-8b': { endpoint: 'https://integrate.api.nvidia.com/v1/systemone', upstreamModelId: 'nvidia/nemotron-3.5-decision-8b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'kumo-tabular': { endpoint: 'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-tabular/predictions', upstreamModelId: 'kumo-tabular', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  'kumo-relational': { endpoint: 'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-relational/predictions', upstreamModelId: 'kumo-relational', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
};

export const CHAT_MODEL_CATALOG: readonly ChatModelCatalogEntry[] = CHAT_MODEL_CATALOG_BASE.map(
  (entry) => ({ ...entry, ...(DIRECT_MODEL_BINDINGS[entry.id] ?? {}) })
);

