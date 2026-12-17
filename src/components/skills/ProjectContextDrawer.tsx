import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  Check,
  Copy,
  FolderKanban,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  type AdrStatus,
  type ProjectContext,
  projectContextStore,
} from '../../skills/projectContext';

export interface ProjectContextDrawerProps {
  isOpen: boolean;
  sessionId: string;
  isRtl: boolean;
  onClose: () => void;
  onContextChanged?: () => void;
}

export const ProjectContextDrawer: React.FC<ProjectContextDrawerProps> = ({
  isOpen,
  sessionId,
  isRtl,
  onClose,
  onContextChanged,
}) => {
  const [activeTab, setActiveTab] = useState<'glossary' | 'adrs'>('glossary');
  const [context, setContext] = useState<ProjectContext>(() =>
    projectContextStore.getContext(sessionId)
  );

  // New Glossary entry state
  const [newTerm, setNewTerm] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [newCategory, setNewCategory] = useState('');

  // New ADR entry state
  const [newAdrTitle, setNewAdrTitle] = useState('');
  const [newAdrContext, setNewAdrContext] = useState('');
  const [newAdrDecision, setNewAdrDecision] = useState('');
  const [newAdrConsequences, setNewAdrConsequences] = useState('');
  const [newAdrStatus, setNewAdrStatus] = useState<AdrStatus>('accepted');

  const [copiedJson, setCopiedJson] = useState(false);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  const refresh = () => {
    const updated = projectContextStore.getContext(sessionId);
    setContext(updated);
    onContextChanged?.();
  };

  if (!isOpen) return null;

  const handleToggleEnabled = () => {
    projectContextStore.toggleEnabled(sessionId);
    refresh();
  };

  const handleAddGlossary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim() || !newDefinition.trim()) return;
    projectContextStore.addGlossaryEntry(sessionId, {
      term: newTerm.trim(),
      definition: newDefinition.trim(),
      category: newCategory.trim() || undefined,
    });
    setNewTerm('');
    setNewDefinition('');
    setNewCategory('');
    refresh();
  };

  const handleDeleteGlossary = (id: string) => {
    projectContextStore.removeGlossaryEntry(sessionId, id);
    refresh();
  };

  const handleAddAdr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdrTitle.trim() || !newAdrDecision.trim()) return;
    projectContextStore.addAdrEntry(sessionId, {
      title: newAdrTitle.trim(),
      context: newAdrContext.trim() || 'Documented project decision.',
      decision: newAdrDecision.trim(),
      consequences: newAdrConsequences.trim() || 'Documented trade-offs and impact.',
      status: newAdrStatus,
    });
    setNewAdrTitle('');
    setNewAdrContext('');
    setNewAdrDecision('');
    setNewAdrConsequences('');
    refresh();
  };

  const handleDeleteAdr = (id: string) => {
    projectContextStore.removeAdrEntry(sessionId, id);
    refresh();
  };

  const handleExportJson = () => {
    const json = JSON.stringify(context, null, 2);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json);
    }
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleClearAll = () => {
    if (
      window.confirm(
        isRtl
          ? 'آیا از پاک کردن کل واژه‌نامه و ADRهای این نشست اطمینان دارید؟'
          : 'Clear all glossary and ADRs for this session?'
      )
    ) {
      projectContextStore.clearContext(sessionId);
      refresh();
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'مستندات زنده پروژه' : 'Project Living Context'}
      data-testid="project-context-drawer"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-s border-indigo-400/30 bg-[#0d1322] text-slate-100 shadow-[0_0_50px_rgba(0,0,0,0.8)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-bold text-white">
                {isRtl ? 'مستندات زنده پروژه (Project Context)' : 'Project Living Context'}
              </h2>
              <p className="text-[10px] text-slate-400">
                {isRtl
                  ? 'واژه‌نامه اصطلاحات فنی و گزارش تصمیمات معماری (ADR)'
                  : 'Living Glossary & Architectural Decision Records'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Injection Toggle */}
            <button
              type="button"
              data-testid="toggle-context-injection-btn"
              onClick={handleToggleEnabled}
              title={
                isRtl
                  ? context.enabled
                    ? 'تزریق در پرامپت فعال است (لایه ۳)'
                    : 'تزریق در پرامپت غیرفعال است'
                  : context.enabled
                    ? 'Context active in Layer 3'
                    : 'Context disabled from prompt'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-all ${
                context.enabled
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/10 bg-black/40 text-slate-400'
              }`}
            >
              <Power className="h-3 w-3" />
              <span>{context.enabled ? (isRtl ? 'تزریق فعال' : 'Injected') : isRtl ? 'خاموش' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isRtl ? 'بستن کشو' : 'Close drawer'}
              className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-white/10 bg-slate-950/40 px-4 pt-2">
          <button
            type="button"
            data-testid="tab-glossary"
            onClick={() => setActiveTab('glossary')}
            className={`border-b-2 px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'glossary'
                ? 'border-indigo-400 text-indigo-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {isRtl ? 'واژه‌نامه اصطلاحات' : 'Glossary'} ({context.glossary.length})
          </button>
          <button
            type="button"
            data-testid="tab-adrs"
            onClick={() => setActiveTab('adrs')}
            className={`border-b-2 px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'adrs'
                ? 'border-indigo-400 text-indigo-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {isRtl ? 'تصمیمات معماری (ADR)' : 'Decisions (ADRs)'} ({context.adrs.length})
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'glossary' && (
            <div className="space-y-4">
              {/* Add Glossary Form */}
              <form
                onSubmit={handleAddGlossary}
                data-testid="add-glossary-form"
                className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-2 text-xs"
              >
                <div className="text-[11px] font-semibold text-indigo-300">
                  {isRtl ? 'افزودن اصطلاح جدید به واژه‌نامه' : 'Add Term to Glossary'}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    aria-label={isRtl ? 'اصطلاح یا نام اختصاری' : 'Term or acronym'}
                    required
                    placeholder={isRtl ? 'اصطلاح یا نام اختصاری' : 'Term or acronym'}
                    value={newTerm}
                    onChange={(e) => setNewTerm(e.target.value)}
                    className="rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    aria-label={isRtl ? 'دسته‌بندی اصطلاح (اختیاری)' : 'Term category (optional)'}
                    placeholder={isRtl ? 'دسته‌بندی (اختیاری)' : 'Category (optional)'}
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                  />
                </div>
                <textarea
                  aria-label={isRtl ? 'تعریف دقیق اصطلاح در این پروژه' : 'Precise term definition for this project'}
                  required
                  rows={2}
                  placeholder={isRtl ? 'تعریف دقیق اصطلاح در این پروژه...' : 'Precise definition in this project...'}
                  value={newDefinition}
                  onChange={(e) => setNewDefinition(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="save-glossary-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isRtl ? 'افزودن به واژه‌نامه' : 'Add Term'}</span>
                </button>
              </form>

              {/* Glossary List */}
              {context.glossary.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                  {isRtl
                    ? 'هنوز اصطلاحی ثبت نشده است. از فرم بالا اضافه کنید یا با دستور /grill-with-docs اصطلاحات را خودکار استخراج کنید.'
                    : 'No terms registered yet. Add one above or run /grill-with-docs to extract terms automatically.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {context.glossary.map((g) => (
                    <div
                      key={g.id}
                      data-testid={`glossary-entry-${g.id}`}
                      className="group flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/70 p-2.5 text-xs transition-colors hover:border-indigo-400/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-indigo-200">{g.term}</span>
                          {g.category && (
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] text-slate-300">
                              {g.category}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                          {g.definition}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteGlossary(g.id)}
                        aria-label={isRtl ? 'حذف اصطلاح' : 'Delete term'}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'adrs' && (
            <div className="space-y-4">
              {/* Add ADR Form */}
              <form
                onSubmit={handleAddAdr}
                data-testid="add-adr-form"
                className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-indigo-300">
                    {isRtl ? 'ثبت رکورد تصمیم معماری (ADR)' : 'Record Architectural Decision (ADR)'}
                  </span>
                  <select
                    aria-label={isRtl ? 'وضعیت تصمیم معماری' : 'Architectural decision status'}
                    value={newAdrStatus}
                    onChange={(e) => setNewAdrStatus(e.target.value as AdrStatus)}
                    className="rounded border border-white/15 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200"
                  >
                    <option value="accepted">Accepted</option>
                    <option value="proposed">Proposed</option>
                    <option value="rejected">Rejected</option>
                    <option value="superseded">Superseded</option>
                  </select>
                </div>
                <input
                  type="text"
                  aria-label={isRtl ? 'عنوان تصمیم معماری' : 'Architectural decision title'}
                  required
                  placeholder={isRtl ? 'عنوان تصمیم معماری' : 'Decision Title'}
                  value={newAdrTitle}
                  onChange={(e) => setNewAdrTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <textarea
                  aria-label={isRtl ? 'زمینه و مسئله تصمیم' : 'Decision context and problem statement'}
                  rows={2}
                  placeholder={isRtl ? 'زمینه‌چینی و مسئله...' : 'Context & problem statement...'}
                  value={newAdrContext}
                  onChange={(e) => setNewAdrContext(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <textarea
                  aria-label={isRtl ? 'تصمیم اتخاذشده' : 'Decision made'}
                  required
                  rows={2}
                  placeholder={isRtl ? 'تصمیم اتخاذشده...' : 'Decision made...'}
                  value={newAdrDecision}
                  onChange={(e) => setNewAdrDecision(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <textarea
                  aria-label={isRtl ? 'پیامدها و بده‌بستان‌های تصمیم' : 'Decision consequences and trade-offs'}
                  rows={2}
                  placeholder={isRtl ? 'پیامدها و دستاوردها...' : 'Consequences & trade-offs...'}
                  value={newAdrConsequences}
                  onChange={(e) => setNewAdrConsequences(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="save-adr-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isRtl ? 'ثبت ADR' : 'Save ADR'}</span>
                </button>
              </form>

              {/* ADRs List */}
              {context.adrs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                  {isRtl
                    ? 'هنوز تصمیمی ثبت نشده است. از فرم بالا اضافه کنید یا با دستور /grill-with-docs آن را دریافت کنید.'
                    : 'No ADRs recorded yet. Add one above or use /grill-with-docs.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {context.adrs.map((adr, idx) => (
                    <div
                      key={adr.id}
                      data-testid={`adr-entry-${adr.id}`}
                      className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-indigo-200">
                          [ADR-{idx + 1}] {adr.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                              adr.status === 'accepted'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : adr.status === 'proposed'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {adr.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteAdr(adr.id)}
                            aria-label={isRtl ? 'حذف ADR' : 'Delete ADR'}
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[10.5px] text-slate-300">
                        <strong className="text-slate-400">Context: </strong>
                        {adr.context}
                      </p>
                      <p className="text-[10.5px] text-slate-200">
                        <strong className="text-slate-400">Decision: </strong>
                        {adr.decision}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        <strong>Consequences: </strong>
                        {adr.consequences}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/60 px-4 py-2 text-xs">
          <button
            type="button"
            data-testid="export-context-json-btn"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-indigo-300 transition-colors"
          >
            {copiedJson ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">{isRtl ? 'کپی شد' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{isRtl ? 'کپی ساختار JSON' : 'Copy JSON'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="clear-context-btn"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-300 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isRtl ? 'پاک‌سازی کلی' : 'Clear All'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
