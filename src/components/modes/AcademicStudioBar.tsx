import React from 'react';
import { GraduationCap } from 'lucide-react';
import { ACADEMIC_FORMAT_OPTIONS } from '../../services/orchestrationModes';
import type {
  AcademicOutputFormat,
  AcademicPaperConfig,
  AcademicPaperFormat,
} from '../../services/promptEngine';

const OUTPUT_OPTIONS: ReadonlyArray<{
  id: AcademicOutputFormat;
  labelEn: string;
  labelFa: string;
}> = [
  { id: 'markdown_latex', labelEn: 'MD + LaTeX', labelFa: 'MD + LaTeX' },
  { id: 'pdf', labelEn: 'PDF', labelFa: 'PDF' },
  { id: 'word', labelEn: 'Word', labelFa: 'Word' },
  { id: 'bibtex', labelEn: 'BibTeX', labelFa: 'BibTeX' },
];

export interface AcademicStudioBarProps {
  config: AcademicPaperConfig;
  isRtl: boolean;
  disabled?: boolean;
  onChange: (next: AcademicPaperConfig) => void;
}

export const AcademicStudioBar: React.FC<AcademicStudioBarProps> = ({
  config,
  isRtl,
  disabled,
  onChange,
}) => {
  const activeOutput: AcademicOutputFormat = config.output ?? 'markdown_latex';

  return (
    <div
      data-testid="academic-config-bar"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mx-3 mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/35 bg-[#0F1729]/95 px-2.5 py-1.5 text-[10.5px] text-sky-100"
    >
      {/* Format Selector */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="inline-flex items-center gap-1 pe-1 font-semibold text-sky-200">
          <GraduationCap className="h-3.5 w-3.5 text-sky-400" />
          <span>{isRtl ? 'قالب:' : 'Format:'}</span>
        </span>
        {ACADEMIC_FORMAT_OPTIONS.map((opt) => {
          const active = config.format === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              data-testid={`academic-format-${opt.id}`}
              onClick={() =>
                onChange({ ...config, format: opt.id as AcademicPaperFormat })
              }
              className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? 'border-sky-400 bg-sky-500/30 text-white'
                  : 'border-white/15 bg-black/25 text-slate-300 hover:border-sky-400/40'
              }`}
            >
              {isRtl ? opt.labelFa : opt.labelEn}
            </button>
          );
        })}
      </div>

      {/* Language + Output Selectors */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-slate-400">
            {isRtl ? 'زبان:' : 'Lang:'}
          </span>
          {(['en', 'fa'] as const).map((langOpt) => {
            const active = config.language === langOpt;
            return (
              <button
                key={langOpt}
                type="button"
                disabled={disabled}
                data-testid={`academic-lang-${langOpt}`}
                onClick={() => onChange({ ...config, language: langOpt })}
                className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-indigo-400 bg-indigo-500/30 text-white'
                    : 'border-white/15 bg-black/25 text-slate-300 hover:border-indigo-400/40'
                }`}
              >
                {langOpt === 'en' ? 'English' : 'فارسی'}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] text-slate-400">
            {isRtl ? 'خروجی:' : 'Output:'}
          </span>
          {OUTPUT_OPTIONS.map((outOpt) => {
            const active = activeOutput === outOpt.id;
            return (
              <button
                key={outOpt.id}
                type="button"
                disabled={disabled}
                data-testid={`academic-output-${outOpt.id}`}
                onClick={() => onChange({ ...config, output: outOpt.id })}
                className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/25 text-white'
                    : 'border-white/15 bg-black/25 text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                {isRtl ? outOpt.labelFa : outOpt.labelEn}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
