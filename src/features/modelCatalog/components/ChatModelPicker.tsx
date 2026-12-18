import React from 'react';
import { Search, Sparkles, Loader2 } from 'lucide-react';
import { MODEL_CATEGORY_META, type ModelCategory } from '../types';
import { useModelCatalog } from '../useModelCatalog';
import { ModelCard } from './ModelCard';
import { ModelCategoryTabs } from './ModelCategoryTabs';

interface ChatModelPickerProps {
  selectedModel: string;
  isRtl: boolean;
  enabled: boolean;
  onSelect: (modelId: string) => void;
}

export const ChatModelPicker: React.FC<ChatModelPickerProps> = ({
  selectedModel,
  isRtl,
  enabled,
  onSelect,
}) => {
  const {
    loading,
    error,
    category,
    setCategory,
    search,
    setSearch,
    onlyNew,
    setOnlyNew,
    filteredModels,
    categoryCounts,
    getAutoBestForCategory,
  } = useModelCatalog(enabled);

  const activeCategory: ModelCategory = category === 'all' ? 'fast' : category;
  const autoBestId = getAutoBestForCategory(activeCategory);

  return (
    <div className="space-y-2">
      <ModelCategoryTabs
        value={category}
        onChange={setCategory}
        counts={categoryCounts}
        isRtl={isRtl}
        compact
      />

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search
            className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-y-1/2 text-[#7A7A8C] ${
              isRtl ? 'right-2.5' : 'left-2.5'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isRtl ? 'جستجوی مدل رایگان...' : 'Search free models...'}
            aria-label={isRtl ? 'جستجوی مدل' : 'Search models'}
            className={`w-full rounded-lg border border-white/[0.08] bg-[#08080C] py-1.5 text-[11px] text-[#EFEFF4] placeholder:text-[#767686] focus:border-[#FF5A36]/50 focus:outline-none ${
              isRtl ? 'pr-7 pl-2' : 'pr-2 pl-7'
            }`}
          />
        </div>
        <button
          type="button"
          aria-pressed={onlyNew}
          onClick={() => setOnlyNew((v) => !v)}
          className={`shrink-0 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition-colors ${
            onlyNew
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : 'border-white/[0.08] bg-[#08080C] text-[#9C9CAA] hover:text-white'
          }`}
        >
          {isRtl ? 'جدیدها' : 'New'}
        </button>
      </div>

      {autoBestId && (
        <button
          type="button"
          onClick={() => onSelect(autoBestId)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#FF5A36]/35 bg-[#FF5A36]/10 px-2.5 py-1.5 text-start text-[11px] text-[#F6F6F9] transition-colors hover:border-[#FF5A36]/60 hover:bg-[#FF5A36]/15"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
            <span className="truncate">
              {isRtl
                ? `بهترین خودکار · ${MODEL_CATEGORY_META[activeCategory].fa}`
                : `Auto Best · ${MODEL_CATEGORY_META[activeCategory].en}`}
            </span>
          </span>
          <span dir="ltr" className="max-w-[125px] truncate font-mono text-[9.5px] text-[#CFCFD9]">
            {autoBestId}
          </span>
        </button>
      )}

      {loading && filteredModels.length === 0 && (
        <div className="flex items-center justify-center gap-2 py-4 text-[11px] text-[#9C9CAA]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF5A36]" />
          <span>{isRtl ? 'در حال دریافت فهرست مدل‌ها...' : 'Loading discovered models...'}</span>
        </div>
      )}

      {error && filteredModels.length === 0 && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-[10.5px] text-amber-200">
          {error}
        </p>
      )}

      {!loading && filteredModels.length === 0 && !error && (
        <p className="py-3 text-center text-[11px] text-[#8E8E9E]">
          {isRtl ? 'مدلی با این فیلتر پیدا نشد.' : 'No models match this filter.'}
        </p>
      )}

      <div className="space-y-1.5">
        {filteredModels.slice(0, 24).map((m) => (
          <ModelCard
            key={`${m.provider}:${m.id}`}
            model={m}
            active={selectedModel === m.id}
            isRtl={isRtl}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
};
