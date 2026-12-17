import React from 'react';
import { RotateCcw, Wand2 } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
} from '../../../store/useSiteSettingsStore';
import {
  ADMIN_INPUT_CLASS,
  AdminCard,
  AdminSegmentedChoice,
  AdminToggleRow,
} from '../AdminControlPrimitives';
import {
  AI_ADMIN_PRESETS,
  type AdminAiAssistantControlsProps,
  type AiPreset,
} from './types';

export const InstructionsKnowledgeTab: React.FC<AdminAiAssistantControlsProps> = ({
  draft,
  updateField,
  toggleImmediate,
  persistSingleSetting,
  isFa,
}) => {
  const applyPreset = (preset: AiPreset) => {
    updateField('aiPersonaTone', preset.tone);
    updateField('aiResponseDetail', preset.detail);
    updateField('aiSystemInstructionsFa', preset.instructionsFa);
    updateField('aiSystemInstructionsEn', preset.instructionsEn);
    updateField('aiScientificScopeFa', preset.scientificFa);
    updateField('aiScientificScopeEn', preset.scientificEn);
  };

  return (
    <div className="space-y-4">
      {/* Quick Presets */}
      <AdminCard
        title={
          isFa ? 'الگوهای آماده شخصیت و دستورالعمل' : 'Quick Persona & Instruction Presets'
        }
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
              updateField(
                'aiSiteOwnerContextFa',
                DEFAULT_SITE_SETTINGS.aiSiteOwnerContextFa
              );
              updateField(
                'aiSiteOwnerContextEn',
                DEFAULT_SITE_SETTINGS.aiSiteOwnerContextEn
              );
              updateField('aiQuickPromptsFa', DEFAULT_SITE_SETTINGS.aiQuickPromptsFa);
              updateField('aiQuickPromptsEn', DEFAULT_SITE_SETTINGS.aiQuickPromptsEn);
              updateField(
                'aiSolarStationTitleFa',
                DEFAULT_SITE_SETTINGS.aiSolarStationTitleFa
              );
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
              <label
                htmlFor="admin-ai-aiAssistantNameFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'نام دستیار (فارسی)' : 'Assistant Name (FA)'}
              </label>
              <input
                id="admin-ai-aiAssistantNameFa"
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
              <label
                htmlFor="admin-ai-aiAssistantNameEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'نام دستیار (انگلیسی)' : 'Assistant Name (EN)'}
              </label>
              <input
                id="admin-ai-aiAssistantNameEn"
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
              <label
                htmlFor="admin-ai-aiPlaceholderFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'متن داخل کادر تایپ (فارسی)' : 'Input Placeholder (FA)'}
              </label>
              <input
                id="admin-ai-aiPlaceholderFa"
                type="text"
                dir="rtl"
                maxLength={SITE_SETTINGS_LIMITS.aiPlaceholderFa.max}
                value={draft.aiPlaceholderFa}
                onChange={(e) => updateField('aiPlaceholderFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="admin-ai-aiPlaceholderEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'متن داخل کادر تایپ (انگلیسی)' : 'Input Placeholder (EN)'}
              </label>
              <input
                id="admin-ai-aiPlaceholderEn"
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
              <label
                htmlFor="admin-ai-aiWelcomeMessageFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'پیام خوش‌آمدگویی (فارسی)' : 'Welcome Message (FA)'}
              </label>
              <textarea
                id="admin-ai-aiWelcomeMessageFa"
                rows={3}
                dir="rtl"
                maxLength={SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.max}
                value={draft.aiWelcomeMessageFa}
                onChange={(e) => updateField('aiWelcomeMessageFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="admin-ai-aiWelcomeMessageEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'پیام خوش‌آمدگویی (انگلیسی)' : 'Welcome Message (EN)'}
              </label>
              <textarea
                id="admin-ai-aiWelcomeMessageEn"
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
                <label
                  htmlFor="admin-ai-aiSystemInstructionsFa"
                  className="text-xs font-medium text-slate-300"
                >
                  {isFa ? 'اینستراکشن اصلی ادمین (فارسی)' : 'Admin Instructions (FA)'}
                </label>
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  {draft.aiSystemInstructionsFa.length}/
                  {SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max}
                </span>
              </div>
              <textarea
                id="admin-ai-aiSystemInstructionsFa"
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
                <label
                  htmlFor="admin-ai-aiSystemInstructionsEn"
                  className="text-xs font-medium text-slate-300"
                >
                  {isFa ? 'اینستراکشن اصلی ادمین (انگلیسی)' : 'Admin Instructions (EN)'}
                </label>
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  {draft.aiSystemInstructionsEn.length}/
                  {SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max}
                </span>
              </div>
              <textarea
                id="admin-ai-aiSystemInstructionsEn"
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
              <label
                htmlFor="admin-ai-aiScientificScopeFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa ? 'قواعد پاسخ به سوالات علمی (فارسی)' : 'Scientific Q&A Rules (FA)'}
              </label>
              <textarea
                id="admin-ai-aiScientificScopeFa"
                rows={3}
                dir="rtl"
                maxLength={SITE_SETTINGS_LIMITS.aiScientificScopeFa.max}
                value={draft.aiScientificScopeFa}
                onChange={(e) => updateField('aiScientificScopeFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="admin-ai-aiScientificScopeEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'قواعد پاسخ به سوالات علمی (انگلیسی)'
                  : 'Scientific Q&A Rules (EN)'}
              </label>
              <textarea
                id="admin-ai-aiScientificScopeEn"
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
              <label
                htmlFor="admin-ai-aiSiteOwnerContextFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'اطلاعات پایه درباره شما و سایت (فارسی)'
                  : 'Owner & Site Context (FA)'}
              </label>
              <textarea
                id="admin-ai-aiSiteOwnerContextFa"
                rows={3}
                dir="rtl"
                maxLength={SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.max}
                value={draft.aiSiteOwnerContextFa}
                onChange={(e) => updateField('aiSiteOwnerContextFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="admin-ai-aiSiteOwnerContextEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'اطلاعات پایه درباره شما و سایت (انگلیسی)'
                  : 'Owner & Site Context (EN)'}
              </label>
              <textarea
                id="admin-ai-aiSiteOwnerContextEn"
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
              <label
                htmlFor="admin-ai-aiBlockedTopics"
                className="text-xs font-medium text-rose-200"
              >
                {isFa
                  ? 'کلمات و موضوعات ممنوعه / خط قرمز ادمین (جدا شده با کاما یا خط جدید)'
                  : 'Restricted / Blocked Topics Guardrail (comma or newline separated)'}
              </label>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {draft.aiBlockedTopics.length}/{SITE_SETTINGS_LIMITS.aiBlockedTopics.max}
              </span>
            </div>
            <textarea
              id="admin-ai-aiBlockedTopics"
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
              <label
                htmlFor="admin-ai-aiKnowledgeBase"
                className="text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'پایگاه دانش اختصاصی و نکات دلخواه ادمین (FAQ / یادداشت‌های ویژه)'
                  : 'Custom Knowledge Base & Extra Notes (FAQ / Custom Context)'}
              </label>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {draft.aiKnowledgeBase.length}/{SITE_SETTINGS_LIMITS.aiKnowledgeBase.max}
              </span>
            </div>
            <textarea
              id="admin-ai-aiKnowledgeBase"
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
              <label
                htmlFor="admin-ai-aiQuickPromptsFa"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'سوالات پیشنهادی شروع گفتگو (فارسی - هر خط یک سوال)'
                  : 'Quick Starter Prompts (FA, one per line)'}
              </label>
              <textarea
                id="admin-ai-aiQuickPromptsFa"
                rows={4}
                dir="rtl"
                maxLength={SITE_SETTINGS_LIMITS.aiQuickPromptsFa.max}
                value={draft.aiQuickPromptsFa}
                onChange={(e) => updateField('aiQuickPromptsFa', e.target.value)}
                className={ADMIN_INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="admin-ai-aiQuickPromptsEn"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'سوالات پیشنهادی شروع گفتگو (انگلیسی - هر خط یک سوال)'
                  : 'Quick Starter Prompts (EN, one per line)'}
              </label>
              <textarea
                id="admin-ai-aiQuickPromptsEn"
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
  );
};
