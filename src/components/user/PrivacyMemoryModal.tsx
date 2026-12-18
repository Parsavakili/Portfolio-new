import React, { useState } from 'react';
import { Download, KeyRound, RotateCcw, Shield, Trash2, X } from 'lucide-react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import { triggerBrowserFileDownload } from '../../utils/chatDataExport';

export interface PrivacyMemoryModalProps {
  isOpen: boolean;
  isRtl: boolean;
  isAuthenticated: boolean;
  messageCount: number;
  savedSessionCount: number;
  hasByokKey: boolean;
  byokProviderLabel?: string;
  onExportCurrentChatJson: () => string;
  onClearCurrentChat: () => void;
  onClearAllHistory?: () => void;
  onClearByokKey: () => void;
  onResetToolPrefs: () => void;
  onClose: () => void;
}

export const PrivacyMemoryModal: React.FC<PrivacyMemoryModalProps> = ({
  isOpen,
  isRtl,
  isAuthenticated,
  messageCount,
  savedSessionCount,
  hasByokKey,
  byokProviderLabel,
  onExportCurrentChatJson,
  onClearCurrentChat,
  onClearAllHistory,
  onClearByokKey,
  onResetToolPrefs,
  onClose,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const flashNotice = (fa: string, en: string) => {
    setNotice(isRtl ? fa : en);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleExportChat = () => {
    const json = onExportCurrentChatJson();
    triggerBrowserFileDownload(
      json,
      `chat-export-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json;charset=utf-8'
    );
    flashNotice('فایل JSON گفتگوی فعلی دانلود شد.', 'Current conversation exported as JSON.');
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'حریم خصوصی و داده‌های محلی' : 'Local Privacy & Data Controls'}
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="magma-popover flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl text-[#EAEAEE]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isRtl ? 'حریم خصوصی و داده‌های محلی' : 'Local Privacy & Data Controls'}
              </h3>
              <p className="text-[11px] text-[#9C9CAA]">
                {isRtl
                  ? 'مدیریت واقعی گفتگوهای مرورگر، کلید BYOK و تنظیمات'
                  : 'Manage real browser-local chat history, BYOK key, and tool settings'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن' : 'Close'}
            className="magma-key-indented inline-flex h-7 w-7 items-center justify-center rounded-full"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {notice && (
          <div className="border-b border-emerald-500/30 bg-emerald-950/75 px-5 py-2 text-xs font-semibold text-emerald-300">
            {notice}
          </div>
        )}

        <div className="space-y-2.5 overflow-y-auto p-4 text-xs">
          <div className="magma-surface-sunken flex items-center justify-between gap-3 rounded-xl p-3">
            <div className="min-w-0">
              <p className="font-semibold text-[#F4F4F7]">
                {isRtl ? 'خروجی گفتگوی فعلی (JSON)' : 'Export Current Conversation'}
              </p>
              <p className="text-[10.5px] text-[#8E8E9E]">
                {isRtl
                  ? `${messageCount} پیام در گفتگوی فعلی`
                  : `${messageCount} messages in active chat`}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportChat}
              className="magma-pill-3d inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
            >
              <Download className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>{isRtl ? 'دانلود JSON' : 'Export JSON'}</span>
            </button>
          </div>

          <div className="magma-surface-sunken flex items-center justify-between gap-3 rounded-xl p-3">
            <div className="min-w-0">
              <p className="font-semibold text-[#F4F4F7]">
                {isRtl ? 'پاک کردن گفتگوی فعلی' : 'Clear Active Conversation'}
              </p>
              <p className="text-[10.5px] text-[#8E8E9E]">
                {isRtl
                  ? 'حذف پیام‌های گفتگوی باز فعلی از صفحه و حافظه'
                  : 'Remove messages from the active conversation thread'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClearCurrentChat();
                flashNotice('گفتگوی فعلی پاک شد.', 'Active conversation cleared.');
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isRtl ? 'پاک کردن' : 'Clear'}</span>
            </button>
          </div>

          {isAuthenticated && onClearAllHistory && (
            <div className="magma-surface-sunken flex items-center justify-between gap-3 rounded-xl p-3">
              <div className="min-w-0">
                <p className="font-semibold text-[#F4F4F7]">
                  {isRtl ? 'حذف کل تاریخچه گفتگوهای مرورگر' : 'Clear All Saved Chat History'}
                </p>
                <p className="text-[10.5px] text-[#8E8E9E]">
                  {isRtl
                    ? `${savedSessionCount} گفتگو در حافظه محلی مرورگر`
                    : `${savedSessionCount} saved sessions in browser storage`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearAllHistory();
                  flashNotice('تمام تاریخچه گفتگوها حذف شد.', 'All saved chat sessions cleared.');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isRtl ? 'حذف همه' : 'Delete All'}</span>
              </button>
            </div>
          )}

          {hasByokKey && (
            <div className="magma-surface-sunken flex items-center justify-between gap-3 rounded-xl p-3">
              <div className="min-w-0">
                <p className="font-semibold text-[#F4F4F7]">
                  {isRtl ? 'حذف کلید شخصی BYOK مرورگر' : 'Wipe Browser BYOK Key'}
                </p>
                <p className="text-[10.5px] text-[#8E8E9E]">
                  {byokProviderLabel || 'BYOK'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearByokKey();
                  flashNotice('کلید شخصی BYOK از مرورگر پاک شد.', 'Browser BYOK key removed.');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{isRtl ? 'حذف کلید' : 'Wipe Key'}</span>
              </button>
            </div>
          )}

          <div className="magma-surface-sunken flex items-center justify-between gap-3 rounded-xl p-3">
            <div className="min-w-0">
              <p className="font-semibold text-[#F4F4F7]">
                {isRtl ? 'بازگردانی تنظیمات ابزارها به پیش‌فرض تمیز' : 'Reset Tool Preferences'}
              </p>
              <p className="text-[10.5px] text-[#8E8E9E]">
                {isRtl
                  ? 'حالت سریع، خاموش کردن ابزارهای جانبی (بدون حذف گفتگو یا BYOK)'
                  : 'Restore fast direct defaults without deleting chats or BYOK keys'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onResetToolPrefs();
                flashNotice('تنظیمات ابزارها به پیش‌فرض تمیز برگشت.', 'Tool preferences reset to clean defaults.');
              }}
              className="magma-pill-3d inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>{isRtl ? 'بازنشانی' : 'Reset'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
