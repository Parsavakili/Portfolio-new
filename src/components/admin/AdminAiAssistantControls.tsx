import React, { useState } from 'react';
import { Bot, Play, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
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
  AdminSegmentedChoice,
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
  } | null>(null);

  const applyPreset = (preset: AiPreset) => {
    updateField('aiPersonaTone', preset.tone);
    updateField('aiResponseDetail', preset.detail);
    updateField('aiSystemInstructionsFa', preset.instructionsFa);
    updateField('aiSystemInstructionsEn', preset.instructionsEn);
    updateField('aiScientificScopeFa', preset.scientificFa);
    updateField('aiScientificScopeEn', preset.scientificEn);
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
          settingsOverride: {
            aiEnabled: draft.aiEnabled,
            aiPromptOptimizerEnabled: draft.aiPromptOptimizerEnabled,
            aiIncludeLiveBlogContext: draft.aiIncludeLiveBlogContext,
            aiIncludeLiveProjectsContext: draft.aiIncludeLiveProjectsContext,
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
          },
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

  return (
    <div className="space-y-5" data-testid="admin-ai-assistant-panel">
      {/* 1. Master Controls & Solar System Placement */}
      <AdminCard
        tone="cyan"
        title={
          isFa
            ? 'دستیار هوشمند جمنای ۳.۵ (Gemini 3.5 Flash Lite)'
            : 'Gemini 3.5 Flash Lite AI Assistant'
        }
        description={
          isFa
            ? 'مدل رایگان Gemini 3.5 در بک‌اند فعال است؛ کلید API از بخش Settings > Secrets خوانده می‌شود. پیام کاربر ابتدا در سرور تمیز و بهینه‌سازی می‌شود و سپس همراه با دستورالعمل‌های شما به مدل ارسال می‌گردد.'
            : 'Uses the free-tier gemini-3.5-flash-lite model server-side (key managed via Settings > Secrets). Every visitor message is cleaned, classified, and optimized on the server before calling Gemini.'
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
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            label={isFa ? 'فعال بودن دستیار هوشمند در سایت' : 'Enable AI Assistant Across Site'}
            hint={
              isFa
                ? 'با خاموش کردن، آیکون چت‌بات و رصدخانه هوش مصنوعی در سایت غیرفعال می‌شوند.'
                : 'Disables the floating assistant launcher, top bar buttons, and chat endpoint.'
            }
            checked={draft.aiEnabled}
            onChange={(next) =>
              toggleImmediate(
                'aiEnabled',
                next,
                'وضعیت دستیار هوشمند',
                'AI Assistant visibility'
              )
            }
            isFa={isFa}
            testId="toggle-ai-enabled"
          />
          <AdminToggleRow
            label={
              isFa
                ? 'نمایش رصدخانه هوش مصنوعی در منظومه سه‌بعدی'
                : 'Show AI Observatory in 3D Solar System'
            }
            hint={
              isFa
                ? 'ایستگاه سه‌بعدی هوش مصنوعی روی مدار اختصاصی دور هسته مرکزی می‌چرخد و با کلیک چت را باز می‌کند.'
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
                ? 'بهینه‌سازی خودکار پرامپت کاربر در بک‌اند'
                : 'Backend Prompt Cleaner & Optimizer'
            }
            hint={
              isFa
                ? 'پیام کاربر را نرمال‌سازی (حروف عربی/فارسی و جلوگیری از تزریق دستور)، دسته‌بندی علمی/مقاله/سایت و ساختاربندی می‌کند.'
                : 'Cleans raw queries, normalizes characters, guards against prompt injection, detects intent, and injects active article/page context.'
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
                ? 'تغذیه خودکار مقالات وبلاگ به هوش مصنوعی'
                : 'Include Live Blog Articles Context'
            }
            hint={
              isFa
                ? 'کاربر می‌تواند درباره مطالب و مقالات منتشرشده وبلاگ مستقیم از هوش مصنوعی بپرسد.'
                : 'Automatically feeds published blog posts & open article text into the backend context.'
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
                ? 'تغذیه خودکار پروژه‌ها و فروشگاه به هوش مصنوعی'
                : 'Include Live Projects & Portfolio Context'
            }
            hint={
              isFa
                ? 'اطلاعات به‌روز پروژه‌های مهندسی و محصولات فروشگاه برای پاسخ‌گویی دقیق استفاده می‌شوند.'
                : 'Automatically grounds replies in live portfolio projects and hardware storefront items.'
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
        </div>
      </AdminCard>

      {/* 2. Quick Instruction Presets */}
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
              updateField('aiSiteOwnerContextFa', DEFAULT_SITE_SETTINGS.aiSiteOwnerContextFa);
              updateField('aiSiteOwnerContextEn', DEFAULT_SITE_SETTINGS.aiSiteOwnerContextEn);
              updateField('aiQuickPromptsFa', DEFAULT_SITE_SETTINGS.aiQuickPromptsFa);
              updateField('aiQuickPromptsEn', DEFAULT_SITE_SETTINGS.aiQuickPromptsEn);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 px-3 py-1.5 text-xs text-slate-300 hover:border-amber-400/50 hover:text-amber-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isFa ? 'بازنشانی متن‌های AI' : 'Reset AI Copy'}</span>
          </button>
        </div>
      </AdminCard>

      {/* 3. Identity & Behavior Choices */}
      <AdminCard
        title={isFa ? 'نام، پیام خوش‌آمد و رفتار پاسخ‌گویی' : 'Identity, Welcome Message & Tone'}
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

      {/* 4. Core Admin Instructions & Domain Scopes */}
      <AdminCard
        title={isFa ? 'دستورالعمل‌های اصلی و قواعد رفتار (System Instructions)' : 'Primary System Instructions & Domain Rules'}
        description={
          isFa
            ? 'این قوانین در هر مکالمه به عنوان دستور سطح‌بالا به مدل Gemini 3.5 تزریق می‌شوند.'
            : 'Injected into every backend conversation as high-priority instructions for Gemini 3.5.'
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
                  {draft.aiSystemInstructionsFa.length}/{SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max}
                </span>
              </div>
              <textarea
                rows={4}
                dir="rtl"
                data-testid="input-ai-instructions-fa"
                maxLength={SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max}
                value={draft.aiSystemInstructionsFa}
                onChange={(e) => updateField('aiSystemInstructionsFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-300">
                  {isFa ? 'اینستراکشن اصلی ادمین (انگلیسی)' : 'Admin Instructions (EN)'}
                </label>
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  {draft.aiSystemInstructionsEn.length}/{SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max}
                </span>
              </div>
              <textarea
                rows={4}
                dir="ltr"
                data-testid="input-ai-instructions-en"
                maxLength={SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max}
                value={draft.aiSystemInstructionsEn}
                onChange={(e) => updateField('aiSystemInstructionsEn', e.target.value)}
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

      {/* 5. Backend Prompt Optimizer Tester */}
      <AdminCard
        title={
          isFa
            ? 'آزمایشگاه تمیزسازی و بهینه‌سازی پرامپت بک‌اند'
            : 'Backend Prompt Optimizer Live Preview'
        }
        description={
          isFa
            ? 'یک پیام خام و محاوره‌ای وارد کنید تا ببینید بک‌اند دقیقاً چه پرامپت تمیز و ساختاریافته‌ای برای Gemini 3.5 می‌سازد.'
            : 'Enter any raw visitor message to inspect the exact cleaned and context-enriched prompt generated on the backend.'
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
              </div>
              <pre
                dir="auto"
                className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#040812] p-2.5 font-mono text-[11px] leading-relaxed text-slate-200"
              >
                {previewResult.optimizedUserPrompt}
              </pre>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Bot className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>
              {isFa
                ? 'مدل متصل: gemini-3.5-flash-lite (رایگان) — کلید API در تنظیمات محرمانه سرور (Settings > Secrets) نگه‌داری می‌شود.'
                : 'Connected model: gemini-3.5-flash-lite (free tier) — API key managed via server Settings > Secrets.'}
            </span>
          </div>
        </div>
      </AdminCard>
    </div>
  );
};
