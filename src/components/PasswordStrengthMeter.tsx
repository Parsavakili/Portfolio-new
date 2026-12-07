import React from 'react';
import { Check, X } from 'lucide-react';
import {
  evaluatePasswordStrength,
  PASSWORD_MIN_LENGTH,
} from '../utils/passwordPolicy';

interface PasswordStrengthMeterProps {
  password: string;
  username?: string;
  isFa: boolean;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({
  password,
  username = '',
  isFa,
}) => {
  const result = evaluatePasswordStrength(password, username);

  const tierMeta: Record<
    typeof result.tier,
    { labelEn: string; labelFa: string; textClass: string; barClass: string }
  > = {
    empty: {
      labelEn: 'Not set',
      labelFa: 'وارد نشده',
      textClass: 'text-slate-500',
      barClass: 'bg-slate-800',
    },
    weak: {
      labelEn: 'Weak',
      labelFa: 'ضعیف',
      textClass: 'text-rose-400',
      barClass: 'bg-rose-500',
    },
    fair: {
      labelEn: 'Fair',
      labelFa: 'متوسط',
      textClass: 'text-amber-400',
      barClass: 'bg-amber-500',
    },
    good: {
      labelEn: 'Good',
      labelFa: 'خوب',
      textClass: 'text-cyan-300',
      barClass: 'bg-cyan-400',
    },
    strong: {
      labelEn: 'Strong',
      labelFa: 'قوی',
      textClass: 'text-emerald-400',
      barClass: 'bg-emerald-500',
    },
  };

  const activeTier = tierMeta[result.tier];

  const rules: Array<{ ok: boolean; en: string; fa: string }> = [
    {
      ok: result.checks.minLength,
      en: `At least ${PASSWORD_MIN_LENGTH} characters`,
      fa: `حداقل ${PASSWORD_MIN_LENGTH} کاراکتر`,
    },
    {
      ok: result.checks.hasUpper,
      en: 'Uppercase letter (A–Z)',
      fa: 'حرف بزرگ انگلیسی (A–Z)',
    },
    {
      ok: result.checks.hasLower,
      en: 'Lowercase letter (a–z)',
      fa: 'حرف کوچک انگلیسی (a–z)',
    },
    {
      ok: result.checks.hasNumber,
      en: 'Number (0–9)',
      fa: 'عدد (0–9)',
    },
    {
      ok: result.checks.hasSymbol,
      en: 'Special symbol (!@#$%...)',
      fa: 'نماد ویژه (!@#$%...)',
    },
    {
      ok: result.checks.notWeakPattern,
      en: 'No username or common weak patterns',
      fa: 'بدون نام کاربری یا الگوهای ساده',
    },
  ];

  return (
    <div className="space-y-2 border border-slate-800 bg-[#050914] p-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400">
          {isFa ? 'قدرت رمز عبور' : 'Password Strength'}
        </span>
        <div className="flex items-center gap-2">
          <span dir="ltr" className="font-mono tabular-nums text-slate-400">
            {password.length}/{PASSWORD_MIN_LENGTH}+
          </span>
          <span className={`font-semibold ${activeTier.textClass}`}>
            {isFa ? activeTier.labelFa : activeTier.labelEn}
          </span>
        </div>
      </div>

      {/* 4-segment meter bar */}
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 transition-colors duration-150 ${
              result.score >= segment ? activeTier.barClass : 'bg-slate-800'
            }`}
          />
        ))}
      </div>

      {/* Requirement checklist */}
      <ul className="grid gap-1 pt-1 text-[11px] sm:grid-cols-2">
        {rules.map((rule) => (
          <li
            key={rule.en}
            className={`flex items-center gap-1.5 ${
              rule.ok ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            {rule.ok ? (
              <Check className="h-3 w-3 shrink-0 text-emerald-400" />
            ) : (
              <X className="h-3 w-3 shrink-0 text-slate-600" />
            )}
            <span>{isFa ? rule.fa : rule.en}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
