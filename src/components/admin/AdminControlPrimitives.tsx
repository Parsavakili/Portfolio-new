import React, { useRef } from 'react';
import { LiquidSliderIndicator } from '../LiquidSliderIndicator';
import { Minus, Plus, RotateCcw } from 'lucide-react';

export const ADMIN_INPUT_CLASS =
  'lg-input w-full px-3 py-2 text-base text-slate-100 placeholder:text-slate-400/75 sm:text-xs';

interface AdminCardProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  tone?: 'default' | 'amber' | 'cyan';
}

export const AdminCard: React.FC<AdminCardProps> = ({
  title,
  description,
  action,
  children,
  tone = 'default',
}) => {
  const borderClass =
    tone === 'amber'
      ? 'border-amber-500/40 bg-amber-500/[0.04]'
      : tone === 'cyan'
        ? 'border-cyan-500/35 bg-cyan-500/[0.03]'
        : 'border-slate-800 bg-[#050914]';

  return (
    <div className={`rounded-xl border p-4 ${borderClass}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">{title}</p>
          {description && (
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </div>
  );
};

interface AdminToggleRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  isFa: boolean;
  danger?: boolean;
  testId?: string;
}

export const AdminToggleRow: React.FC<AdminToggleRowProps> = ({
  label,
  hint,
  checked,
  onChange,
  isFa,
  danger = false,
  testId,
}) => (
  <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
    <div className="min-w-0">
      <p className="font-medium text-slate-200">{label}</p>
      {hint && (
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
          {hint}
        </p>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-[40px] shrink-0 items-center gap-2 sm:min-h-[32px]"
    >
      <span
        className={`text-[11px] font-medium ${
          checked
            ? danger
              ? 'text-amber-300'
              : 'text-cyan-400'
            : 'text-slate-500'
        }`}
      >
        {checked ? (isFa ? 'فعال' : 'On') : isFa ? 'خاموش' : 'Off'}
      </span>
      <span
        dir="ltr"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? danger
              ? 'border-amber-400/60 bg-amber-500/25'
              : 'border-cyan-400/60 bg-cyan-500/25'
            : 'border-slate-700 bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
            checked
              ? danger
                ? 'translate-x-4 bg-amber-400'
                : 'translate-x-4 bg-cyan-400'
              : 'translate-x-0.5 bg-slate-400'
          }`}
        />
      </span>
    </button>
  </div>
);

interface AdminSliderRowProps {
  label: string;
  hint?: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  onLiveChange: (v: number) => void;
  onCommit: (v: number) => void;
  onStep: (delta: number) => void;
  onReset: () => void;
  isFa: boolean;
  testId?: string;
}

export const AdminSliderRow: React.FC<AdminSliderRowProps> = ({
  label,
  hint,
  value,
  defaultValue,
  min,
  max,
  step,
  formatValue,
  onLiveChange,
  onCommit,
  onStep,
  onReset,
  isFa,
  testId,
}) => {
  const isDefault = Math.abs(value - defaultValue) < 0.005;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#050914] p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-200">{label}</span>
        <div className="flex items-center gap-2">
          <span
            dir="ltr"
            className="font-mono text-xs font-semibold tabular-nums text-cyan-300"
          >
            {formatValue(value)}
          </span>
          {!isDefault && (
            <button
              type="button"
              onClick={onReset}
              title={isFa ? 'بازگشت به پیش‌فرض' : 'Reset to default'}
              aria-label={isFa ? `بازگشت ${label} به پیش‌فرض` : `Reset ${label} to default`}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>

      <div dir="ltr" className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onStep(-step)}
          aria-label={isFa ? `کاهش ${label}` : `Decrease ${label}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-500/60 hover:text-white sm:h-7 sm:w-7"
        >
          <Minus className="h-3 w-3" />
        </button>

        <input
          type="range"
          aria-label={label}
          data-testid={testId}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onLiveChange(Number(e.target.value))}
          onPointerUp={(e) => onCommit(Number(e.currentTarget.value))}
          onKeyUp={(e) => onCommit(Number(e.currentTarget.value))}
          className="h-1.5 w-full cursor-pointer accent-cyan-400"
        />

        <button
          type="button"
          onClick={() => onStep(step)}
          aria-label={isFa ? `افزایش ${label}` : `Increase ${label}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-500/60 hover:text-white sm:h-7 sm:w-7"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      {hint && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
};

interface ChoiceOption<T extends string | number> {
  value: T;
  label: string;
  sublabel?: string;
}

interface AdminSegmentedChoiceProps<T extends string | number> {
  label: string;
  hint?: string;
  value: T;
  options: Array<ChoiceOption<T>>;
  onChange: (next: T) => void;
  columns?: 2 | 3 | 4;
  testIdPrefix?: string;
}

export function AdminSegmentedChoice<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
  columns = 3,
  testIdPrefix,
}: AdminSegmentedChoiceProps<T>) {
  const groupRef = useRef<HTMLDivElement | null>(null);
  const gridClass =
    columns === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : columns === 2
        ? 'grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-3';

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-300">{label}</p>
      <div
        ref={groupRef}
        role="group"
        aria-label={label}
        className={`lg-has-slider grid gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-1 ${gridClass}`}
      >
        <LiquidSliderIndicator
          containerRef={groupRef}
          activeKey={String(value)}
          axis="both"
          rounded="xl"
          variant="dark"
        />
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              data-liquid-active={active ? 'true' : undefined}
              data-testid={
                testIdPrefix ? `${testIdPrefix}-${String(opt.value)}` : undefined
              }
              onClick={() => onChange(opt.value)}
              aria-pressed={active}
              className={`rounded-xl px-3 py-2 text-start text-xs transition-colors ${
                active
                  ? 'lg-item--slid-active font-semibold text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span className="block truncate">{opt.label}</span>
              {opt.sublabel && (
                <span className="mt-0.5 block truncate text-[10px] font-normal text-slate-400">
                  {opt.sublabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {hint && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
}

interface AdminColorPickerRowProps {
  label: string;
  value: string;
  swatches: ReadonlyArray<{ hex: string; nameEn: string; nameFa: string }>;
  onSelectSwatch: (hex: string) => void;
  onChangeCustom: (hex: string) => void;
  isFa: boolean;
}

export const AdminColorPickerRow: React.FC<AdminColorPickerRowProps> = ({
  label,
  value,
  swatches,
  onSelectSwatch,
  onChangeCustom,
  isFa,
}) => (
  <div>
    <p className="mb-2 text-xs font-medium text-slate-300">{label}</p>
    <div className="flex flex-wrap items-center gap-2">
      {swatches.map((swatch) => {
        const active = value.toUpperCase() === swatch.hex.toUpperCase();
        return (
          <button
            key={swatch.hex}
            type="button"
            onClick={() => onSelectSwatch(swatch.hex)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
              active
                ? 'border-white/75 bg-white/15 font-semibold text-white'
                : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500'
            }`}
          >
            <span
              className="h-3 w-3 rounded-full border border-white/25"
              style={{ backgroundColor: swatch.hex }}
            />
            <span>{isFa ? swatch.nameFa : swatch.nameEn}</span>
          </button>
        );
      })}
      <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/70 px-2 py-0.5">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#00E5FF'}
          onChange={(e) => onChangeCustom(e.target.value.toUpperCase())}
          aria-label={label}
          className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
        />
        <input
          type="text"
          dir="ltr"
          maxLength={7}
          aria-label={isFa ? `کد رنگ ${label}` : `${label} hex color`}
          value={value}
          onChange={(e) => onChangeCustom(e.target.value)}
          className="w-18 bg-transparent font-mono text-[11px] uppercase text-slate-200 focus:outline-none"
        />
      </div>
    </div>
  </div>
);
