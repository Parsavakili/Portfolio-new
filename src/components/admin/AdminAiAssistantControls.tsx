import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AiAdminDashboard } from './modules/AiAdminDashboard';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
  useSiteSettingsStore,
  type SiteSettings,
} from '../../store/useSiteSettingsStore';
import { useSpaceStore } from '../../store/useSpaceStore';
import {
  ADMIN_INPUT_CLASS,
  AdminCard,
  AdminColorPickerRow,
  AdminSegmentedChoice,
  AdminSliderRow,
  AdminToggleRow,
} from './AdminControlPrimitives';

interface AdminAiAssistantControlsProps {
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

type AiAdminSubtab =
  | 'status_test'
  | 'appearance_3d'
  | 'model_limits'
  | 'instructions_knowledge';

interface AiPreset {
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

interface AiServerStatusResponse {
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

const AI_ACCENT_SWATCHES = [
  { hex: '#06B6D4', nameEn: 'Cyan', nameFa: 'فیروزه‌ای' },
  { hex: '#10B981', nameEn: 'Emerald', nameFa: 'زمردی' },
  { hex: '#6366F1', nameEn: 'Indigo', nameFa: 'نیلی' },
  { hex: '#F59E0B', nameEn: 'Amber', nameFa: 'کهربایی' },
  { hex: '#EC4899', nameEn: 'Rose', nameFa: 'سرخابی' },
  { hex: '#8B5CF6', nameEn: 'Violet', nameFa: 'بنفش' },
] as const;

const AI_ADMIN_PRESETS: AiPreset[] = [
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

export const AdminAiAssistantControls: React.FC<AdminAiAssistantControlsProps> = ({
  draft,
  updateField,
  toggleImmediate,
  persistSingleSetting,
  isFa,
}) => {
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const openAiChatWithPrompt = useSpaceStore((s) => s.openAiChatWithPrompt);

  const [subtab, setSubtab] = useState<AiAdminSubtab>('status_test');
  const [dashboardOpen, setDashboardOpen] = useState(false);

  // Server health & metrics state
  const [serverStatus, setServerStatus] = useState<AiServerStatusResponse | null>(
    null
  );
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // End-to-end live test chat state
  const [testPrompt, setTestPrompt] = useState(
    isFa
      ? 'در دو جمله توضیح بده پارسا وکیلی در چه زمینه‌هایی تخصص دارد؟'
      : 'In two sentences, what are Parsa Vakili’s core engineering specialties?'
  );
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    reply: string;
    model: string;
    thinkingLevel?: string;
    latencyMs: number;
    intent: string;
    targetLanguage: string;
    blocked?: boolean;
    matchedBlockedTopic?: string;
  } | null>(null);

  // Backend Prompt Optimizer dry-run state
  const [samplePrompt, setSamplePrompt] = useState(
    isFa
      ? 'سلام، شبكه CAN چطور کار میکنه و چه ربطي به پروژه هاي پارسا داره؟'
      : 'Hi! How does CAN bus work and how has Parsa used it in projects?'
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<{
    intent: string;
    detectedLanguage: string;
    targetLanguage: string;
    cleanedInput: string;
    optimizedUserPrompt: string;
    hadInjectionAttempt: boolean;
    matchedBlockedTopic: string | null;
  } | null>(null);

  const buildAiOverridePayload = useCallback(
    () => ({
      aiEnabled: draft.aiEnabled,
      aiModel: draft.aiModel,
      aiThinkingLevel: draft.aiThinkingLevel,
      aiPromptOptimizerEnabled: draft.aiPromptOptimizerEnabled,
      aiAllowScientificQuestions: draft.aiAllowScientificQuestions,
      aiIncludeLiveBlogContext: draft.aiIncludeLiveBlogContext,
      aiIncludeLiveProjectsContext: draft.aiIncludeLiveProjectsContext,
      aiIncludeLiveShopContext: draft.aiIncludeLiveShopContext,
      aiAssistantNameFa: draft.aiAssistantNameFa,
      aiAssistantNameEn: draft.aiAssistantNameEn,
      aiPersonaTone: draft.aiPersonaTone,
      aiReplyLanguage: draft.aiReplyLanguage,
      aiResponseDetail: draft.aiResponseDetail,
      aiSystemInstructionsFa: draft.aiSystemInstructionsFa,
      aiSystemInstructionsEn: draft.aiSystemInstructionsEn,
      aiScientificScopeFa: draft.aiScientificScopeFa,
      aiScientificScopeEn: draft.aiScientificScopeEn,
      aiSiteOwnerContextFa: draft.aiSiteOwnerContextFa,
      aiSiteOwnerContextEn: draft.aiSiteOwnerContextEn,
      aiKnowledgeBase: draft.aiKnowledgeBase,
      aiBlockedTopics: draft.aiBlockedTopics,
      aiMaxPromptLength: draft.aiMaxPromptLength,
      aiMaxHistoryTurns: draft.aiMaxHistoryTurns,
      aiRateLimitPer5Min: draft.aiRateLimitPer5Min,
    }),
    [draft]
  );

  const loadServerStatus = useCallback(async () => {
    if (!sessionToken) return;
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/ai/admin/status', {
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      });
      const json = (await res.json().catch(() => null)) as
        | (AiServerStatusResponse & { error?: string })
        | null;
      if (!res.ok || !json) {
        setStatusError(
          json?.error ||
            (isFa
              ? 'خطا در دریافت وضعیت سرور هوش مصنوعی.'
              : 'Failed to load AI server status.')
        );
      } else {
        setServerStatus(json);
      }
    } catch {
      setStatusError(
        isFa ? 'خطای شبکه هنگام دریافت وضعیت سرور.' : 'Network error reading status.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, [isFa, sessionToken]);

  useEffect(() => {
    void loadServerStatus();
  }, [loadServerStatus]);

  const applyPreset = (preset: AiPreset) => {
    updateField('aiPersonaTone', preset.tone);
    updateField('aiResponseDetail', preset.detail);
    updateField('aiSystemInstructionsFa', preset.instructionsFa);
    updateField('aiSystemInstructionsEn', preset.instructionsEn);
    updateField('aiScientificScopeFa', preset.scientificFa);
    updateField('aiScientificScopeEn', preset.scientificEn);
  };

  const handleRunLiveTest = async () => {
    if (!testPrompt.trim() || testLoading) return;
    setTestLoading(true);
    setTestError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const res = await fetch('/api/ai/admin/test-chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: testPrompt,
          language: isFa ? 'fa' : 'en',
          settingsOverride: buildAiOverridePayload(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        code?: string;
        reply?: string;
        model?: string;
        thinkingLevel?: string;
        latencyMs?: number;
        intent?: string;
        targetLanguage?: string;
        blocked?: boolean;
        matchedBlockedTopic?: string;
      } | null;

      if (!res.ok || !json?.reply) {
        setTestError(
          json?.code === 'GEMINI_KEY_MISSING'
            ? isFa
              ? 'کلید GEMINI_API_KEY در تنظیمات سرور (Settings > Secrets) تنظیم نشده است.'
              : 'GEMINI_API_KEY is missing. Add it under Settings > Secrets.'
            : json?.code === 'NVIDIA_KEY_MISSING'
              ? isFa
                ? 'کلید NVIDIA_API_KEY در تنظیمات سرور (Settings > Secrets) تنظیم نشده است.'
                : 'NVIDIA_API_KEY is missing. Add it under Settings > Secrets.'
              : json?.error ||
                  (isFa ? 'تست زنده هوش مصنوعی ناموفق بود.' : 'Live AI test failed.')
        );
        setTestResult(null);
      } else {
        setTestResult({
          reply: json.reply,
          model: json.model ?? draft.aiModel,
          thinkingLevel: json.thinkingLevel ?? draft.aiThinkingLevel,
          latencyMs: json.latencyMs ?? 0,
          intent: json.intent ?? 'general',
          targetLanguage: json.targetLanguage ?? (isFa ? 'fa' : 'en'),
          blocked: json.blocked,
          matchedBlockedTopic: json.matchedBlockedTopic,
        });
        void loadServerStatus();
      }
    } catch {
      setTestError(
        isFa ? 'خطای ارتباط با سرور در تست زنده.' : 'Network error running live test.'
      );
    } finally {
      setTestLoading(false);
    }
  };

  const handleRunPreview = async () => {
    if (!samplePrompt.trim() || previewLoading) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const res = await fetch('/api/ai/admin/preview-prompt', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: samplePrompt,
          language: isFa ? 'fa' : 'en',
          settingsOverride: buildAiOverridePayload(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        intent?: string;
        detectedLanguage?: string;
        targetLanguage?: string;
        cleanedInput?: string;
        optimizedUserPrompt?: string;
        hadInjectionAttempt?: boolean;
        matchedBlockedTopic?: string | null;
      } | null;

      if (!res.ok || !json?.optimizedUserPrompt) {
        setPreviewError(
          json?.error ||
            (isFa ? 'خطا در پیش‌نمایش بهینه‌ساز پرامپت.' : 'Failed to preview optimized prompt.')
        );
      } else {
        setPreviewResult({
          intent: json.intent ?? 'general',
          detectedLanguage: json.detectedLanguage ?? 'fa',
          targetLanguage: json.targetLanguage ?? 'fa',
          cleanedInput: json.cleanedInput ?? '',
          optimizedUserPrompt: json.optimizedUserPrompt,
          hadInjectionAttempt: Boolean(json.hadInjectionAttempt),
          matchedBlockedTopic: json.matchedBlockedTopic ?? null,
        });
      }
    } catch {
      setPreviewError(
        isFa ? 'خطا در ارتباط با سرور.' : 'Network error calling preview endpoint.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const stepNumericSetting = (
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
  ) => {
    const rawNext = Number(draft[key]) + delta;
    const clamped =
      decimals === 0
        ? Math.round(Math.min(max, Math.max(min, rawNext)))
        : Math.round(Math.min(max, Math.max(min, rawNext)) * 100) / 100;
    persistSingleSetting(key, clamped, isFa ? noticeFa : noticeEn);
  };

  const SUBTABS: Array<{
    id: AiAdminSubtab;
    labelFa: string;
    labelEn: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'status_test',
      labelFa: 'وضعیت و تست زنده',
      labelEn: 'Status & Live Test',
      icon: Activity,
    },
    {
      id: 'appearance_3d',
      labelFa: 'نمایش، منظومه و ظاهر',
      labelEn: 'Surfaces, 3D & Theme',
      icon: Palette,
    },
    {
      id: 'model_limits',
      labelFa: 'مدل، استدلال و سهمیه',
      labelEn: 'Model & Quotas',
      icon: Cpu,
    },
    {
      id: 'instructions_knowledge',
      labelFa: 'اینستراکشن، دانش و خط قرمزها',
      labelEn: 'Instructions & Guardrails',
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="space-y-5" data-testid="admin-ai-assistant-panel">
      {/* Global AI Master Header + Subtab Switcher */}
      <AdminCard
        tone="cyan"
        title={
          isFa
            ? 'مرکز کنترل کامل دستیار هوشمند (Gemini AI Control Center)'
            : 'Complete Gemini AI Control Center'
        }
        description={
          isFa
            ? 'تمام بخش‌های دستیار هوشمند—از کلید روشن/خاموش، مدل و عمق استدلال تا محل نمایش، سرعت مدار رصدخانه در منظومه، محدودیت درخواست، اینستراکشن‌ها و تست زنده بک‌اند—از این پنل مدیریت می‌شوند.'
            : 'Control every aspect of the AI assistant: live runtime health, model & reasoning depth, UI placements, 3D Solar System orbit & nameplate, prompt/rate limits, guardrails, and backend instructions.'
        }
        action={
          <button
            type="button"
            onClick={() => openAiChatWithPrompt()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Play className="h-3 w-3" />
            {isFa ? 'باز کردن چت‌بات' : 'Open Chat'}
          </button>
        }
      >
        <AdminToggleRow
          label={
            isFa
              ? 'فعال بودن کلی دستیار هوشمند در کل سایت'
              : 'Master Enable AI Assistant Across Site'
          }
          hint={
            isFa
              ? 'با خاموش کردن این گزینه، چت‌بات در منظومه، نوار بالا، مقالات وبلاگ و مسیر سرور غیرفعال می‌شود.'
              : 'Disables all AI UI entry points and rejects chat requests cleanly with HTTP 503.'
          }
          checked={draft.aiEnabled}
          onChange={(next) =>
            toggleImmediate(
              'aiEnabled',
              next,
              'وضعیت کلی دستیار هوشمند',
              'Master AI Assistant switch'
            )
          }
          isFa={isFa}
          testId="toggle-ai-enabled"
        />

        {/* Phase 5: 8-Module AI Studio Dashboard Trigger Banner */}
        <div className="mt-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-blue-950/40 p-3.5 shadow-lg shadow-cyan-950/20">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-500/20 text-cyan-300">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <span>{isFa ? 'داشبورد مدیریتی ۸ ماژوله هوش مصنوعی (RBAC Studio)' : '8-Module AI Studio Command Center'}</span>
                <span className="rounded bg-cyan-500/20 px-1.5 py-0.2 text-[9px] font-mono text-cyan-300 border border-cyan-400/30">
                  PHASE 5
                </span>
              </div>
              <div className="text-[10px] text-slate-400">
                {isFa
                  ? 'مدیریت استودیو پرامپت، سهمیه سطوح کاربری، پایگاه دانش RAG، فایروال خزنده و ممیزی سیستم.'
                  : 'Manage model params, prompt eval harness, tier quotas, RAG index, and safety audit trail.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDashboardOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-cyan-900/30 hover:bg-cyan-500 transition-colors shrink-0"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{isFa ? 'ورود به پنل جامع ۸ ماژوله' : 'Launch 8-Module Dashboard'}</span>
          </button>
        </div>

        {/* Subtab Navigation */}
        <div
          role="tablist"
          aria-label={isFa ? 'بخش‌های تنظیمات هوش مصنوعی' : 'AI Control Sections'}
          className="mt-3 grid grid-cols-2 gap-1.5 border-t border-slate-800/90 pt-3 sm:grid-cols-4"
        >
          {SUBTABS.map((item) => {
            const Icon = item.icon;
            const active = subtab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`ai-admin-subtab-${item.id}`}
                onClick={() => setSubtab(item.id)}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-500/18 text-white shadow-[0_0_16px_rgba(6,182,212,0.18)]'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span className="truncate">{isFa ? item.labelFa : item.labelEn}</span>
              </button>
            );
          })}
        </div>
      </AdminCard>

      {/* ==================== SUBTAB 1: STATUS & LIVE TEST ==================== */}
      {subtab === 'status_test' && (
        <div className="space-y-4">
          <AdminCard
            title={
              isFa
                ? 'سلامت سرور جمنای، کلید API و آمار لحظه‌ای'
                : 'Gemini Server Health, API Key Status & Telemetry'
            }
            description={
              isFa
                ? 'وضعیت اتصال سرور به Gemini API و آمار درخواست‌ها از زمان روشن شدن سرور را مشاهده کنید. کلید API فقط در Settings > Secrets نگهداری می‌شود.'
                : 'Verify server-side Gemini API key wiring and inspect live request metrics. API keys are managed strictly via Settings > Secrets.'
            }
            action={
              <button
                type="button"
                data-testid="ai-status-refresh"
                onClick={() => void loadServerStatus()}
                disabled={statusLoading}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${statusLoading ? 'animate-spin' : ''}`}
                />
                <span>{isFa ? 'به‌روزرسانی' : 'Refresh'}</span>
              </button>
            }
          >
            {statusError && (
              <p className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                {statusError}
              </p>
            )}

            {serverStatus && !serverStatus.keyConfigured && (
              <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 text-[11px] text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="font-bold">
                    {isFa
                      ? 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است'
                      : 'GEMINI_API_KEY is not configured on the server'}
                  </p>
                  <p className="mt-1 leading-relaxed text-amber-200/90">
                    {isFa
                      ? 'برای فعال‌سازی پاسخ‌های هوش مصنوعی، کلید رایگان Gemini را در بخش Settings > Secrets با نام GEMINI_API_KEY ثبت کنید.'
                      : 'Add your Gemini API key under Settings > Secrets using the exact variable name GEMINI_API_KEY.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <p className="text-[10px] text-slate-400">
                  {isFa ? 'وضعیت کلیدهای API' : 'API Key Status'}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    {serverStatus?.keyConfigured ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-[11px] font-bold text-emerald-300">
                          Gemini
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        <span className="text-[11px] font-bold text-amber-300">
                          {serverStatus ? 'Gemini' : '—'}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {serverStatus?.nvidiaKeyConfigured ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-[11px] font-bold text-emerald-300">
                          NVIDIA
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                        <span className="text-[11px] font-medium text-slate-400">
                          {serverStatus ? 'NVIDIA' : '—'}
                        </span>
                      </>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-1"
                    title={
                      isFa
                        ? 'کلید پشتیبان خودکار انویدیا (CHATBOTHELPER_API_KEY) در زمان محدودیت سهمیه'
                        : 'Automatic NVIDIA failover key (CHATBOTHELPER_API_KEY) on rate/quota limits'
                    }
                  >
                    {serverStatus?.chatbothelperKeyConfigured ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
                        <span className="text-[11px] font-bold text-cyan-300">
                          Chatbothelper
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                        <span className="text-[11px] font-medium text-slate-400">
                          {serverStatus ? 'Chatbothelper' : '—'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <p className="text-[10px] text-slate-400">
                  {isFa ? 'مدل فعال سرور' : 'Active Model'}
                </p>
                <p
                  dir="ltr"
                  className="mt-1 truncate font-mono text-[11px] font-bold text-cyan-300"
                >
                  {serverStatus?.model ?? draft.aiModel}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <p className="text-[10px] text-slate-400">
                  {isFa ? 'کل درخواست / موفق' : 'Requests / Success'}
                </p>
                <p
                  dir="ltr"
                  className="mt-1 font-mono text-xs font-bold tabular-nums text-white"
                >
                  {serverStatus
                    ? `${serverStatus.telemetry.totalRequests} / ${serverStatus.telemetry.totalSuccess}`
                    : '—'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <p className="text-[10px] text-slate-400">
                  {isFa ? 'زمان پاسخ اخیر / مسدودشده' : 'Last Latency / Blocked'}
                </p>
                <p
                  dir="ltr"
                  className="mt-1 font-mono text-xs font-bold tabular-nums text-slate-200"
                >
                  {serverStatus
                    ? `${
                        serverStatus.telemetry.lastLatencyMs != null
                          ? `${serverStatus.telemetry.lastLatencyMs}ms`
                          : '—'
                      } · ${serverStatus.telemetry.blockedCount}`
                    : '—'}
                </p>
              </div>
            </div>
          </AdminCard>

          {/* End-to-End Live Test Chat Against Gemini */}
          <AdminCard
            title={
              isFa
                ? 'تست زنده چت با جمنای (با تنظیمات فعلی پیش‌نویس)'
                : 'End-to-End Live Gemini Test Chat (Uses Draft Overrides)'
            }
            description={
              isFa
                ? 'قبل از ذخیره نهایی هم می‌توانید پیام آزمایشی بفرستید تا پاسخ واقعی مدل، مدل انتخابی، عمق استدلال و فیلتر موضوعات ممنوعه را امتحان کنید.'
                : 'Send a live test prompt directly to Gemini with your current unsaved draft instructions, model, thinking depth, and blocked topics.'
            }
          >
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  data-testid="ai-live-test-input"
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
                <button
                  type="button"
                  data-testid="ai-live-test-btn"
                  onClick={() => void handleRunLiveTest()}
                  disabled={!testPrompt.trim() || testLoading}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {testLoading
                      ? isFa
                        ? 'در حال ارسال...'
                        : 'Running...'
                      : isFa
                        ? 'ارسال تست زنده'
                        : 'Run Live Test'}
                  </span>
                </button>
              </div>

              {testError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  {testError}
                </p>
              )}

              {testResult && (
                <div
                  data-testid="ai-live-test-output"
                  className="space-y-2 rounded-xl border border-emerald-500/35 bg-slate-950/90 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span className="font-mono text-emerald-300">
                      {testResult.model}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isFa ? 'استدلال:' : 'Thinking:'}{' '}
                      <strong>{testResult.thinkingLevel}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isFa ? 'نوع:' : 'Intent:'}{' '}
                      <strong>{testResult.intent}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {testResult.latencyMs}ms
                    </span>
                    {testResult.blocked && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-300">
                          {isFa ? 'مسدودشده توسط خط قرمز' : 'Blocked by guardrail'}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-100">
                    {testResult.reply}
                  </p>
                </div>
              )}
            </div>
          </AdminCard>

          {/* Backend Prompt Optimizer Dry-Run */}
          <AdminCard
            title={
              isFa
                ? 'آزمایشگاه تمیزسازی و بهینه‌سازی پرامپت بک‌اند'
                : 'Backend Prompt Optimizer Live Preview'
            }
            description={
              isFa
                ? 'پیام خام وارد کنید تا بدون مصرف سهمیه جمنای، خروجی تمیزسازی و تزریق کانتکست بک‌اند را بررسی کنید.'
                : 'Inspect how the backend cleans, classifies, checks guardrails, and enriches prompts before calling Gemini (zero API quota used).'
            }
          >
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  data-testid="ai-optimizer-sample-input"
                  value={samplePrompt}
                  onChange={(e) => setSamplePrompt(e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
                <button
                  type="button"
                  data-testid="ai-optimizer-preview-btn"
                  onClick={() => void handleRunPreview()}
                  disabled={!samplePrompt.trim() || previewLoading}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {previewLoading
                      ? isFa
                        ? 'در حال تحلیل...'
                        : 'Testing...'
                      : isFa
                        ? 'پیش‌نمایش پرامپت تمیز'
                        : 'Preview Optimized Prompt'}
                  </span>
                </button>
              </div>

              {previewError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  {previewError}
                </p>
              )}

              {previewResult && (
                <div
                  data-testid="ai-optimizer-preview-output"
                  className="space-y-2 rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3 text-[11px]"
                >
                  <div className="flex flex-wrap items-center gap-3 text-slate-300">
                    <span>
                      <strong className="text-cyan-300">
                        {isFa ? 'نوع سوال:' : 'Intent:'}
                      </strong>{' '}
                      {previewResult.intent}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="text-cyan-300">
                        {isFa ? 'زبان خروجی:' : 'Target Language:'}
                      </strong>{' '}
                      {previewResult.targetLanguage}
                    </span>
                    {previewResult.hadInjectionAttempt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-300">
                          {isFa
                            ? 'تلاش تزریق دستور خنثی شد'
                            : 'Prompt-injection sanitized'}
                        </span>
                      </>
                    )}
                    {previewResult.matchedBlockedTopic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-rose-300">
                          {isFa
                            ? `تطابق با موضوع مسدود: «${previewResult.matchedBlockedTopic}»`
                            : `Blocked topic hit: "${previewResult.matchedBlockedTopic}"`}
                        </span>
                      </>
                    )}
                  </div>
                  <pre
                    dir="auto"
                    className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#040812] p-2.5 font-mono text-[11px] leading-relaxed text-slate-200"
                  >
                    {previewResult.optimizedUserPrompt}
                  </pre>
                </div>
              )}
            </div>
          </AdminCard>
        </div>
      )}

      {/* ==================== SUBTAB 2: SURFACES, 3D & THEME ==================== */}
      {subtab === 'appearance_3d' && (
        <div className="space-y-4">
          <AdminCard
            title={
              isFa
                ? 'نقاط نمایش هوش مصنوعی در بخش‌های مختلف سایت'
                : 'AI Assistant Placement & UI Toggles'
            }
            description={
              isFa
                ? 'دقیقاً انتخاب کنید دستیار هوشمند در کدام قسمت‌های سایت، منوها و کارت‌های گفتگو قابل دسترسی و نمایش باشد.'
                : 'Choose exactly where visitors can launch or interact with the AI assistant across desktop, mobile, blog, and 3D.'
            }
          >
            <div className="divide-y divide-slate-800/80">
              <AdminToggleRow
                label={
                  isFa
                    ? 'دکمه شناور چت‌بات در گوشه صفحه'
                    : 'Show Floating AI Launcher Pill'
                }
                hint={
                  isFa
                    ? 'دکمه شناور پایین صفحه در حالت سه‌بعدی، دوبعدی و وبلاگ.'
                    : 'Bottom floating quick-launch pill visible across views.'
                }
                checked={draft.aiShowFloatingLauncher}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowFloatingLauncher',
                    next,
                    'دکمه شناور هوش مصنوعی',
                    'Floating AI launcher'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-floating-launcher"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'نمایش دکمه AI در نوار ناوبری و HUD بالا'
                    : 'Show AI Button in Navbar & Top HUD'
                }
                hint={
                  isFa
                    ? 'نمایش میانبر هوش مصنوعی در منوی بالای نسخه کلاسیک، منوی موبایل و نوار HUD سه‌بعدی.'
                    : 'Controls the top navigation bar, mobile drawer, and 3D top HUD AI buttons.'
                }
                checked={draft.aiShowInNavbar}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowInNavbar',
                    next,
                    'دکمه AI در نوار بالا',
                    'Navbar & HUD AI trigger'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-navbar"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'دکمه «پرسش درباره این مقاله» در صفحات وبلاگ'
                    : 'Show "Ask AI About Article" Button in Blog Posts'
                }
                hint={
                  isFa
                    ? 'زیر عنوان هر مقاله در وبلاگ، دکمه‌ای برای خلاصه‌سازی و پرسش مستقیم درباره همان مقاله قرار می‌دهد.'
                    : 'Displays a one-click Ask AI trigger beneath article headers inside Standalone Blog View.'
                }
                checked={draft.aiShowInBlogArticles}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowInBlogArticles',
                    next,
                    'دکمه AI در مقالات وبلاگ',
                    'Blog article Ask AI button'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-blog-articles"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'نمایش رصدخانه هوش مصنوعی در منظومه سه‌بعدی'
                    : 'Show AI Observatory in 3D Solar System'
                }
                hint={
                  isFa
                    ? 'ایستگاه سه‌بعدی روی مدار اختصاصی دور هسته مرکزی می‌چرخد و با کلیک پنجره گفتگو را باز می‌کند.'
                    : 'Places the orbiting clickable AI Neural Observatory inside the 3D Solar System.'
                }
                checked={draft.aiShowInSolarSystem}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowInSolarSystem',
                    next,
                    'نمایش ایستگاه AI در منظومه',
                    '3D Solar System AI station'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-3d"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'نمایش دکمه‌های سوالات پیشنهادی شروع گفتگو'
                    : 'Show Quick Starter Prompt Chips'
                }
                hint={
                  isFa
                    ? 'پیشنهاد چند سوال آماده در پایین پنجره گفتگو برای شروع سریع‌تر کاربر.'
                    : 'Displays clickable starter question buttons inside the chat drawer.'
                }
                checked={draft.aiShowStarterPrompts}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowStarterPrompts',
                    next,
                    'نمایش سوالات پیشنهادی',
                    'Starter prompts visibility'
                  )
                }
                isFa={isFa}
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'نمایش برچسب دسته‌بندی موضوع زیر پاسخ‌ها'
                    : 'Show Intent Tag Below Replies'
                }
                hint={
                  isFa
                    ? 'نمایش تگ‌هایی مانند «علمی و مهندسی»، «تحلیل مقاله» یا «سایت و پارسا وکیلی».'
                    : 'Displays the detected topic classification tag under assistant replies.'
                }
                checked={draft.aiShowIntentBadge}
                onChange={(next) =>
                  toggleImmediate(
                    'aiShowIntentBadge',
                    next,
                    'نمایش برچسب موضوع پاسخ',
                    'Response intent badge'
                  )
                }
                isFa={isFa}
              />
            </div>
          </AdminCard>

          <AdminCard
            title={
              isFa
                ? 'موقعیت پنجره چت و رنگ اختصاصی هوش مصنوعی'
                : 'Chat Drawer Position & Custom Accent Color'
            }
          >
            <div className="space-y-4">
              <AdminSegmentedChoice
                label={
                  isFa ? 'موقعیت پنجره چت و دکمه شناور' : 'Widget & Launcher Position'
                }
                hint={
                  isFa
                    ? 'در حالت «خودکار»، در فضای سه‌بعدی سمت چپ (مقابل پنل HUD) و در نسخه کلاسیک در سمت انتهای صفحه قرار می‌گیرد.'
                    : 'Auto avoids the right HUD drawer in 3D view and aligns cleanly with the layout in 2D/Blog.'
                }
                value={draft.aiWidgetPosition}
                onChange={(next) =>
                  persistSingleSetting(
                    'aiWidgetPosition',
                    next,
                    isFa ? 'موقعیت پنجره چت ذخیره شد.' : 'AI widget position saved.'
                  )
                }
                testIdPrefix="ai-pos"
                options={[
                  { value: 'auto', label: isFa ? 'هوشمند (خودکار)' : 'Auto (Smart)' },
                  { value: 'left', label: isFa ? 'همیشه چپ' : 'Always Left' },
                  { value: 'right', label: isFa ? 'همیشه راست' : 'Always Right' },
                ]}
              />

              <AdminColorPickerRow
                label={
                  isFa
                    ? 'رنگ تاکیدی پنجره گفتگو و رصدخانه سه‌بعدی'
                    : 'Chat Widget & 3D Observatory Accent Color'
                }
                value={draft.aiAccentColor}
                swatches={AI_ACCENT_SWATCHES}
                onSelectSwatch={(hex) =>
                  persistSingleSetting(
                    'aiAccentColor',
                    hex,
                    isFa ? 'رنگ دستیار هوشمند ذخیره شد.' : 'AI accent color saved.'
                  )
                }
                onChangeCustom={(hex) => updateField('aiAccentColor', hex)}
                isFa={isFa}
              />
            </div>
          </AdminCard>

          <AdminCard
            title={
              isFa
                ? 'تنظیمات اختصاصی ایستگاه هوش مصنوعی در منظومه سه‌بعدی'
                : '3D Solar System AI Station Settings'
            }
          >
            <div className="space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300">
                    {isFa
                      ? 'متن تابلوی نئونی رصدخانه در منظومه'
                      : '3D Station Signboard Marquee Title'}
                  </label>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500">
                    {draft.aiSolarStationTitleFa.length}/
                    {SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max}
                  </span>
                </div>
                <input
                  type="text"
                  data-testid="input-ai-solar-title"
                  maxLength={SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max}
                  value={draft.aiSolarStationTitleFa}
                  onChange={(e) =>
                    updateField('aiSolarStationTitleFa', e.target.value)
                  }
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <AdminSliderRow
                label={
                  isFa
                    ? 'ضریب سرعت چرخش مدار ایستگاه AI'
                    : 'AI Station Orbit Speed Multiplier'
                }
                hint={
                  isFa
                    ? 'مقدار 0 حرکت مداری رصدخانه را متوقف می‌کند؛ مقدار بالاتر سرعت چرخش دور هسته مرکزی را بیشتر می‌کند.'
                    : '0x pauses the AI station’s orbital revolution in place; higher values orbit faster around the Core.'
                }
                value={draft.aiOrbitSpeedMultiplier}
                defaultValue={DEFAULT_SITE_SETTINGS.aiOrbitSpeedMultiplier}
                min={SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min}
                max={SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}x`}
                onLiveChange={(v) => updateField('aiOrbitSpeedMultiplier', v)}
                onCommit={(v) =>
                  persistSingleSetting(
                    'aiOrbitSpeedMultiplier',
                    v,
                    isFa
                      ? 'سرعت مدار ایستگاه AI ذخیره شد.'
                      : 'AI station orbit speed saved.'
                  )
                }
                onStep={(delta) =>
                  stepNumericSetting(
                    'aiOrbitSpeedMultiplier',
                    delta,
                    SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min,
                    SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max,
                    2,
                    'سرعت مدار ایستگاه AI ذخیره شد.',
                    'AI station orbit speed saved.'
                  )
                }
                onReset={() =>
                  persistSingleSetting(
                    'aiOrbitSpeedMultiplier',
                    DEFAULT_SITE_SETTINGS.aiOrbitSpeedMultiplier,
                    isFa
                      ? 'سرعت مدار ایستگاه AI بازنشانی شد.'
                      : 'AI station orbit speed reset.'
                  )
                }
                isFa={isFa}
                testId="slider-ai-orbit-speed"
              />
            </div>
          </AdminCard>
        </div>
      )}

      {/* ==================== SUBTAB 3: MODEL, REASONING & QUOTAS ==================== */}
      {subtab === 'model_limits' && (
        <div className="space-y-4">
          <AdminCard
            title={isFa ? 'انتخاب مدل جمنای و سطح استدلال' : 'Gemini Model & Reasoning Depth'}
            description={
              isFa
                ? 'مدل پیش‌فرض gemini-2.5-flash (با بودجه ۸۱۹۲ توکن خروجی) و پشتیبان خودکار gemini-2.5-flash-lite تنظیم شده است.'
                : 'gemini-2.5-flash is the primary answer engine (8192 output tokens) with automatic runtime fallback to gemini-2.5-flash-lite.'
            }
          >
            <div className="space-y-4">
              <AdminSegmentedChoice
                label={isFa ? 'مدل هوش مصنوعی بک‌اند' : 'Backend AI Model'}
                value={draft.aiModel}
                onChange={(next) =>
                  persistSingleSetting(
                    'aiModel',
                    next,
                    isFa ? 'مدل هوش مصنوعی ذخیره شد.' : 'AI model saved.'
                  )
                }
                testIdPrefix="ai-model"
                options={[
                  {
                    value: 'smart-orchestrator',
                    label: isFa ? 'هوشمند چندمدله (Smart Orchestrator)' : 'Smart Multi-Model Orchestrator',
                    sublabel: isFa
                      ? 'مهندسی پرامپت + مشورت چند API متخصص + جمع‌بندی نهایی'
                      : 'Multi-stage prompt planner + specialist fan-out + synthesis',
                  },
                  {
                    value: 'symphony-orchestrator',
                    label: isFa ? 'سمفونی دانشمندان (Symphony Mode)' : 'Symphony Mode (Council of Scientists)',
                    sublabel: isFa
                      ? 'رهبر ارکستر، تحلیل موازی متخصصان، داور علمی و جمع‌بندی'
                      : '4-stage Conductor + Parallel Panel + Peer-Review Critic + Chief',
                  },
                  {
                    value: 'autonomous-agent',
                    label: isFa ? 'ایجنت خودکار (Autonomous Agent)' : 'Autonomous Agent Mode (ReAct Loop)',
                    sublabel: isFa
                      ? 'برنامه‌ریزی تا ۵ گام خودکار با ابزارهای وب، cuOpt و آرتیفکت'
                      : 'Autonomous <=5-step ReAct loop with Web, cuOpt, Artifacts & verification',
                  },
                  {
                    value: 'academic-writer',
                    label: isFa ? 'مقاله‌نویس آکادمیک (IEEE/ACM/Nature)' : 'Academic Paper Writer (IEEE/ACM/Nature)',
                    sublabel: isFa
                      ? 'نگارش ساختاریافته مقاله با فرمول‌های LaTeX و خروجی PDF/Word'
                      : 'Literature outline, technical math & peer-reviewed LaTeX paper',
                  },
                  {
                    value: 'gemini-3.5-flash',
                    label: 'Gemini 3.5 Flash',
                    sublabel: isFa ? 'پیش‌فرض اصلی و سریع' : 'Primary fast engine',
                  },
                  {
                    value: 'gemini-2.5-flash',
                    label: 'Gemini 2.5 Flash',
                    sublabel: isFa ? 'نسخه پایدار گوگل' : 'Stable balanced Gemini',
                  },
                  {
                    value: 'gemini-2.5-flash-lite',
                    label: 'Gemini 2.5 Flash Lite',
                    sublabel: isFa ? 'مدل پشتیبان سریع و سبک' : 'Stable lightweight fallback',
                  },
                  {
                    value: 'gemini-3.5-flash-lite',
                    label: 'Gemini 3.5 Flash Lite',
                    sublabel: isFa ? 'سبک و سهمیه‌دوست' : 'Lightweight high-quota',
                  },
                  {
                    value: 'gemini-4-hydrogen',
                    label: 'Gemini 4 Hydrogen',
                    sublabel: isFa ? 'نسل ۴ سبک و پرشتاب' : 'Fast 4th-gen model',
                  },
                  {
                    value: 'gemini-4-neon',
                    label: 'Gemini 4 Neon',
                    sublabel: isFa ? 'تحلیل علمی پیشرفته' : 'Deep reasoning tier',
                  },
                  {
                    value: 'nvidia/nemotron-3-ultra-550b-a55b',
                    label: 'NVIDIA Nemotron 3 Ultra 550B',
                    sublabel: isFa ? 'استدلال فوق‌عمیق 550B (NIM)' : 'Flagship 550B Thinking (NIM)',
                  },
                  {
                    value: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
                    label: 'NVIDIA Nemotron 3.5 VL 120B',
                    sublabel: isFa ? 'Thinking + Vision (NIM)' : 'Thinking + Vision (NIM)',
                  },
                  {
                    value: 'nvidia/nemotron-3.5-lightning-30b-a3b',
                    label: 'NVIDIA Nemotron 3.5 Lightning 30B',
                    sublabel: isFa ? 'استدلال سریع 30B (NIM)' : 'Fast Reasoning 30B (NIM)',
                  },
                  {
                    value: 'nvidia/nemotron-3.5-bolt-e4b',
                    label: 'NVIDIA Nemotron 3.5 Bolt E4B',
                    sublabel: isFa ? 'فوق‌سریع با تفکر (NIM)' : 'Ultra-fast Thinking (NIM)',
                  },
                  {
                    value: 'moonshotai/kimi-k3.1-pro',
                    label: 'Moonshot Kimi K3.1 Pro',
                    sublabel: isFa ? 'Vision + Reasoning (NIM)' : 'Vision + Reasoning (NIM)',
                  },
                  {
                    value: 'minimaxai/minimax-m3.1-flash',
                    label: 'MiniMax M3.1 Flash',
                    sublabel: isFa ? 'Vision سریع چندوجهی (NIM)' : 'Fast Multimodal Vision (NIM)',
                  },
                  {
                    value: 'z-ai/glm-5.3-flash',
                    label: 'Z.AI GLM 5.3 Flash',
                    sublabel: isFa ? 'تحلیل متنی دقیق و سریع (NIM)' : 'Crisp Analytical Text (NIM)',
                  },
                  {
                    value: 'perplexity-ai/pplx-decider-v1.3',
                    label: 'Perplexity Decider v1.3',
                    sublabel: isFa ? 'سرویس تصمیم‌گیری (/v1/decisions)' : 'Decisions API (/v1/decisions)',
                  },
                  {
                    value: 'nvidia/nemotron-3.5-decision-8b',
                    label: 'NVIDIA Nemotron 3.5 Decision 8B',
                    sublabel: isFa ? 'سرویس SystemOne (/v1/systemone)' : 'SystemOne API (/v1/systemone)',
                  },
                  {
                    value: 'kumo-tabular',
                    label: 'NVIDIA Kumo Tabular',
                    sublabel: isFa ? 'پیش‌بینی داده‌های جدولی (Tabular ML)' : 'Structured Tabular Predictions',
                  },
                  {
                    value: 'kumo-relational',
                    label: 'NVIDIA Kumo Relational',
                    sublabel: isFa ? 'پیش‌بینی جداول رابطه‌ای (Relational ML)' : 'Multi-Table Relational Predictions',
                  },
                ]}
              />

              <AdminSegmentedChoice
                label={isFa ? 'سطح تفکر و استدلال (Thinking Level)' : 'Reasoning / Thinking Depth'}
                hint={
                  isFa
                    ? 'در مدل‌های Gemini 4 در صورت انتخاب «حداقل»، سرور به‌طور خودکار سطح Low را اعمال می‌کند تا خطا رخ ندهد.'
                    : 'On Gemini 4 models, Minimal safely maps to Low automatically for compatibility.'
                }
                columns={4}
                value={draft.aiThinkingLevel}
                onChange={(next) =>
                  persistSingleSetting(
                    'aiThinkingLevel',
                    next,
                    isFa ? 'سطح استدلال مدل ذخیره شد.' : 'Thinking depth saved.'
                  )
                }
                testIdPrefix="ai-thinking"
                options={[
                  {
                    value: 'minimal',
                    label: isFa ? 'حداقل (سریع)' : 'Minimal',
                  },
                  {
                    value: 'low',
                    label: isFa ? 'کم' : 'Low',
                  },
                  {
                    value: 'medium',
                    label: isFa ? 'متعادل' : 'Medium',
                  },
                  {
                    value: 'high',
                    label: isFa ? 'عمیق' : 'High',
                  },
                ]}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <AdminSegmentedChoice
                  label={isFa ? 'زبان پاسخ‌گویی' : 'Reply Language'}
                  value={draft.aiReplyLanguage}
                  onChange={(next) =>
                    persistSingleSetting(
                      'aiReplyLanguage',
                      next,
                      isFa ? 'زبان پاسخ‌گویی ذخیره شد.' : 'Reply language saved.'
                    )
                  }
                  options={[
                    {
                      value: 'auto',
                      label: isFa ? 'هوشمند (مطابق سوال)' : 'Auto-Detect',
                    },
                    {
                      value: 'fa',
                      label: isFa ? 'همیشه فارسی' : 'Always Persian',
                    },
                    {
                      value: 'en',
                      label: isFa ? 'همیشه انگلیسی' : 'Always English',
                    },
                  ]}
                />
                <AdminSegmentedChoice
                  label={isFa ? 'سطح جزئیات پاسخ' : 'Response Detail Level'}
                  value={draft.aiResponseDetail}
                  onChange={(next) =>
                    persistSingleSetting(
                      'aiResponseDetail',
                      next,
                      isFa ? 'سطح جزئیات پاسخ ذخیره شد.' : 'Response detail saved.'
                    )
                  }
                  options={[
                    { value: 'concise', label: isFa ? 'کوتاه' : 'Concise' },
                    { value: 'balanced', label: isFa ? 'متعادل' : 'Balanced' },
                    { value: 'detailed', label: isFa ? 'جامع' : 'Detailed' },
                  ]}
                />
              </div>
            </div>
          </AdminCard>

          <AdminCard
            title={
              isFa
                ? 'سهمیه درخواست، طول پیام و حافظه گفتگو'
                : 'Rate Limits, Character Cap & Conversation Memory'
            }
            description={
              isFa
                ? 'کنترل دقیق مصرف سهمیه API رایگان، حداکثر طول هر پرسش و تعداد پیام‌های قبلی که به‌عنوان حافظه به مدل فرستاده می‌شود.'
                : 'Protect your Gemini quota and tune latency by adjusting per-visitor throttling, prompt length, and history window.'
            }
          >
            <div className="space-y-3">
              <AdminSliderRow
                label={
                  isFa
                    ? 'سهمیه مجاز هر کاربر در ۵ دقیقه'
                    : 'Rate Limit (Requests / 5 Min per IP)'
                }
                value={draft.aiRateLimitPer5Min}
                defaultValue={DEFAULT_SITE_SETTINGS.aiRateLimitPer5Min}
                min={SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.min}
                max={SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.max}
                step={1}
                formatValue={(v) =>
                  isFa ? `${Math.round(v)} درخواست` : `${Math.round(v)} req`
                }
                onLiveChange={(v) => updateField('aiRateLimitPer5Min', Math.round(v))}
                onCommit={(v) =>
                  persistSingleSetting(
                    'aiRateLimitPer5Min',
                    Math.round(v),
                    isFa ? 'سهمیه درخواست AI ذخیره شد.' : 'AI rate limit saved.'
                  )
                }
                onStep={(delta) =>
                  stepNumericSetting(
                    'aiRateLimitPer5Min',
                    delta,
                    SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.min,
                    SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.max,
                    0,
                    'سهمیه درخواست AI ذخیره شد.',
                    'AI rate limit saved.'
                  )
                }
                onReset={() =>
                  persistSingleSetting(
                    'aiRateLimitPer5Min',
                    DEFAULT_SITE_SETTINGS.aiRateLimitPer5Min,
                    isFa ? 'سهمیه درخواست AI بازنشانی شد.' : 'AI rate limit reset.'
                  )
                }
                isFa={isFa}
                testId="slider-ai-rate-limit"
              />

              <AdminSliderRow
                label={
                  isFa
                    ? 'حداکثر طول مجاز پیام کاربر (کاراکتر)'
                    : 'Max User Message Length (Characters)'
                }
                value={draft.aiMaxPromptLength}
                defaultValue={DEFAULT_SITE_SETTINGS.aiMaxPromptLength}
                min={SITE_SETTINGS_LIMITS.aiMaxPromptLength.min}
                max={SITE_SETTINGS_LIMITS.aiMaxPromptLength.max}
                step={50}
                formatValue={(v) => `${Math.round(v)} ch`}
                onLiveChange={(v) => updateField('aiMaxPromptLength', Math.round(v))}
                onCommit={(v) =>
                  persistSingleSetting(
                    'aiMaxPromptLength',
                    Math.round(v),
                    isFa ? 'سقف طول پیام ذخیره شد.' : 'Max prompt length saved.'
                  )
                }
                onStep={(delta) =>
                  stepNumericSetting(
                    'aiMaxPromptLength',
                    delta,
                    SITE_SETTINGS_LIMITS.aiMaxPromptLength.min,
                    SITE_SETTINGS_LIMITS.aiMaxPromptLength.max,
                    0,
                    'سقف طول پیام ذخیره شد.',
                    'Max prompt length saved.'
                  )
                }
                onReset={() =>
                  persistSingleSetting(
                    'aiMaxPromptLength',
                    DEFAULT_SITE_SETTINGS.aiMaxPromptLength,
                    isFa ? 'سقف طول پیام بازنشانی شد.' : 'Max prompt length reset.'
                  )
                }
                isFa={isFa}
                testId="slider-ai-max-prompt"
              />

              <AdminSliderRow
                label={
                  isFa
                    ? 'حافظه مکالمه (تعداد پیام‌های قبلی ارسالی به مدل)'
                    : 'Conversation History Window (Turns)'
                }
                hint={
                  isFa
                    ? 'مقدار 0 یعنی هر سوال مستقل و بدون حافظه قبلی پاسخ داده می‌شود.'
                    : '0 treats every message independently without prior conversation history.'
                }
                value={draft.aiMaxHistoryTurns}
                defaultValue={DEFAULT_SITE_SETTINGS.aiMaxHistoryTurns}
                min={SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.min}
                max={SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.max}
                step={1}
                formatValue={(v) =>
                  isFa ? `${Math.round(v)} نوبت` : `${Math.round(v)} turns`
                }
                onLiveChange={(v) => updateField('aiMaxHistoryTurns', Math.round(v))}
                onCommit={(v) =>
                  persistSingleSetting(
                    'aiMaxHistoryTurns',
                    Math.round(v),
                    isFa ? 'حافظه گفتگو ذخیره شد.' : 'History window saved.'
                  )
                }
                onStep={(delta) =>
                  stepNumericSetting(
                    'aiMaxHistoryTurns',
                    delta,
                    SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.min,
                    SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.max,
                    0,
                    'حافظه گفتگو ذخیره شد.',
                    'History window saved.'
                  )
                }
                onReset={() =>
                  persistSingleSetting(
                    'aiMaxHistoryTurns',
                    DEFAULT_SITE_SETTINGS.aiMaxHistoryTurns,
                    isFa ? 'حافظه گفتگو بازنشانی شد.' : 'History window reset.'
                  )
                }
                isFa={isFa}
                testId="slider-ai-history-turns"
              />
            </div>
          </AdminCard>
        </div>
      )}

      {/* ==================== SUBTAB 4: INSTRUCTIONS & GUARDRAILS ==================== */}
      {subtab === 'instructions_knowledge' && (
        <div className="space-y-4">
          {/* Quick Presets */}
          <AdminCard
            title={isFa ? 'الگوهای آماده شخصیت و دستورالعمل' : 'Quick Persona & Instruction Presets'}
            description={
              isFa
                ? 'با یک کلیک لحن و دستورالعمل پیشنهادی را بارگذاری کنید و سپس در کادرهای پایین ویرایش نمایید.'
                : 'Apply a curated instruction preset with one click, then fine-tune any field below.'
            }
          >
            <div className="flex flex-wrap gap-2">
              {AI_ADMIN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-white"
                >
                  <Wand2 className="h-3.5 w-3.5 text-cyan-400" />
                  <span>{isFa ? preset.labelFa : preset.labelEn}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  updateField('aiAssistantNameFa', DEFAULT_SITE_SETTINGS.aiAssistantNameFa);
                  updateField('aiAssistantNameEn', DEFAULT_SITE_SETTINGS.aiAssistantNameEn);
                  updateField('aiWelcomeMessageFa', DEFAULT_SITE_SETTINGS.aiWelcomeMessageFa);
                  updateField('aiWelcomeMessageEn', DEFAULT_SITE_SETTINGS.aiWelcomeMessageEn);
                  updateField('aiPlaceholderFa', DEFAULT_SITE_SETTINGS.aiPlaceholderFa);
                  updateField('aiPlaceholderEn', DEFAULT_SITE_SETTINGS.aiPlaceholderEn);
                  updateField('aiSiteOwnerContextFa', DEFAULT_SITE_SETTINGS.aiSiteOwnerContextFa);
                  updateField('aiSiteOwnerContextEn', DEFAULT_SITE_SETTINGS.aiSiteOwnerContextEn);
                  updateField('aiQuickPromptsFa', DEFAULT_SITE_SETTINGS.aiQuickPromptsFa);
                  updateField('aiQuickPromptsEn', DEFAULT_SITE_SETTINGS.aiQuickPromptsEn);
                  updateField('aiSolarStationTitleFa', DEFAULT_SITE_SETTINGS.aiSolarStationTitleFa);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 px-3 py-1.5 text-xs text-slate-300 hover:border-amber-400/50 hover:text-amber-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isFa ? 'بازنشانی متن‌های AI' : 'Reset AI Copy'}</span>
              </button>
            </div>
          </AdminCard>

          {/* Identity, Welcome, Placeholders & Tone */}
          <AdminCard
            title={
              isFa
                ? 'نام دستیار، پیام خوش‌آمد، راهنمای تایپ و لحن'
                : 'Identity, Welcome Copy, Composer Placeholder & Tone'
            }
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'نام دستیار (فارسی)' : 'Assistant Name (FA)'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    data-testid="input-ai-name-fa"
                    maxLength={SITE_SETTINGS_LIMITS.aiAssistantNameFa.max}
                    value={draft.aiAssistantNameFa}
                    onChange={(e) => updateField('aiAssistantNameFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'نام دستیار (انگلیسی)' : 'Assistant Name (EN)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    data-testid="input-ai-name-en"
                    maxLength={SITE_SETTINGS_LIMITS.aiAssistantNameEn.max}
                    value={draft.aiAssistantNameEn}
                    onChange={(e) => updateField('aiAssistantNameEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'متن داخل کادر تایپ (فارسی)' : 'Input Placeholder (FA)'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    maxLength={SITE_SETTINGS_LIMITS.aiPlaceholderFa.max}
                    value={draft.aiPlaceholderFa}
                    onChange={(e) => updateField('aiPlaceholderFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'متن داخل کادر تایپ (انگلیسی)' : 'Input Placeholder (EN)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={SITE_SETTINGS_LIMITS.aiPlaceholderEn.max}
                    value={draft.aiPlaceholderEn}
                    onChange={(e) => updateField('aiPlaceholderEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'پیام خوش‌آمدگویی (فارسی)' : 'Welcome Message (FA)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    maxLength={SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.max}
                    value={draft.aiWelcomeMessageFa}
                    onChange={(e) => updateField('aiWelcomeMessageFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'پیام خوش‌آمدگویی (انگلیسی)' : 'Welcome Message (EN)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    maxLength={SITE_SETTINGS_LIMITS.aiWelcomeMessageEn.max}
                    value={draft.aiWelcomeMessageEn}
                    onChange={(e) => updateField('aiWelcomeMessageEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <AdminSegmentedChoice
                label={isFa ? 'شخصیت و لحن پاسخ‌گویی' : 'Assistant Persona Tone'}
                value={draft.aiPersonaTone}
                onChange={(next) =>
                  persistSingleSetting(
                    'aiPersonaTone',
                    next,
                    isFa ? 'شخصیت دستیار ذخیره شد.' : 'Persona tone saved.'
                  )
                }
                options={[
                  {
                    value: 'scientific-mentor',
                    label: isFa ? 'استاد و مربی علمی' : 'Scientific Mentor',
                    sublabel: isFa ? 'عمیق، دقیق و آموزشی' : 'Insightful & clear',
                  },
                  {
                    value: 'friendly-guide',
                    label: isFa ? 'راهنمای صمیمی' : 'Friendly Guide',
                    sublabel: isFa ? 'گرم، ساده و همراه' : 'Warm & welcoming',
                  },
                  {
                    value: 'concise-engineer',
                    label: isFa ? 'مهندس خلاصه‌گو' : 'Concise Engineer',
                    sublabel: isFa ? 'مستقیم و فنی' : 'Direct & technical',
                  },
                ]}
              />
            </div>
          </AdminCard>

          {/* Backend Knowledge Sources & Scope Switches */}
          <AdminCard
            title={
              isFa
                ? 'منابع دانش، بهینه‌ساز پرامپت و دامنه موضوعات مجاز'
                : 'Backend Data Feeds, Optimizer & Topic Scope'
            }
          >
            <div className="divide-y divide-slate-800/80">
              <AdminToggleRow
                label={
                  isFa
                    ? 'بهینه‌سازی خودکار پرامپت کاربر در بک‌اند'
                    : 'Backend Prompt Cleaner & Optimizer'
                }
                hint={
                  isFa
                    ? 'پیام کاربر را تمیزسازی (اصلاح حروف، ضد تزریق دستور)، دسته‌بندی و پیش از ارسال به جمنای ساختاربندی می‌کند.'
                    : 'Sanitizes queries, blocks prompt-injection syntax, classifies intent, and wraps active page context.'
                }
                checked={draft.aiPromptOptimizerEnabled}
                onChange={(next) =>
                  toggleImmediate(
                    'aiPromptOptimizerEnabled',
                    next,
                    'بهینه‌ساز پرامپت بک‌اند',
                    'Backend Prompt Optimizer'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-optimizer"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'اجازه پاسخ به سوالات علمی و مهندسی آزاد'
                    : 'Allow General Scientific & Engineering Q&A'
                }
                hint={
                  isFa
                    ? 'در صورت خاموش بودن، هوش مصنوعی فقط درباره پارسا وکیلی، مقالات وبلاگ، پروژه‌ها و فروشگاه پاسخ می‌دهد.'
                    : 'When Off, restricts answers strictly to site, portfolio, blog, and hardware store topics.'
                }
                checked={draft.aiAllowScientificQuestions}
                onChange={(next) =>
                  toggleImmediate(
                    'aiAllowScientificQuestions',
                    next,
                    'پاسخ به سوالات علمی آزاد',
                    'General scientific Q&A'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-scientific"
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'تغذیه خودکار مقالات وبلاگ به هوش مصنوعی'
                    : 'Include Live Blog Articles Context'
                }
                checked={draft.aiIncludeLiveBlogContext}
                onChange={(next) =>
                  toggleImmediate(
                    'aiIncludeLiveBlogContext',
                    next,
                    'دسترسی هوش مصنوعی به مقالات وبلاگ',
                    'Live Blog Context'
                  )
                }
                isFa={isFa}
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'تغذیه خودکار پروژه‌های پورتفولیو به هوش مصنوعی'
                    : 'Include Live Portfolio Projects Context'
                }
                checked={draft.aiIncludeLiveProjectsContext}
                onChange={(next) =>
                  toggleImmediate(
                    'aiIncludeLiveProjectsContext',
                    next,
                    'دسترسی هوش مصنوعی به پروژه‌ها',
                    'Live Projects Context'
                  )
                }
                isFa={isFa}
              />
              <AdminToggleRow
                label={
                  isFa
                    ? 'تغذیه خودکار محصولات و قیمت‌های فروشگاه'
                    : 'Include Live Hardware Shop Catalog Context'
                }
                checked={draft.aiIncludeLiveShopContext}
                onChange={(next) =>
                  toggleImmediate(
                    'aiIncludeLiveShopContext',
                    next,
                    'دسترسی هوش مصنوعی به فروشگاه',
                    'Live Hardware Shop Context'
                  )
                }
                isFa={isFa}
                testId="toggle-ai-shop-context"
              />
            </div>
          </AdminCard>

          {/* System Instructions, Blocked Topics & Custom KB */}
          <AdminCard
            title={
              isFa
                ? 'دستورالعمل‌های اصلی، خط قرمزها و پایگاه دانش اختصاصی'
                : 'System Instructions, Restricted Topics & Knowledge Base'
            }
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">
                      {isFa ? 'اینستراکشن اصلی ادمین (فارسی)' : 'Admin Instructions (FA)'}
                    </label>
                    <span className="font-mono text-[10px] tabular-nums text-slate-500">
                      {draft.aiSystemInstructionsFa.length}/
                      {SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    dir="rtl"
                    data-testid="input-ai-instructions-fa"
                    maxLength={SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max}
                    value={draft.aiSystemInstructionsFa}
                    onChange={(e) =>
                      updateField('aiSystemInstructionsFa', e.target.value)
                    }
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">
                      {isFa ? 'اینستراکشن اصلی ادمین (انگلیسی)' : 'Admin Instructions (EN)'}
                    </label>
                    <span className="font-mono text-[10px] tabular-nums text-slate-500">
                      {draft.aiSystemInstructionsEn.length}/
                      {SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    dir="ltr"
                    data-testid="input-ai-instructions-en"
                    maxLength={SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max}
                    value={draft.aiSystemInstructionsEn}
                    onChange={(e) =>
                      updateField('aiSystemInstructionsEn', e.target.value)
                    }
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'قواعد پاسخ به سوالات علمی (فارسی)' : 'Scientific Q&A Rules (FA)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    maxLength={SITE_SETTINGS_LIMITS.aiScientificScopeFa.max}
                    value={draft.aiScientificScopeFa}
                    onChange={(e) => updateField('aiScientificScopeFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'قواعد پاسخ به سوالات علمی (انگلیسی)' : 'Scientific Q&A Rules (EN)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    maxLength={SITE_SETTINGS_LIMITS.aiScientificScopeEn.max}
                    value={draft.aiScientificScopeEn}
                    onChange={(e) => updateField('aiScientificScopeEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'اطلاعات پایه درباره شما و سایت (فارسی)' : 'Owner & Site Context (FA)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    maxLength={SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.max}
                    value={draft.aiSiteOwnerContextFa}
                    onChange={(e) => updateField('aiSiteOwnerContextFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa ? 'اطلاعات پایه درباره شما و سایت (انگلیسی)' : 'Owner & Site Context (EN)'}
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    maxLength={SITE_SETTINGS_LIMITS.aiSiteOwnerContextEn.max}
                    value={draft.aiSiteOwnerContextEn}
                    onChange={(e) => updateField('aiSiteOwnerContextEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-rose-200">
                    {isFa
                      ? 'کلمات و موضوعات ممنوعه / خط قرمز ادمین (جدا شده با کاما یا خط جدید)'
                      : 'Restricted / Blocked Topics Guardrail (comma or newline separated)'}
                  </label>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500">
                    {draft.aiBlockedTopics.length}/{SITE_SETTINGS_LIMITS.aiBlockedTopics.max}
                  </span>
                </div>
                <textarea
                  rows={2}
                  data-testid="input-ai-blocked-topics"
                  maxLength={SITE_SETTINGS_LIMITS.aiBlockedTopics.max}
                  value={draft.aiBlockedTopics}
                  onChange={(e) => updateField('aiBlockedTopics', e.target.value)}
                  placeholder={
                    isFa
                      ? 'مثال: سیاست، شرط‌بندی، قیمت دلار، موضوعات متفرقه...'
                      : 'Example: politics, gambling, unrelated topics...'
                  }
                  className={ADMIN_INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  {isFa
                    ? 'اگر سوال کاربر شامل این واژه‌ها باشد، سرور بدون مصرف سهمیه API با احترام پاسخ را محدود می‌کند.'
                    : 'Matching requests are politely declined server-side before consuming any Gemini quota.'}
                </p>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300">
                    {isFa
                      ? 'پایگاه دانش اختصاصی و نکات دلخواه ادمین (FAQ / یادداشت‌های ویژه)'
                      : 'Custom Knowledge Base & Extra Notes (FAQ / Custom Context)'}
                  </label>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500">
                    {draft.aiKnowledgeBase.length}/{SITE_SETTINGS_LIMITS.aiKnowledgeBase.max}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={draft.aiKnowledgeBase}
                  maxLength={SITE_SETTINGS_LIMITS.aiKnowledgeBase.max}
                  onChange={(e) => updateField('aiKnowledgeBase', e.target.value)}
                  placeholder={
                    isFa
                      ? 'مثال: ساعات پاسخ‌گویی، نحوه سفارش طراحی برد PCB سفارشی، منابع علمی پیشنهادی یا توضیحات اضافه درباره مقالات...'
                      : 'Example: Consulting availability, custom PCB design intake steps, or extra background facts for the AI...'
                  }
                  className={ADMIN_INPUT_CLASS}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa
                      ? 'سوالات پیشنهادی شروع گفتگو (فارسی - هر خط یک سوال)'
                      : 'Quick Starter Prompts (FA, one per line)'}
                  </label>
                  <textarea
                    rows={4}
                    dir="rtl"
                    maxLength={SITE_SETTINGS_LIMITS.aiQuickPromptsFa.max}
                    value={draft.aiQuickPromptsFa}
                    onChange={(e) => updateField('aiQuickPromptsFa', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {isFa
                      ? 'سوالات پیشنهادی شروع گفتگو (انگلیسی - هر خط یک سوال)'
                      : 'Quick Starter Prompts (EN, one per line)'}
                  </label>
                  <textarea
                    rows={4}
                    dir="ltr"
                    maxLength={SITE_SETTINGS_LIMITS.aiQuickPromptsEn.max}
                    value={draft.aiQuickPromptsEn}
                    onChange={(e) => updateField('aiQuickPromptsEn', e.target.value)}
                    className={ADMIN_INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          </AdminCard>
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        <Sliders className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <span>
          {isFa
            ? 'سوئیچ‌ها، انتخاب‌گرها و اسلایدرها بلافاصله ذخیره می‌شوند؛ برای تغییرات متنی دکمه «ذخیره تغییرات» پایین پنل را بزنید.'
            : 'Switches, selectors, and sliders save live; click Save Changes below to persist text edits.'}
        </span>
      </div>

      <AiAdminDashboard
        isOpen={dashboardOpen}
        isRtl={isFa}
        onClose={() => setDashboardOpen(false)}
      />
    </div>
  );
};
