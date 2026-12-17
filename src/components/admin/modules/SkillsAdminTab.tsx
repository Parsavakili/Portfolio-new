import React, { useState } from 'react';
import {
  Compass,
  FileCode,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { BUILT_IN_SKILLS, type SkillDefinition } from '../../../skills/registry';
import {
  externalSkillsStore,
  type ExternalSkillManifest,
} from '../../../skills/externalCatalog';

interface SkillsAdminTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const SkillsAdminTab: React.FC<SkillsAdminTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [builtInSkills] = useState<SkillDefinition[]>(BUILT_IN_SKILLS);
  const [externalSkills, setExternalSkills] = useState<readonly ExternalSkillManifest[]>(() =>
    externalSkillsStore.listCatalog()
  );
  const [selectedSkill, setSelectedSkill] = useState<
    SkillDefinition | ExternalSkillManifest | null
  >(builtInSkills[0]);

  const handleToggleExternal = (id: string) => {
    if (!canEdit) return;
    externalSkillsStore.toggleEnabled(id);
    setExternalSkills(externalSkillsStore.listCatalog());
  };

  return (
    <div className="space-y-6 text-slate-200">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            <span>{isRtl ? 'مدیریت مهارت‌ها، ابزارهای تخصصی و اکوسیستم اسکیل‌ها' : 'Skills & Extensions Governance'}</span>
          </h3>
          <p className="text-xs text-slate-400">
            {isRtl
              ? 'فعال‌سازی سراسری یا به تفکیک سطح دسترسی برای مهارت‌های توکار و بسته‌های افزونه خارجی.'
              : 'Configure built-in slash skills, external manifests, and per-tier permission mappings.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Built-In & External Skills List */}
        <div className="lg:col-span-5 space-y-4">
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1 mb-2">
              {isRtl ? 'مهارت‌های توکار (Built-in Skills)' : 'Built-in Universal & Engineering Skills'}
            </h4>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {builtInSkills.map((sk) => {
                const isSelected = selectedSkill?.id === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSkill(sk)}
                    className={`w-full p-2.5 rounded-xl border text-start transition-all flex items-center justify-between ${
                      isSelected
                        ? 'border-cyan-400/70 bg-cyan-950/40'
                        : 'border-white/10 bg-slate-900/40 hover:border-white/20'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Terminal className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                      <span className="truncate">
                        <span className="block text-xs font-semibold text-white truncate">
                          {isRtl ? sk.nameFa : sk.nameEn}
                        </span>
                        <span className="block text-[10px] text-slate-400 font-mono">
                          {sk.command} • {sk.category}
                        </span>
                      </span>
                    </span>
                    <span className="rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 text-[9px] font-mono">
                      CORE
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1 mb-2">
              {isRtl ? 'بسته‌های خارجی کاتالوگ (External Manifests)' : 'External Skill Store Manifests'}
            </h4>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {externalSkills.map((ext) => {
                const isSelected = selectedSkill?.id === ext.id;
                return (
                  <div
                    key={ext.id}
                    className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-cyan-400/70 bg-cyan-950/40'
                        : 'border-white/10 bg-slate-900/40'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedSkill(ext)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-start"
                    >
                      <Compass className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                      <span className="truncate">
                        <span className="block text-xs font-semibold text-white truncate">{ext.name}</span>
                        <span className="block text-[10px] text-slate-400 font-mono truncate">{ext.author}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleToggleExternal(ext.id)}
                      aria-label={isRtl ? `${externalSkillsStore.getSkillState(ext.id).installed && externalSkillsStore.getSkillState(ext.id).enabled ? 'غیرفعال‌کردن' : 'فعال‌کردن'} ${ext.name}` : `${externalSkillsStore.getSkillState(ext.id).installed && externalSkillsStore.getSkillState(ext.id).enabled ? 'Disable' : 'Enable'} ${ext.name}`}
                      className={`rounded px-2 py-0.5 text-[9px] font-mono border ${
                        externalSkillsStore.getSkillState(ext.id).installed &&
                        externalSkillsStore.getSkillState(ext.id).enabled
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-600 bg-slate-800 text-slate-400'
                      }`}
                    >
                      {externalSkillsStore.getSkillState(ext.id).installed &&
                      externalSkillsStore.getSkillState(ext.id).enabled
                        ? (isRtl ? 'فعال' : 'ENABLED')
                        : (isRtl ? 'غیرفعال' : 'DISABLED')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Selected Skill Detail & Prompt Manifest Inspector */}
        <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/10 bg-slate-900/50 p-5">
          {selectedSkill ? (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <FileCode className="h-4 w-4 text-cyan-400" />
                    <span>{'nameEn' in selectedSkill ? selectedSkill.nameEn : selectedSkill.name}</span>
                  </h4>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                    ID: {selectedSkill.id}
                  </div>
                </div>
                {'command' in selectedSkill && (
                  <span className="font-mono text-xs text-cyan-300 bg-cyan-950/60 border border-cyan-400/40 px-2.5 py-1 rounded-lg">
                    {selectedSkill.command}
                  </span>
                )}
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  {isRtl ? 'شرح و هدف مهارت' : 'Skill Scope & Description'}
                </span>
                <p className="text-xs text-slate-200 bg-slate-950/50 p-3 rounded-xl border border-white/5 leading-relaxed">
                  {selectedSkill.descriptionEn}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  {isRtl ? 'دستورالعمل سیستمی تزریق‌شده (Prompt Manifest)' : 'Injected System Prompt Manifest'}
                </span>
                <div className="h-52 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/80 p-3 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                  {'systemPrompt' in selectedSkill
                    ? String(selectedSkill.systemPrompt ?? '')
                    : (selectedSkill as ExternalSkillManifest).manifestMarkdown}
                </div>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-slate-500">
              {isRtl ? 'مهارتی انتخاب نشده است.' : 'Select a skill to inspect its manifest.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
