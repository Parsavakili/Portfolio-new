import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Bug,
  Compass,
  FileCheck,
  Globe,
  GraduationCap,
  HelpCircle,
  Layers,
  ListTodo,
  Palette,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  BUILT_IN_SKILLS,
  type SkillDefinition,
} from '../../skills/registry';
import {
  externalSkillsStore,
  type ExternalSkillManifest,
} from '../../skills/externalCatalog';

export interface SlashMenuItem {
  id: string;
  command: string;
  name: string;
  desc: string;
  category: 'universal' | 'engineering' | 'external';
  icon: string;
  source: 'builtin' | 'external';
  definition?: SkillDefinition;
  externalManifest?: ExternalSkillManifest;
}

function renderSkillIcon(iconKey: string, className = 'h-4 w-4') {
  switch (iconKey) {
    case 'Compass':
      return <Compass className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'HelpCircle':
      return <HelpCircle className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'FileCheck':
      return <FileCheck className={className} />;
    case 'ListTodo':
      return <ListTodo className={className} />;
    case 'Bug':
      return <Bug className={className} />;
    case 'Layers':
      return <Layers className={className} />;
    case 'Terminal':
      return <Terminal className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Palette':
      return <Palette className={className} />;
    case 'Search':
      return <Search className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export interface SlashCommandMenuProps {
  filter: string;
  selectedIndex: number;
  isRtl: boolean;
  onSelect: (item: SlashMenuItem) => void;
  onMoveSelection: (direction: 'up' | 'down', itemCount: number) => void;
  onClose: () => void;
}

export const SlashCommandMenu: React.FC<SlashCommandMenuProps> = ({
  filter,
  selectedIndex,
  isRtl,
  onSelect,
  onMoveSelection,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const normalizedFilter = filter.toLowerCase().trim().replace(/^\//, '');

  // Gather builtin user-invoked skills
  const builtinItems: SlashMenuItem[] = BUILT_IN_SKILLS.filter(
    (s) => s.invokedBy === 'user' && Boolean(s.command)
  ).map((s) => ({
    id: s.id,
    command: s.command!,
    name: isRtl ? s.nameFa : s.nameEn,
    desc: isRtl ? s.descriptionFa : s.descriptionEn,
    category: s.category as 'universal' | 'engineering',
    icon: s.icon,
    source: 'builtin',
    definition: s,
  }));

  // Gather installed external skills
  const externalItems: SlashMenuItem[] = externalSkillsStore
    .listInstalled()
    .map((ext) => ({
      id: ext.id,
      command: `/${ext.id}`,
      name: isRtl ? ext.nameFa : ext.name,
      desc: isRtl ? ext.descriptionFa : ext.descriptionEn,
      category: 'external',
      icon: ext.icon,
      source: 'external',
      externalManifest: ext,
    }));

  const allItems = [...builtinItems, ...externalItems];

  const filteredItems = allItems.filter((item) => {
    if (!normalizedFilter) return true;
    const cmdClean = item.command.replace(/^\//, '').toLowerCase();
    const nameClean = item.name.toLowerCase();
    const descClean = item.desc.toLowerCase();
    return (
      cmdClean.includes(normalizedFilter) ||
      nameClean.includes(normalizedFilter) ||
      descClean.includes(normalizedFilter)
    );
  });

  // Group items by category
  const universalList = filteredItems.filter((i) => i.category === 'universal');
  const engineeringList = filteredItems.filter((i) => i.category === 'engineering');
  const externalList = filteredItems.filter((i) => i.category === 'external');

  // Flat array for keyboard navigation lookup
  const flatItems = [...universalList, ...engineeringList, ...externalList];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const isComposer = target instanceof HTMLElement &&
        target.closest('[data-testid="ai-assistant-input"]');
      if (e.key === 'Escape' && isComposer) {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        flatItems.length > 0 &&
        isComposer &&
        (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      ) {
        e.preventDefault();
        onMoveSelection(e.key === 'ArrowDown' ? 'down' : 'up', flatItems.length);
        return;
      }
      if (
        e.key === 'Enter' &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        isComposer
      ) {
        const selected = flatItems[Math.min(selectedIndex, flatItems.length - 1)];
        if (selected) {
          e.preventDefault();
          onSelect(selected);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [flatItems, onClose, onSelect, onMoveSelection, selectedIndex]);

  if (flatItems.length === 0) return null;

  let currentGlobalIdx = 0;

  return (
    <div
      ref={containerRef}
      data-testid="slash-command-menu"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="absolute bottom-full mb-2 w-full max-w-lg overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#0c121e]/98 p-1.5 shadow-[0_10px_35px_rgba(0,0,0,0.65)] backdrop-blur-xl z-50 animate-in fade-in zoom-in-95 duration-100"
    >
      <div className="flex items-center justify-between border-b border-white/8 px-2.5 py-1.5 text-[10px] text-slate-400">
        <span className="font-semibold text-cyan-300">
          {isRtl ? 'فهرست مهارت‌ها و دستورات (' : 'Skills & Slash Commands ('}
          {flatItems.length}
          {')'}
        </span>
        <span className="font-mono text-[9px] text-slate-400">
          {isRtl ? '↑↓ برای پیمایش · Enter برای انتخاب' : '↑↓ Navigate · Enter to Select'}
        </span>
      </div>

      <div className="max-h-64 overflow-y-auto p-1 space-y-2">
        {universalList.length > 0 && (
          <div>
            <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'مهارت‌های عمومی و برنامه‌ریزی' : 'Universal & Planning Skills'}
            </div>
            <div className="space-y-0.5">
              {universalList.map((item) => {
                const idx = currentGlobalIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    data-testid={`slash-command-item-${item.id}`}
                    onClick={() => onSelect(item)}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-start transition-all ${
                      isSelected
                        ? 'bg-cyan-500/20 text-cyan-50 border border-cyan-400/40 shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                        : 'text-slate-300 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 text-cyan-400">
                      {renderSkillIcon(item.icon, 'h-4 w-4')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-cyan-200">
                          {item.command}
                        </span>
                        <span className="truncate text-[10.5px] font-medium text-slate-200">
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[9.5px] text-slate-400">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {engineeringList.length > 0 && (
          <div>
            <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'مهارت‌های مهندسی و معماری' : 'Engineering & Architecture'}
            </div>
            <div className="space-y-0.5">
              {engineeringList.map((item) => {
                const idx = currentGlobalIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    data-testid={`slash-command-item-${item.id}`}
                    onClick={() => onSelect(item)}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-start transition-all ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-50 border border-emerald-400/40 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                        : 'text-slate-300 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 text-emerald-400">
                      {renderSkillIcon(item.icon, 'h-4 w-4')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-emerald-200">
                          {item.command}
                        </span>
                        <span className="truncate text-[10.5px] font-medium text-slate-200">
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[9.5px] text-slate-400">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {externalList.length > 0 && (
          <div>
            <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'مهارت‌های نصب‌شده از استور' : 'Installed External Skills'}
            </div>
            <div className="space-y-0.5">
              {externalList.map((item) => {
                const idx = currentGlobalIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    data-testid={`slash-command-item-${item.id}`}
                    onClick={() => onSelect(item)}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-start transition-all ${
                      isSelected
                        ? 'bg-purple-500/20 text-purple-50 border border-purple-400/40 shadow-[0_0_12px_rgba(168,85,247,0.15)]'
                        : 'text-slate-300 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0 text-purple-400">
                      {renderSkillIcon(item.icon, 'h-4 w-4')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-purple-200">
                          {item.command}
                        </span>
                        <span className="truncate text-[10.5px] font-medium text-slate-200">
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[9.5px] text-slate-400">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
