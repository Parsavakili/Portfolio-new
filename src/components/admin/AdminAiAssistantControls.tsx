import React, { useState } from 'react';
import {
  Activity,
  Cpu,
  Palette,
  Play,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { useSpaceStore } from '../../store/useSpaceStore';
import { AdminCard, AdminToggleRow } from './AdminControlPrimitives';
import { Appearance3dTab } from './ai/Appearance3dTab';
import { InstructionsKnowledgeTab } from './ai/InstructionsKnowledgeTab';
import { ModelAndLimitsTab } from './ai/ModelAndLimitsTab';
import { StatusAndDiagnosticsTab } from './ai/StatusAndDiagnosticsTab';
import type {
  AdminAiAssistantControlsProps,
  AiAdminSubtab,
  StepNumericSettingFn,
} from './ai/types';
import { useAdminAiDiagnostics } from './ai/useAdminAiDiagnostics';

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

  const diagnostics = useAdminAiDiagnostics({
    draft,
    isFa,
    sessionToken,
  });

  const stepNumericSetting: StepNumericSettingFn = (
    key,
    delta,
    min,
    max,
    decimals,
    noticeFa,
    noticeEn
  ) => {
    const rawNext = Number(draft[key]) + delta;
    const clamped =
      decimals === 0
        ? Math.round(Math.min(max, Math.max(min, rawNext)))
        : Math.round(Math.min(max, Math.max(min, rawNext)) * 100) / 100;
    persistSingleSetting(key, clamped, isFa ? noticeFa : noticeEn);
  };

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

        {/* Subtab Navigation */}
        <div
          role="group"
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
                aria-pressed={active}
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

      {subtab === 'status_test' && (
        <StatusAndDiagnosticsTab draft={draft} isFa={isFa} diagnostics={diagnostics} />
      )}

      {subtab === 'appearance_3d' && (
        <Appearance3dTab
          draft={draft}
          updateField={updateField}
          toggleImmediate={toggleImmediate}
          persistSingleSetting={persistSingleSetting}
          stepNumericSetting={stepNumericSetting}
          isFa={isFa}
        />
      )}

      {subtab === 'model_limits' && (
        <ModelAndLimitsTab
          draft={draft}
          updateField={updateField}
          toggleImmediate={toggleImmediate}
          persistSingleSetting={persistSingleSetting}
          stepNumericSetting={stepNumericSetting}
          isFa={isFa}
        />
      )}

      {subtab === 'instructions_knowledge' && (
        <InstructionsKnowledgeTab
          draft={draft}
          updateField={updateField}
          toggleImmediate={toggleImmediate}
          persistSingleSetting={persistSingleSetting}
          isFa={isFa}
        />
      )}

      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        <Sliders className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <span>
          {isFa
            ? 'سوئیچ‌ها، انتخاب‌گرها و اسلایدرها بلافاصله ذخیره می‌شوند؛ برای تغییرات متنی دکمه «ذخیره تغییرات» پایین پنل را بزنید.'
            : 'Switches, selectors, and sliders save live; click Save Changes below to persist text edits.'}
        </span>
      </div>
    </div>
  );
};
