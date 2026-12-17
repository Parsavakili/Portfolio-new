import React from 'react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
} from '../../../store/useSiteSettingsStore';
import {
  AdminCard,
  AdminSegmentedChoice,
  AdminSliderRow,
} from '../AdminControlPrimitives';
import type {
  AdminAiAssistantControlsProps,
  StepNumericSettingFn,
} from './types';
import { resolveAiBackendTarget } from '../../../utils/aiBackendRouting';

interface ModelAndLimitsTabProps extends AdminAiAssistantControlsProps {
  stepNumericSetting: StepNumericSettingFn;
}

export const ModelAndLimitsTab: React.FC<ModelAndLimitsTabProps> = ({
  draft,
  updateField,
  persistSingleSetting,
  stepNumericSetting,
  isFa,
}) => {
  return (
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
                label: isFa
                  ? 'هوشمند چندمدله (Smart Orchestrator)'
                  : 'Smart Multi-Model Orchestrator',
                sublabel: isFa
                  ? 'مهندسی پرامپت + مشورت چند API متخصص + جمع‌بندی نهایی'
                  : 'Multi-stage prompt planner + specialist fan-out + synthesis',
              },
              {
                value: 'symphony-orchestrator',
                label: isFa
                  ? 'سمفونی دانشمندان (Symphony Mode)'
                  : 'Symphony Mode (Council of Scientists)',
                sublabel: isFa
                  ? 'رهبر ارکستر، تحلیل موازی متخصصان، داور علمی و جمع‌بندی'
                  : '4-stage Conductor + Parallel Panel + Peer-Review Critic + Chief',
              },
              {
                value: 'autonomous-agent',
                label: isFa
                  ? 'ایجنت خودکار (Autonomous Agent)'
                  : 'Autonomous Agent Mode (ReAct Loop)',
                sublabel: isFa
                  ? 'برنامه‌ریزی تا ۵ گام خودکار با ابزارهای وب، cuOpt و آرتیفکت'
                  : 'Autonomous <=5-step ReAct loop with Web, cuOpt, Artifacts & verification',
              },
              {
                value: 'academic-writer',
                label: isFa
                  ? 'مقاله‌نویس آکادمیک (IEEE/ACM/Nature)'
                  : 'Academic Paper Writer (IEEE/ACM/Nature)',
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
                sublabel: isFa
                  ? 'استدلال فوق‌عمیق 550B (NIM)'
                  : 'Flagship 550B Thinking (NIM)',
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
                sublabel: isFa
                  ? 'Vision سریع چندوجهی (NIM)'
                  : 'Fast Multimodal Vision (NIM)',
              },
              {
                value: 'z-ai/glm-5.3-flash',
                label: 'Z.AI GLM 5.3 Flash',
                sublabel: isFa
                  ? 'تحلیل متنی دقیق و سریع (NIM)'
                  : 'Crisp Analytical Text (NIM)',
              },
              {
                value: 'perplexity-ai/pplx-decider-v1.3',
                label: 'Perplexity Decider v1.3',
                sublabel: isFa
                  ? 'سرویس تصمیم‌گیری (/v1/decisions)'
                  : 'Decisions API (/v1/decisions)',
              },
              {
                value: 'nvidia/nemotron-3.5-decision-8b',
                label: 'NVIDIA Nemotron 3.5 Decision 8B',
                sublabel: isFa
                  ? 'سرویس SystemOne (/v1/systemone)'
                  : 'SystemOne API (/v1/systemone)',
              },
              {
                value: 'kumo-tabular',
                label: 'NVIDIA Kumo Tabular',
                sublabel: isFa
                  ? 'پیش‌بینی داده‌های جدولی (Tabular ML)'
                  : 'Structured Tabular Predictions',
              },
              {
                value: 'kumo-relational',
                label: 'NVIDIA Kumo Relational',
                sublabel: isFa
                  ? 'پیش‌بینی جداول رابطه‌ای (Relational ML)'
                  : 'Multi-Table Relational Predictions',
              },
            ]}
          />

          <AdminSegmentedChoice
            label={
              isFa ? 'سطح تفکر و استدلال (Thinking Level)' : 'Reasoning / Thinking Depth'
            }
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

          <AdminSegmentedChoice
            label={
              isFa
                ? 'مسیریابی هوشمند بک‌اند هوش مصنوعی (Vercel / Render)'
                : 'AI Backend Routing Mode (Vercel / Render)'
            }
            hint={
              isFa
                ? 'حالت Smart Split مدل‌های سریع مستقیم (Bolt، Flash، OrcaRouter Free، GLM 5.3، MiniMax، Kumo) را مستقیم روی Vercel اجرا می‌کند و در صورت عمق استدلال بالا، خروجی طولانی، ابزارهای سنگین یا پیوست حجیم به Render ارتقا می‌دهد؛ مدل‌های سنگین، ارکسترها و خزنده مستقیماً روی Render می‌روند.'
                : 'Smart Split runs fast direct models (Nemotron Bolt, Flash, OrcaRouter Free, GLM 5.3, MiniMax, Kumo) on Vercel and auto-escalates to Render on high thinking, long output, heavy tools, or >2.5 MB payloads; heavy models, orchestrations & Spider route to Render.'
            }
            columns={3}
            value={draft.aiRoutingMode}
            onChange={(next) =>
              persistSingleSetting(
                'aiRoutingMode',
                next,
                isFa ? 'حالت مسیریابی هوش مصنوعی ذخیره شد.' : 'AI routing mode saved.'
              )
            }
            testIdPrefix="ai-routing-mode"
            options={[
              {
                value: 'smart-split',
                label: isFa ? 'تقسیم هوشمند (پیشنهادی)' : 'Smart Split (Recommended)',
                sublabel: isFa
                  ? 'سریع مستقیم → Vercel (ارتقای خودکار) | سنگین/ارکستر/اسپایدر → Render'
                  : 'Fast Direct → Vercel (Auto-Escalates) | Heavy/Orch/Spider → Render',
              },
              {
                value: 'vercel-only',
                label: isFa ? 'فقط مستقیم Vercel' : 'Vercel Direct Only',
                sublabel: isFa
                  ? 'همه درخواست‌ها روی دامنه اصلی Vercel'
                  : 'All requests strictly on same-origin Vercel',
              },
              {
                value: 'render-first',
                label: isFa ? 'اولویت سرور Render' : 'Render First',
                sublabel: isFa
                  ? 'ارسال اولیه به Render با بازگشت خودکار به Vercel'
                  : 'Route to Render first with Vercel fallback',
              },
            ]}
          />
          {(() => {
            const previewDecision = resolveAiBackendTarget({
              modelId: draft.aiModel,
              routingMode: draft.aiRoutingMode,
              thinkingLevel: draft.aiThinkingLevel,
            });
            return (
              <div
                data-testid="ai-routing-live-preview"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-[11px]"
              >
                <span className="text-slate-300">
                  {isFa ? previewDecision.labelFa : previewDecision.labelEn}
                </span>
                <span
                  dir="ltr"
                  className="font-mono text-[10px] font-semibold text-cyan-300"
                >
                  {previewDecision.primary.toUpperCase()} · {previewDecision.reasonCode}
                </span>
              </div>
            );
          })()}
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
  );
};
