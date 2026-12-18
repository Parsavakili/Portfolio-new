import React from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { LiquidSliderIndicator } from '../../LiquidSliderIndicator';
import type { AdminSettingSearchEntry } from '../adminSearchCatalog';
import type { AdminTab, AdminTabGroup, AdminTabItem } from './adminTabConfig';

export const AdminMobileNavigation: React.FC<{
  isFa: boolean;
  tab: AdminTab;
  activeTabMeta: AdminTabItem;
  tabGroups: AdminTabGroup[];
  hasUnsavedChanges: boolean;
  mobileNavOpen: boolean;
  setMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tabHasDirtyChanges: (tabId: AdminTab) => boolean;
  onSelectTab: (tabId: AdminTab) => void;
}> = React.memo(({
  isFa,
  tab,
  activeTabMeta,
  tabGroups,
  hasUnsavedChanges,
  mobileNavOpen,
  setMobileNavOpen,
  tabHasDirtyChanges,
  onSelectTab,
}) => (
  <div className="shrink-0 border-b border-white/12 bg-white/[0.02] px-3 py-2 md:hidden">
    <button
      type="button"
      onClick={() => setMobileNavOpen((prev) => !prev)}
      aria-expanded={mobileNavOpen}
      className="lg-btn typo-ui flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-white"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="text-cyan-300">{activeTabMeta.icon}</span>
        <span className="truncate">{activeTabMeta.label}</span>
        {activeTabMeta.badge !== undefined && (
          <span className="typo-hud inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
            {activeTabMeta.badge}
          </span>
        )}
        {hasUnsavedChanges && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
        )}
      </span>
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-slate-300 transition-transform ${
          mobileNavOpen ? 'rotate-180' : ''
        }`}
      />
    </button>

    {mobileNavOpen && (
      <div
        data-allow-scroll="true"
        className="lg-tile mt-2 max-h-[52dvh] space-y-3 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] p-2.5"
      >
        {tabGroups.map((group) => (
          <div key={group.id}>
            <p className="typo-hud mb-1 px-2 text-[10px] font-semibold tracking-wider text-slate-400">
              {group.title}
            </p>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {group.items.map((item) => {
                const active = tab === item.id;
                const dirty = tabHasDirtyChanges(item.id);
                const badge = 'badge' in item ? item.badge : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`typo-ui flex min-h-[42px] items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-medium transition-colors ${
                      active
                        ? 'lg-item--active font-semibold text-white'
                        : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {dirty && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-amber-400"
                          title={isFa ? 'دارای تغییر ذخیره‌نشده' : 'Has unsaved edits'}
                        />
                      )}
                      {badge !== undefined && (
                        <span className="typo-hud inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
                          {badge}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
));

export const AdminDesktopSidebar: React.FC<{
  isFa: boolean;
  tab: AdminTab;
  tabGroups: AdminTabGroup[];
  sidebarTabsRef: React.RefObject<HTMLDivElement | null>;
  settingsSearch: string;
  setSettingsSearch: React.Dispatch<React.SetStateAction<string>>;
  settingsSearchResults: AdminSettingSearchEntry[];
  tabHasDirtyChanges: (tabId: AdminTab) => boolean;
  onSelectTab: (tabId: AdminTab) => void;
}> = React.memo(({
  isFa,
  tab,
  tabGroups,
  sidebarTabsRef,
  settingsSearch,
  setSettingsSearch,
  settingsSearchResults,
  tabHasDirtyChanges,
  onSelectTab,
}) => (
  <aside
    data-allow-scroll="true"
    className="hidden shrink-0 overflow-y-auto overscroll-contain border-e border-white/12 bg-white/[0.025] p-3 md:block md:w-64"
  >
    <div className="relative mb-3">
      <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        data-testid="admin-settings-search"
        value={settingsSearch}
        onChange={(e) => setSettingsSearch(e.target.value)}
        placeholder={isFa ? 'جستجوی سریع تنظیمات...' : 'Quick search settings...'}
        aria-label={isFa ? 'جستجوی سریع تنظیمات' : 'Quick search settings'}
        className="lg-input w-full py-1.5 pe-7 ps-8 text-[11px] text-slate-100 placeholder:text-slate-400/75"
      />
      {settingsSearch && (
        <button
          type="button"
          onClick={() => setSettingsSearch('')}
          aria-label={isFa ? 'پاک کردن' : 'Clear'}
          className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      {settingsSearch.trim().length > 0 && (
        <div
          data-testid="admin-search-results"
          className="mt-1.5 space-y-1 rounded-xl border border-cyan-400/35 bg-[#040915] p-1.5 shadow-xl"
        >
          {settingsSearchResults.length === 0 ? (
            <p className="px-2 py-1.5 text-[11px] text-slate-400">
              {isFa ? 'تنظیمی یافت نشد.' : 'No matching settings.'}
            </p>
          ) : (
            settingsSearchResults.map((entry) => (
              <button
                key={entry.id}
                type="button"
                data-testid={`admin-search-result-${entry.id}`}
                onClick={() => {
                  onSelectTab(entry.tab);
                  setSettingsSearch('');
                }}
                className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-cyan-500/15"
              >
                <p className="text-[11px] font-semibold text-white">
                  {isFa ? entry.labelFa : entry.labelEn}
                </p>
                <p className="text-[10px] text-cyan-300/80">
                  {isFa ? entry.groupFa : entry.groupEn}
                </p>
              </button>
            ))
          )}
        </div>
      )}
    </div>

    <div ref={sidebarTabsRef} className="lg-has-slider relative space-y-4">
      <LiquidSliderIndicator
        containerRef={sidebarTabsRef}
        activeKey={tab}
        axis="y"
        rounded="xl"
        variant="dark"
      />
      {tabGroups.map((group) => (
        <div key={group.id}>
          <p className="typo-hud relative z-[2] mb-1.5 px-2 text-[10px] font-semibold tracking-wider text-slate-500">
            {group.title}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => {
              const active = tab === item.id;
              const dirty = tabHasDirtyChanges(item.id);
              const badge = 'badge' in item ? item.badge : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-liquid-active={active ? 'true' : undefined}
                  data-testid={`admin-tab-${item.id}`}
                  onClick={() => onSelectTab(item.id)}
                  className={`typo-ui relative z-[2] flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs font-medium transition-colors ${
                    active
                      ? 'lg-item--slid-active font-semibold text-white'
                      : 'text-slate-200/85 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {dirty && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-amber-400"
                        title={isFa ? 'دارای تغییر ذخیره‌نشده' : 'Has unsaved edits'}
                      />
                    )}
                    {badge !== undefined && (
                      <span className="typo-hud inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#02040a]">
                        {badge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  </aside>
));
