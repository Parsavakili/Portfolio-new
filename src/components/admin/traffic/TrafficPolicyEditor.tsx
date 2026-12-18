import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Save,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  MODE_PRESET_PATCHES,
  POLICY_NUMERIC_BOUNDS,
  type PolicyNumericField,
  type PolicySyncFeedback,
  type TrafficMode,
  type TrafficPolicy,
} from './types';

interface TrafficPolicyEditorProps {
  isFa: boolean;
  draft: TrafficPolicy;
  dirty: boolean;
  saving: boolean;
  syncFeedback: PolicySyncFeedback | null;
  saveError: string | null;
  onChangeDraft: (patch: Partial<TrafficPolicy>) => void;
  onSave: () => Promise<void>;
  onResetDraft: () => void;
}

interface FieldDescriptor {
  key: PolicyNumericField;
  labelFa: string;
  labelEn: string;
  unitFa?: string;
  unitEn?: string;
}

const CONCURRENCY_FIELDS: FieldDescriptor[] = [
  { key: 'maxAiStreams', labelFa: 'حداکثر استریم همزمان AI', labelEn: 'Max AI Streams' },
  { key: 'maxAiQueue', labelFa: 'ظرفیت صف AI', labelEn: 'Max AI Queue' },
  { key: 'aiQueueTimeoutSec', labelFa: 'مهلت انتظار صف AI', labelEn: 'AI Queue Timeout', unitFa: 'ثانیه', unitEn: 's' },
  { key: 'maxCrawls', labelFa: 'حداکثر خزنده همزمان', labelEn: 'Max Spider Crawls' },
  { key: 'maxCrawlQueue', labelFa: 'ظرفیت صف خزنده', labelEn: 'Max Crawl Queue' },
  { key: 'crawlQueueTimeoutSec', labelFa: 'مهلت صف خزنده', labelEn: 'Crawl Queue Timeout', unitFa: 'ثانیه', unitEn: 's' },
];

const GUEST_FIELDS: FieldDescriptor[] = [
  { key: 'guestMaxConcurrentStreams', labelFa: 'مهمان (P2) همزمان', labelEn: 'Guest Concurrent' },
  { key: 'guestLightRpm', labelFa: 'مهمان RPM سبک', labelEn: 'Guest Light / min' },
  { key: 'guestHeavyRpm', labelFa: 'مهمان RPM سنگین', labelEn: 'Guest Heavy / min' },
  { key: 'guestCrawlRpm', labelFa: 'مهمان خزنده / دقیقه', labelEn: 'Guest Crawl / min' },
  { key: 'guestDailyHeavyLimit', labelFa: 'مهمان سنگین روزانه', labelEn: 'Guest Daily Heavy' },
];

const CUSTOMER_FIELDS: FieldDescriptor[] = [
  { key: 'userMaxConcurrentStreams', labelFa: 'عضو/VIP (P1) همزمان', labelEn: 'User/VIP Concurrent' },
  { key: 'userLightRpm', labelFa: 'عضو/VIP RPM سبک', labelEn: 'User/VIP Light / min' },
  { key: 'userHeavyRpm', labelFa: 'عضو/VIP RPM سنگین', labelEn: 'User/VIP Heavy / min' },
  { key: 'userCrawlRpm', labelFa: 'عضو/VIP خزنده / دقیقه', labelEn: 'User/VIP Crawl / min' },
  { key: 'userDailyHeavyLimit', labelFa: 'عضو/VIP سنگین روزانه', labelEn: 'User/VIP Daily Heavy' },
];

const GUARD_FIELDS: FieldDescriptor[] = [
  { key: 'ramShedPercent', labelFa: 'آستانه دفع بار RAM', labelEn: 'RAM Shed Threshold', unitFa: '%', unitEn: '%' },
  { key: 'eventLoopLagShedMs', labelFa: 'آستانه تأخیر Event-Loop', labelEn: 'Event-Loop Lag Shed', unitFa: 'ms', unitEn: 'ms' },
  { key: 'publicCacheTtlSec', labelFa: 'اعتبار کش عمومی (SWR)', labelEn: 'Public Cache TTL', unitFa: 'ثانیه', unitEn: 's' },
];

export const TrafficPolicyEditor: React.FC<TrafficPolicyEditorProps> = ({
  isFa,
  draft,
  dirty,
  saving,
  syncFeedback,
  saveError,
  onChangeDraft,
  onSave,
  onResetDraft,
}) => {
  const validationErrors = useMemo(() => {
    const errs: Partial<Record<PolicyNumericField, string>> = {};
    (Object.keys(POLICY_NUMERIC_BOUNDS) as PolicyNumericField[]).forEach((key) => {
      const { min, max } = POLICY_NUMERIC_BOUNDS[key];
      const val = Number(draft[key]);
      if (!Number.isFinite(val) || val < min || val > max) {
        errs[key] = isFa ? `بازه مجاز: ${min} تا ${max}` : `Allowed: ${min}–${max}`;
      }
    });
    return errs;
  }, [draft, isFa]);

  const hasValidationError = Object.keys(validationErrors).length > 0;

  const modes: Array<{
    id: TrafficMode;
    titleFa: string;
    titleEn: string;
    descFa: string;
    descEn: string;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      id: 'normal',
      titleFa: 'عادی (Normal)',
      titleEn: 'Normal',
      descFa: 'ظرفیت متعادل برای استفاده روزمره (۴ استریم AI، ۲ خزنده، کش ۳۰ ثانیه).',
      descEn: 'Balanced defaults (4 AI streams, 2 crawls, 30s SWR cache).',
      icon: <ShieldCheck className="h-4 w-4 text-emerald-400" />,
      activeClass: 'border-emerald-500/80 bg-emerald-500/10',
    },
    {
      id: 'high-traffic',
      titleFa: 'صرفه‌جویی پرترافیک (High-Traffic Saver)',
      titleEn: 'High-Traffic Saver',
      descFa: 'محدودیت سخت‌تر برای مهمان‌ها، کش ۶۰ ثانیه و هدایت مدل auto به مسیر سریع.',
      descEn: 'Tighter guest quotas, 60s public cache, fast-model auto preference for guests.',
      icon: <Flame className="h-4 w-4 text-amber-400" />,
      activeClass: 'border-amber-500/80 bg-amber-500/10',
    },
    {
      id: 'ai-maintenance',
      titleFa: 'نگهداری موقت AI (Maintenance)',
      titleEn: 'AI Maintenance',
      descFa: 'توقف محترمانه AI و خزنده برای کاربران با پیام دو‌زبانه؛ ادمین (P0) معاف است.',
      descEn: 'Gracefully pauses AI & Spider for visitors with bilingual notice; Admin (P0) exempt.',
      icon: <Wrench className="h-4 w-4 text-rose-400" />,
      activeClass: 'border-rose-500/80 bg-rose-500/10',
    },
  ];

  const renderFieldGroup = (title: string, fields: FieldDescriptor[]) => (
    <div className="border border-slate-800 bg-[#03070f] p-3">
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => {
          const bounds = POLICY_NUMERIC_BOUNDS[f.key];
          const err = validationErrors[f.key];
          const unit = isFa ? f.unitFa : f.unitEn;
          return (
            <div key={f.key}>
              <label
                htmlFor={`traffic-field-${f.key}`}
                className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-300"
              >
                <span className="truncate">{isFa ? f.labelFa : f.labelEn}</span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                  {bounds.min}–{bounds.max}
                  {unit ? ` ${unit}` : ''}
                </span>
              </label>
              <input
                id={`traffic-field-${f.key}`}
                type="number"
                dir="ltr"
                min={bounds.min}
                max={bounds.max}
                step={1}
                value={draft[f.key]}
                onChange={(e) => {
                  const nextVal = e.target.value === '' ? 0 : Number(e.target.value);
                  onChangeDraft({ [f.key]: nextVal } as Partial<TrafficPolicy>);
                }}
                className={`w-full border bg-[#050914] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-100 outline-none transition-colors ${
                  err
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-slate-700 focus:border-cyan-500'
                }`}
              />
              {err && <p className="mt-1 text-[10px] text-rose-400">{err}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      aria-label={isFa ? 'حالت ترافیک و ویرایشگر سیاست زنده' : 'Traffic Mode and Live Policy Editor'}
      className="border border-slate-800 bg-[#050914] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {isFa ? 'حالت ترافیک و سیاست ظرفیت زنده' : 'Traffic Mode & Live Policy Editor'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {isFa
              ? 'تغییرات بلافاصله در Firestore ذخیره و هم‌زمان به Vercel و Render همگام می‌شوند.'
              : 'Changes persist to Firestore and synchronize live across both Vercel and Render.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={onResetDraft}
              className="border border-slate-700 bg-[#03070f] px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-40"
            >
              {isFa ? 'لغو تغییرات' : 'Discard'}
            </button>
          )}
          <button
            type="button"
            data-testid="traffic-save-policy-btn"
            disabled={saving || hasValidationError}
            onClick={() => void onSave()}
            className="inline-flex items-center gap-1.5 border border-cyan-500 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {saving
                ? isFa
                  ? 'در حال همگام‌سازی...'
                  : 'Syncing...'
                : isFa
                  ? 'ذخیره و همگام‌سازی زنده'
                  : 'Save & Sync Live'}
            </span>
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mt-3 grid gap-2.5 md:grid-cols-3">
        {modes.map((m) => {
          const isActive = draft.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`traffic-mode-${m.id}`}
              onClick={() => onChangeDraft(MODE_PRESET_PATCHES[m.id])}
              className={`flex flex-col items-start gap-1.5 border p-3 text-start transition-colors ${
                isActive
                  ? m.activeClass
                  : 'border-slate-800 bg-[#03070f] hover:border-slate-600'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {m.icon}
                  <span className="text-xs font-semibold text-white">
                    {isFa ? m.titleFa : m.titleEn}
                  </span>
                </div>
                {isActive && (
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                    {isFa ? 'فعال' : 'ACTIVE'}
                  </span>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {isFa ? m.descFa : m.descEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* Maintenance Messages */}
      <div className="mt-3 grid gap-2.5 border border-slate-800 bg-[#03070f] p-3 md:grid-cols-2">
        <div>
          <label
            htmlFor="traffic-maintenance-fa"
            className="mb-1 block text-[11px] font-medium text-slate-300"
          >
            {isFa ? 'پیام نگهداری AI (فارسی)' : 'AI Maintenance Notice (Persian)'}
          </label>
          <input
            id="traffic-maintenance-fa"
            type="text"
            dir="rtl"
            maxLength={240}
            value={draft.maintenanceMessageFa}
            onChange={(e) => onChangeDraft({ maintenanceMessageFa: e.target.value })}
            className="w-full border border-slate-700 bg-[#050914] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
        </div>
        <div>
          <label
            htmlFor="traffic-maintenance-en"
            className="mb-1 block text-[11px] font-medium text-slate-300"
          >
            {isFa ? 'پیام نگهداری AI (انگلیسی)' : 'AI Maintenance Notice (English)'}
          </label>
          <input
            id="traffic-maintenance-en"
            type="text"
            dir="ltr"
            maxLength={240}
            value={draft.maintenanceMessageEn}
            onChange={(e) => onChangeDraft({ maintenanceMessageEn: e.target.value })}
            className="w-full border border-slate-700 bg-[#050914] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Numeric Policy Groups */}
      <div className="mt-3 space-y-2.5">
        {renderFieldGroup(
          isFa ? 'همزمانی و صف پردازش (AI و Spider)' : 'Concurrency & Priority Queues',
          CONCURRENCY_FIELDS
        )}
        {renderFieldGroup(
          isFa ? 'سهمیه کاربران مهمان (P2)' : 'Guest Rate Limits (P2)',
          GUEST_FIELDS
        )}
        {renderFieldGroup(
          isFa ? 'سهمیه کاربران عضو و VIP (P1)' : 'Authenticated Customer & VIP Limits (P1)',
          CUSTOMER_FIELDS
        )}
        {renderFieldGroup(
          isFa ? 'محافظت تطبیقی حافظه، Event-Loop و کش عمومی' : 'Adaptive Load Shedding & Public Cache',
          GUARD_FIELDS
        )}
      </div>

      {/* Save / Sync Feedback */}
      {saveError && (
        <div className="mt-3 flex items-center gap-2 border border-rose-500/50 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{saveError}</span>
        </div>
      )}

      {syncFeedback && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              {isFa
                ? `سیاست با موفقیت ذخیره شد (${syncFeedback.vercelStorage === 'firestore' ? 'Firestore' : 'حافظه'}).`
                : `Policy saved (${syncFeedback.vercelStorage}).`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className="text-emerald-300">
              Vercel: {syncFeedback.vercelPersisted ? 'OK' : 'MEM'}
            </span>
            <span
              className={
                !syncFeedback.renderConfigured
                  ? 'text-slate-400'
                  : syncFeedback.renderSynced
                    ? 'text-emerald-300'
                    : 'text-amber-300'
              }
            >
              Render:{' '}
              {!syncFeedback.renderConfigured
                ? isFa
                  ? 'محلی / مستقیم'
                  : 'Local / Direct'
                : syncFeedback.renderSynced
                  ? `Synced (${syncFeedback.renderLatencyMs ?? 0}ms)`
                  : `Error (${syncFeedback.renderError || 'unreachable'})`}
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
