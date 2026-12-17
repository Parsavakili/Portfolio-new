import {
  DEFAULT_SITE_SETTINGS,
  type SiteSettings,
} from '../../../store/useSiteSettingsStore';

export interface AdminAiAssistantControlsProps {
  draft: SiteSettings;
  updateField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  toggleImmediate: (
    key: keyof SiteSettings,
    next: boolean,
    labelFa: string,
    labelEn: string
  ) => void;
  persistSingleSetting: <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K],
    notice: string
  ) => void;
  isFa: boolean;
}

export type AiAdminSubtab =
  | 'status_test'
  | 'appearance_3d'
  | 'model_limits'
  | 'instructions_knowledge';

export type StepNumericSettingFn = (
  key:
    | 'aiOrbitSpeedMultiplier'
    | 'aiMaxPromptLength'
    | 'aiMaxHistoryTurns'
    | 'aiRateLimitPer5Min',
  delta: number,
  min: number,
  max: number,
  decimals: number,
  noticeFa: string,
  noticeEn: string
) => void;

export interface AiPreset {
  id: string;
  labelFa: string;
  labelEn: string;
  tone: SiteSettings['aiPersonaTone'];
  detail: SiteSettings['aiResponseDetail'];
  instructionsFa: string;
  instructionsEn: string;
  scientificFa: string;
  scientificEn: string;
}

export interface AiDiagnosticModel {
  internalModelId: string;
  provider: string;
  endpoint: string;
  upstreamModelId: string;
  apiKeySlot: string;
}

export interface AiDiagnosticPing {
  internalModelId: string;
  status: 'healthy' | 'slow' | 'failed' | 'missing_key';
  ttftMs: number | null;
  totalMs: number;
  supportsStreaming: boolean;
  detectedThinkingTokens: number;
  apiKeySlot: string;
  httpStatus: number | null;
  rawError: string | null;
}

export interface AiRequestDiagnostic {
  timestamp: string;
  modeOrModelId: string;
  provider: string;
  apiKeySlot: string;
  stage: string;
  heartbeatCount: number;
  chunkCount: number;
  thinkingTokens: number;
  contentTokens: number;
  tokensSavedDeterministic: number;
  elapsedMs: number;
  status: 'success' | 'failed';
  error: string | null;
}

export interface AiSmokeTestResult {
  ok: boolean;
  modes: Array<{
    mode: string;
    status: string;
    checks: Record<string, boolean>;
    detail: string;
  }>;
}

export interface AiServerStatusResponse {
  ok?: boolean;
  keyConfigured: boolean;
  nvidiaKeyConfigured?: boolean;
  chatbothelperKeyConfigured?: boolean;
  aiEnabled: boolean;
  model: string;
  thinkingLevel: string;
  optimizerEnabled: boolean;
  rateLimitPer5Min: number;
  maxPromptLength: number;
  maxHistoryTurns: number;
  telemetry: {
    totalRequests: number;
    totalSuccess: number;
    totalErrors: number;
    rateLimitedCount: number;
    blockedCount: number;
    lastModelUsed: string;
    lastLatencyMs: number | null;
    lastError: string | null;
    lastResponseAt: string | null;
  };
}

export interface AiLiveTestResult {
  reply: string;
  model: string;
  thinkingLevel?: string;
  latencyMs: number;
  intent: string;
  targetLanguage: string;
  blocked?: boolean;
  matchedBlockedTopic?: string;
}

export interface AiOptimizerPreviewResult {
  intent: string;
  detectedLanguage: string;
  targetLanguage: string;
  cleanedInput: string;
  optimizedUserPrompt: string;
  hadInjectionAttempt: boolean;
  matchedBlockedTopic: string | null;
}

export const AI_ACCENT_SWATCHES = [
  { hex: '#06B6D4', nameEn: 'Cyan', nameFa: 'فیروزه‌ای' },
  { hex: '#10B981', nameEn: 'Emerald', nameFa: 'زمردی' },
  { hex: '#6366F1', nameEn: 'Indigo', nameFa: 'نیلی' },
  { hex: '#F59E0B', nameEn: 'Amber', nameFa: 'کهربایی' },
  { hex: '#EC4899', nameEn: 'Rose', nameFa: 'سرخابی' },
  { hex: '#8B5CF6', nameEn: 'Violet', nameFa: 'بنفش' },
] as const;

export const AI_ADMIN_PRESETS: AiPreset[] = [
  {
    id: 'scientific-mentor',
    labelFa: 'مربی علمی و مهندسی',
    labelEn: 'Scientific & Academic Tutor',
    tone: 'scientific-mentor',
    detail: 'balanced',
    instructionsFa: DEFAULT_SITE_SETTINGS.aiSystemInstructionsFa,
    instructionsEn: DEFAULT_SITE_SETTINGS.aiSystemInstructionsEn,
    scientificFa: DEFAULT_SITE_SETTINGS.aiScientificScopeFa,
    scientificEn: DEFAULT_SITE_SETTINGS.aiScientificScopeEn,
  },
  {
    id: 'warm-blog-host',
    labelFa: 'میزبان صمیمی وبلاگ و سایت',
    labelEn: 'Warm Blog & Portfolio Host',
    tone: 'friendly-guide',
    detail: 'balanced',
    instructionsFa:
      'با بازدیدکننده مثل یک دوست و میزبان صمیمی و باحوصله صحبت کن. اگر درباره مقالات وبلاگ یا مسیر کاری پارسا سوال پرسید، خلاصه جذاب و واقعی بده و او را به بخش مربوطه در سایت راهنمایی کن.',
    instructionsEn:
      'Speak like a warm, welcoming host. When visitors ask about blog posts or Parsa Vakili, share engaging, grounded highlights and point them to the relevant section of the site.',
    scientificFa:
      'مفاهیم علمی را با مثال‌های ملموس روزمره و لحن صمیمی توضیح بده تا برای همه قابل فهم باشد.',
    scientificEn:
      'Explain scientific concepts using intuitive everyday analogies and approachable language.',
  },
  {
    id: 'concise-rd-engineer',
    labelFa: 'مهندس R&D دقیق و خلاصه',
    labelEn: 'Concise R&D Engineer',
    tone: 'concise-engineer',
    detail: 'concise',
    instructionsFa:
      'پاسخ‌ها را کوتاه، دقیق، مهندسی و مستقیم بنویس. از زیاده‌گویی پرهیز کن و روی جزئیات سخت‌افزاری، STM32، CAN، PCB و فکت‌های تاییدشده تمرکز کن.',
    instructionsEn:
      'Keep replies crisp, technical, and to the point. Focus on verified hardware, STM32, CAN, PCB, and embedded systems details without fluff.',
    scientificFa:
      'در سوالات علمی مستقیماً اصل فیزیکی/مهندسی، فرمول کلیدی و نکات عملی طراحی را فهرست کن.',
    scientificEn:
      'State the governing physical/engineering principle, key equations, and practical design tradeoffs directly.',
  },
];
