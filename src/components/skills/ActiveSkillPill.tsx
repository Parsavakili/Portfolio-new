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
            className="magma-surface-raised inline-flex items-center gap-1.5 rounded-xl border-[#FF5A36]/45 px-2.5 py-1.5 text-[#F4F4F7]"
          >
            <Sparkles className="h-3 w-3 text-[#FF5A36]" />
            <span className="font-semibold text-[#F4F4F7]">
              {getSkillLabel(activeSkill)}
            </span>
            {'command' in activeSkill && activeSkill.command && (
              <span className="magma-mono text-[9px] text-[#A6A6B4]">
                {activeSkill.command}
              </span>
            )}
            <button
              type="button"
              data-testid="exit-skill-btn"
              onClick={onExitSkill}
              aria-label={isRtl ? 'خروج از مهارت' : 'Exit Skill'}
              className="ms-1 rounded-md p-0.5 text-[#9C9CAA] hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : showSkillHint && !activeSkill ? (
          <div className="hidden items-center gap-1 text-[10px] text-[#8E8E9E] sm:inline-flex">
            <Compass className="h-3 w-3 text-[#8E8E9E]" />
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
          <button
            type="button"
            data-testid="open-project-context-btn"
            onClick={onOpenProjectContext}
            title={isRtl ? 'مشاهده و مدیریت مستندات پروژه (واژه‌نامه و ADR)' : 'Project Living Context (Glossary & ADRs)'}
            className={`inline-flex items-center gap-1.5 font-semibold ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl px-2.5 py-2 text-[11px]' : 'rounded-lg px-2 py-0.5 text-[10px]'} ${
              projectContextEnabled && totalContextItems > 0
                ? 'magma-pill-3d border-[#FF5A36]/50 text-[#F4F4F7]'
                : 'magma-surface-raised text-[#B8B8C6]'
            }`}
          >
            <BookMarked className={`h-3.5 w-3.5 ${projectContextEnabled && totalContextItems > 0 ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'}`} />
            <span>{isRtl ? 'مستندات پروژه' : 'Context'}</span>
            {totalContextItems > 0 && (
              <span className="magma-mono rounded-md bg-white/10 px-1.5 py-0.5 text-[9px] text-[#EAEAEE]">
                {totalContextItems}
              </span>
            )}
          </button>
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
            className={`inline-flex items-center gap-1.5 font-semibold ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl px-2.5 py-2 text-[11px]' : 'rounded-lg px-2 py-0.5 text-[10px]'} ${
              autoDisciplinesEnabled
                ? 'magma-pill-3d border-[#FF5A36]/50 text-[#F4F4F7]'
                : 'magma-surface-raised text-[#B8B8C6]'
            }`}
          >
            <Cpu className={`h-3.5 w-3.5 ${autoDisciplinesEnabled ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'}`} />
            <span>{isRtl ? 'انضباط کدنویسی' : 'Auto-Disciplines'}</span>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoDisciplinesEnabled ? 'bg-[#22C55E]' : 'bg-[#5A5A68]'
              }`}
            />
          </button>
        )}
        {showSkillStore && (
          <button
            type="button"
            data-testid="open-skill-store-btn"
            onClick={onOpenSkillStore}
            title={isRtl ? 'فروشگاه مهارت‌های خارجی' : 'External Skill Store'}
            className="magma-pill-3d inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-semibold text-[#F4F4F7]"
          >
            <Store className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>{isRtl ? 'استور مهارت' : 'Skills'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
