import React from 'react';
import { Clock, Lock, Plus, Trash2, X } from 'lucide-react';
import {
  type ChatSession,
  formatRelativeTimeEn,
  formatRelativeTimeFa,
} from '../../utils/chatHistoryStorage';

interface HistoryDrawerProps {
  isRtl: boolean;
  isMaximized: boolean;
  isAuthenticated: boolean;
  historyDrawerOpen: boolean;
  setHistoryDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  sessions: ChatSession[];
  activeSessionId: string;
  confirmClearAll: boolean;
  setConfirmClearAll: React.Dispatch<React.SetStateAction<boolean>>;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string, e: React.MouseEvent) => void;
  onClearAllHistory: () => void;
  onOpenGuestAuthModal: () => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isRtl,
  isMaximized,
  isAuthenticated,
  historyDrawerOpen,
  setHistoryDrawerOpen,
  sessions,
  activeSessionId,
  confirmClearAll,
  setConfirmClearAll,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onClearAllHistory,
  onOpenGuestAuthModal,
}) => {
  return (
    <>
      {/* Backdrop overlay for smooth slide-over drawer in normal mode or mobile (no GPU blur) */}
      <div
        aria-hidden={!historyDrawerOpen}
        onClick={() => setHistoryDrawerOpen(false)}
        className={`absolute inset-0 z-[55] bg-black/70 transition-opacity duration-200 ${
          isMaximized ? 'md:hidden' : ''
        } ${
          historyDrawerOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />

      {/* History Sidebar (collapsible docked right on desktop maximized) / Smooth Slide-over Drawer (z-[60] > z-50) */}
      <aside
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="ai-history-drawer"
        aria-label={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
        aria-hidden={!historyDrawerOpen}
        className={`flex shrink-0 flex-col bg-[#0B0B0F] ${
          isRtl ? 'text-right' : 'text-left'
        } transition-all duration-200 ease-out ${
          isMaximized
            ? historyDrawerOpen
              ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-white/[0.08] opacity-100 shadow-2xl md:relative md:inset-auto md:z-20 md:w-72 md:translate-x-0 md:shadow-none'
              : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-transparent opacity-0 md:relative md:inset-auto md:w-0 md:translate-x-0 md:overflow-hidden md:border-l-0'
            : historyDrawerOpen
              ? 'absolute inset-y-0 right-0 z-[60] w-72 translate-x-0 border-l border-white/[0.08] opacity-100 shadow-2xl'
              : 'pointer-events-none absolute inset-y-0 right-0 z-[60] w-72 translate-x-full border-l border-white/[0.08] opacity-0'
        }`}
      >
        <div className="magma-header-bar flex w-72 shrink-0 items-center justify-between px-4 py-3">
          <span className="magma-display-fa flex items-center gap-2 text-xs font-bold text-[#F4F4F7]">
            <Clock className="h-4 w-4 text-[#FF5A36]" />
            {isRtl ? 'تاریخچه گفتگوها' : 'Chat History'}
          </span>
          <button
            type="button"
            onClick={() => setHistoryDrawerOpen(false)}
            aria-label={isRtl ? 'بستن تاریخچه' : 'Close history'}
            className="magma-key-indented inline-flex h-7 w-7 items-center justify-center rounded-full"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="w-72 shrink-0 border-b border-white/[0.06] p-3">
          <button
            type="button"
            onClick={onNewChat}
            className="magma-send-3d inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
          >
            <Plus className="h-4 w-4" />
            {isRtl ? 'گفتگوی جدید' : 'New Chat'}
          </button>
        </div>

        <div
          data-allow-scroll="true"
          className="w-72 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3 text-xs"
        >
          {isAuthenticated ? (
            sessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#8E8E9E]">
                {isRtl ? 'هیچ گفتگویی ذخیره نشده است.' : 'No saved conversations yet.'}
              </p>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="group flex items-stretch gap-1.5 rounded-xl">
                  <button
                    type="button"
                    aria-pressed={s.id === activeSessionId}
                    onClick={() => onSelectSession(s.id)}
                    className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-start ${
                      s.id === activeSessionId
                        ? 'magma-surface-raised border-[#FF5A36]/50 font-medium text-[#F4F4F7]'
                        : 'border border-transparent text-[#B8B8C6] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="block truncate text-xs font-medium text-[#EAEAEE]">
                      {s.title === 'گفتگوی جدید' && !isRtl ? 'New Chat' : s.title}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[#8E8E9E]">
                      {isRtl
                        ? formatRelativeTimeFa(s.updatedAt)
                        : formatRelativeTimeEn(s.updatedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => onDeleteSession(s.id, e)}
                    aria-label={
                      isRtl
                        ? `حذف گفتگوی ${s.title}`
                        : `Delete conversation ${s.title}`
                    }
                    title={isRtl ? 'حذف گفتگو' : 'Delete conversation'}
                    className="self-center rounded-lg p-1 text-[#8E8E9E] opacity-75 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )
          ) : (
            <div className="magma-surface-sunken space-y-3 rounded-2xl p-4 text-center">
              <Lock className="mx-auto h-7 w-7 text-[#FF5A36] opacity-90" />
              <p className="text-xs leading-relaxed text-[#B8B8C6]">
                {isRtl
                  ? 'تاریخچه و حافظه چندگانه گفتگو مخصوص کاربران عضو است.'
                  : 'Saved chat history and unlimited sessions are available for signed-in users.'}
              </p>
              <button
                type="button"
                onClick={onOpenGuestAuthModal}
                className="magma-send-3d rounded-xl px-4 py-2 text-xs font-bold"
              >
                {isRtl ? 'ورود / ثبت‌نام' : 'Sign In / Register'}
              </button>
            </div>
          )}
        </div>

        {isAuthenticated && sessions.length > 0 && (
          <div className="w-72 border-t border-white/[0.06] bg-[#09090D] p-3">
            {confirmClearAll ? (
              <div className="space-y-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-center">
                <p className="text-[11px] font-medium text-rose-200">
                  {isRtl
                    ? 'همه گفتگوهای ذخیره‌شده پاک شوند؟'
                    : 'Delete all saved conversations?'}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onClearAllHistory}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-rose-500"
                  >
                    {isRtl ? 'تأیید و پاک‌سازی' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-[#EAEAEE] transition-colors hover:bg-white/20"
                  >
                    {isRtl ? 'انصراف' : 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="w-full rounded-lg py-1.5 text-center text-[11px] font-medium text-rose-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
              >
                {isRtl ? 'پاک‌سازی همه تاریخچه' : 'Clear all history'}
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  );
};
