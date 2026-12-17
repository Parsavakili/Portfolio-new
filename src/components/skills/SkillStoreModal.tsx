import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  Check,
  Compass,
  Copy,
  GraduationCap,
  Palette,
  Power,
  Search,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  externalSkillsStore,
  type ExternalSkillManifest,
} from '../../skills/externalCatalog';

export interface SkillStoreModalProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
  onStoreChanged?: () => void;
}

function renderStoreSkillIcon(iconKey: string, className = 'h-5 w-5') {
  switch (iconKey) {
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'Search':
      return <Search className={className} />;
    case 'Palette':
      return <Palette className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export const SkillStoreModal: React.FC<SkillStoreModalProps> = ({
  isOpen,
  isRtl,
  onClose,
  onStoreChanged,
}) => {
  const [inspectSkill, setInspectSkill] = useState<ExternalSkillManifest | null>(null);
  const [copiedCliId, setCopiedCliId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  void refreshTrigger;
  const catalog = externalSkillsStore.listCatalog();

  const filtered = catalog.filter((skill) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      skill.name.toLowerCase().includes(q) ||
      skill.nameFa.toLowerCase().includes(q) ||
      skill.descriptionEn.toLowerCase().includes(q) ||
      skill.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleInstall = (id: string) => {
    externalSkillsStore.installSkill(id);
    setRefreshTrigger((v) => v + 1);
    onStoreChanged?.();
  };

  const handleUninstall = (id: string) => {
    externalSkillsStore.uninstallSkill(id);
    setRefreshTrigger((v) => v + 1);
    onStoreChanged?.();
  };

  const handleToggle = (id: string) => {
    externalSkillsStore.toggleEnabled(id);
    setRefreshTrigger((v) => v + 1);
    onStoreChanged?.();
  };

  const handleCopyCli = (skill: ExternalSkillManifest) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(skill.cliCommand);
    }
    setCopiedCliId(skill.id);
    window.setTimeout(() => setCopiedCliId(null), 2000);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'فروشگاه مهارت‌های افزونه' : 'External Skill Store'}
      data-testid="skill-store-modal"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md animate-in fade-in duration-150"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-purple-400/35 bg-[#0e111d] text-slate-100 shadow-[0_0_50px_rgba(168,85,247,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-400/40 bg-purple-500/20 text-purple-300">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {isRtl ? 'فروشگاه مهارت‌های افزونه (Skill Store)' : 'External Skill Store'}
              </h2>
              <p className="text-[10.5px] text-slate-400">
                {isRtl
                  ? 'مدیریت و فعال‌سازی مانیفست‌های استاندارد SKILL.md'
                  : 'Manage & toggle production SKILL.md instruction manifests'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-skill-store-btn"
            onClick={onClose}
            aria-label={isRtl ? 'بستن پنجره' : 'Close modal'}
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="border-b border-white/10 px-5 py-2.5 bg-slate-950/20">
          <div className="relative">
            <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              aria-label={isRtl ? 'جستجو در مهارت‌ها' : 'Search skills'}
              placeholder={isRtl ? 'جستجو در مهارت‌ها...' : 'Search skills, tags, authors...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-900/80 py-1.5 pe-3 ps-9 text-xs text-white placeholder-slate-500 focus:border-purple-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Catalog List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {filtered.map((skill) => {
            const state = externalSkillsStore.getSkillState(skill.id);
            const isCopied = copiedCliId === skill.id;

            return (
              <div
                key={skill.id}
                data-testid={`skill-store-card-${skill.id}`}
                className={`rounded-2xl border p-4 transition-all ${
                  state.installed && state.enabled
                    ? 'border-purple-400/40 bg-purple-500/10 shadow-[0_0_20px_rgba(168,85,247,0.1)]'
                    : state.installed
                      ? 'border-white/15 bg-slate-950/60'
                      : 'border-white/10 bg-slate-950/40 hover:border-white/20'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/20 text-purple-300">
                      {renderStoreSkillIcon(skill.icon, 'h-4 w-4')}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white text-xs">
                          {isRtl ? skill.nameFa : skill.name}
                        </span>
                        <span className="font-mono text-[9px] text-slate-400">
                          v{skill.version}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-slate-300">
                          {skill.author}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                        {isRtl ? skill.descriptionFa : skill.descriptionEn}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {skill.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-slate-400"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Actions Column */}
                  <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-start">
                    {state.installed ? (
                      <>
                        <button
                          type="button"
                          data-testid={`toggle-skill-btn-${skill.id}`}
                          onClick={() => handleToggle(skill.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                            state.enabled
                              ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/15 bg-black/30 text-slate-400'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          <span>{state.enabled ? (isRtl ? 'فعال' : 'Active') : isRtl ? 'غیرفعال' : 'Disabled'}</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`uninstall-skill-btn-${skill.id}`}
                          onClick={() => handleUninstall(skill.id)}
                          className="rounded-lg border border-rose-400/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/25 transition-colors"
                          title={isRtl ? 'حذف مهارت' : 'Uninstall skill'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-testid={`install-skill-btn-${skill.id}`}
                        onClick={() => handleInstall(skill.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-purple-500 px-3 py-1 text-xs font-semibold text-white hover:bg-purple-400 transition-colors"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{isRtl ? 'نصب مهارت' : 'Install'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`inspect-skill-btn-${skill.id}`}
                      onClick={() => setInspectSkill(skill)}
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-purple-400/40 hover:text-white transition-colors"
                    >
                      {isRtl ? 'نمایش SKILL.md' : 'Inspect'}
                    </button>
                  </div>
                </div>

                {/* CLI Command Banner */}
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[10px] text-slate-300">
                  <span className="truncate select-all">{skill.cliCommand}</span>
                  <button
                    type="button"
                    data-testid={`copy-cli-btn-${skill.id}`}
                    onClick={() => handleCopyCli(skill)}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[9.5px] text-slate-200 hover:bg-white/20 transition-colors"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-emerald-400" />
                        <span className="text-emerald-300">{isRtl ? 'کپی شد' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        <span>{isRtl ? 'کپی دستور CLI' : 'Copy CLI'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Inspect SKILL.md Modal */}
        {inspectSkill && (
          <div
            data-testid="skill-manifest-preview"
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4"
          >
            <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-white/20 bg-[#0b0e17] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <span className="font-mono text-xs font-bold text-purple-300">
                  SKILL.md · {inspectSkill.name}
                </span>
                <button
                  type="button"
                  onClick={() => setInspectSkill(null)}
                  className="rounded p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed select-text">
                {inspectSkill.manifestMarkdown}
              </div>
              <div className="border-t border-white/10 p-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectSkill(null)}
                  className="rounded-lg bg-white/10 px-3 py-1 text-xs text-white hover:bg-white/20"
                >
                  {isRtl ? 'بستن' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
