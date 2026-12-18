import React from 'react';
import {
  MODEL_CATEGORY_META,
  type ModelCategoryFilter,
} from '../types';

const ORDERED_TABS: readonly ModelCategoryFilter[] = [
  'all',
  'fast',
  'coding',
  'reasoning',
  'vision',
  'general',
];

interface ModelCategoryTabsProps {
  value: ModelCategoryFilter;
  onChange: (next: ModelCategoryFilter) => void;
  counts?: Partial<Record<ModelCategoryFilter, number>>;
  isRtl: boolean;
  compact?: boolean;
}

export const ModelCategoryTabs: React.FC<ModelCategoryTabsProps> = ({
  value,
  onChange,
  counts,
  isRtl,
  compact = false,
}) => {
  return (
    <div
      role="tablist"
      aria-label={isRtl ? 'دسته‌بندی مدل‌ها' : 'Model categories'}
      className="flex flex-wrap gap-1"
    >
      {ORDERED_TABS.map((cat) => {
        const active = value === cat;
        const count = counts?.[cat];
        return (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(cat)}
            className={`inline-flex items-center gap-1 rounded-lg border transition-colors ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
            } font-medium ${
              active
                ? 'border-[#FF5A36]/65 bg-[#FF5A36]/15 text-[#F6F6F9]'
                : 'border-white/[0.08] bg-[#0B0B10] text-[#9C9CAA] hover:border-white/20 hover:text-[#EAEAEE]'
            }`}
          >
            <span>{isRtl ? MODEL_CATEGORY_META[cat].fa : MODEL_CATEGORY_META[cat].en}</span>
            {typeof count === 'number' && count > 0 && (
              <span className="font-mono text-[9px] tabular-nums opacity-75">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
};
