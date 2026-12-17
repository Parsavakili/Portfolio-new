import React from 'react';
import {
  BookMarked,
  Compass,
  Cpu,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import type { SkillDefinition } from '../../skills/registry';
import type { ExternalSkillManifest } from '../../skills/externalCatalog';

export interface ActiveSkillPillProps {
  activeSkill: SkillDefinition | ExternalSkillManifest | null;
  autoDisciplinesEnabled: boolean;
  projectContextCount: { glossary: number; adrs: number };
  projectContextEnabled: boolean;
  isRtl: boolean;
  onExitSkill: () => void;
  onToggleAutoDisciplines: () => void;
  onOpenProjectContext: () => void;
  onOpenSkillStore: () => void;
  showActiveSkill?: boolean;
  showContext?: boolean;
  showAutoDisciplines?: boolean;
  showSkillStore?: boolean;
  showSkillHint?: boolean;
  layout?: 'default' | 'quick-grid';
}

export const ActiveSkillPill: React.FC<ActiveSkillPillProps> = ({
  activeSkill,
  autoDisciplinesEnabled,
  projectContextCount,
  projectContextEnabled,
  isRtl,
  onExitSkill,
  onToggleAutoDisciplines,
  onOpenProjectContext,
  onOpenSkillStore,
  showActiveSkill = true,
  showContext = true,
  showAutoDisciplines = true,
  showSkillStore = true,
  showSkillHint = true,
  layout = 'default',
}) => {
  const totalContextItems =
    projectContextCount.glossary + projectContextCount.adrs;

  const getSkillLabel = (skill: SkillDefinition | ExternalSkillManifest) => {
    if ('nameFa' in skill && 'nameEn' in skill) {
      return isRtl ? skill.nameFa : skill.nameEn;
    }
    return (skill as ExternalSkillManifest).name;
  };

  return (
    <div
      data-testid="active-skill-pill-bar"
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`${layout === 'quick-grid' ? 'grid w-full grid-cols-2 gap-2' : 'flex w-full flex-wrap items-center justify-between gap-1.5'} text-[10.5px]`}
    >
      <div className={layout === 'quick-grid' && !showActiveSkill && !showSkillHint ? 'hidden' : 'flex flex-wrap items-center gap-1.5'}>
        {showActiveSkill && activeSkill ? (
          <div
            data-testid="active-skill-pill"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-gradient-to-r from-cyan-500/20 to-blue-500/15 px-2.5 py-1 text-cyan-100 shadow-[0_0_12px_rgba(6,182,212,0.18)]"
          >
            <Sparkles className="h-3 w-3 text-cyan-300 animate-pulse" />
            <span className="font-semibold text-white">
              {getSkillLabel(activeSkill)}
            </span>
            {'command' in activeSkill && activeSkill.command && (
              <span className="font-mono text-[9px] text-cyan-300/80">
                {activeSkill.command}
              </span>
            )}
            <button
              type="button"
              data-testid="exit-skill-btn"
              onClick={onExitSkill}
              aria-label={isRtl ? 'خروج از مهارت' : 'Exit Skill'}
              className="ms-1 rounded-md p-0.5 text-cyan-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : showSkillHint && !activeSkill ? (
          <div className="hidden items-center gap-1 text-[10px] text-slate-400 sm:inline-flex">
            <Compass className="h-3 w-3 text-slate-400" />
            <span>
              {isRtl
                ? 'برای فراخوانی مهارت‌ها، / تایپ کنید'
                : 'Type / for skills & workflows'}
            </span>
          </div>
        ) : null}
      </div>

      <div className={layout === 'quick-grid' ? 'contents' : 'flex items-center gap-1.5'}>
        {showContext && (
        <>
        {/* Project Context Drawer Button */}
        <button
          type="button"
          data-testid="open-project-context-btn"
          onClick={onOpenProjectContext}
          title={isRtl ? 'مشاهده و مدیریت مستندات پروژه (واژه‌نامه و ADR)' : 'Project Living Context (Glossary & ADRs)'}
          className={`inline-flex items-center gap-1 border font-semibold transition-all ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl px-2 py-2 text-[11px]' : 'rounded-lg px-2 py-0.5 text-[10px]'} ${
            projectContextEnabled && totalContextItems > 0
              ? 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
              : 'border-white/10 bg-black/25 text-slate-400 hover:border-white/20 hover:text-slate-200'
          }`}
        >
          <BookMarked className="h-3 w-3 text-cyan-300" />
          <span>{isRtl ? 'مستندات پروژه' : 'Context'}</span>
          {totalContextItems > 0 && (
            <span className="rounded-full bg-indigo-500/30 px-1 font-mono text-[9px] text-indigo-100">
              {totalContextItems}
            </span>
          )}
        </button>

        </>
        )}
        {showAutoDisciplines && (
        <button
          type="button"
          data-testid="toggle-auto-disciplines-btn"
          onClick={onToggleAutoDisciplines}
          title={
            isRtl
              ? 'انضباط خودکار مهندسی (TDD و ریشه‌یابی باگ هنگام کدنویسی)'
              : 'Auto Engineering Disciplines (TDD & Bug Diagnosis when coding)'
          }
          className={`inline-flex items-center gap-1 border font-semibold transition-all ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl px-2 py-2 text-[11px]' : 'rounded-lg px-2 py-0.5 text-[10px]'} ${
            autoDisciplinesEnabled
              ? 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
              : 'border-white/10 bg-black/25 text-slate-400 hover:border-white/20'
          }`}
        >
          <Cpu className="h-3 w-3 text-cyan-300" />
          <span>{isRtl ? 'انضباط کدنویسی' : 'Auto-Disciplines'}</span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              autoDisciplinesEnabled ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
        </button>

        )}
        {showSkillStore && (
        <>
        {/* Skill Store Modal Button */}
        <button
          type="button"
          data-testid="open-skill-store-btn"
          onClick={onOpenSkillStore}
          title={isRtl ? 'فروشگاه مهارت‌های خارجی' : 'External Skill Store'}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/20 transition-all"
        >
          <Store className="h-3 w-3 text-cyan-300" />
          <span>{isRtl ? 'استور مهارت' : 'Skills'}</span>
        </button>
        </>
        )}
      </div>
    </div>
  );
};
