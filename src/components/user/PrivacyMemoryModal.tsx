import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  Brain,
  Download,
  EyeOff,
  Shield,
  Trash2,
  X,
} from 'lucide-react';

export interface StoredMemoryFact {
  id: string;
  category: string;
  fact: string;
  createdAt: number;
}

const INITIAL_MEMORIES: StoredMemoryFact[] = [
  {
    id: 'mem-01',
    category: 'Engineering & Language',
    fact: 'Prefers TypeScript with strict types and zero-timeout streaming transports.',
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'mem-02',
    category: 'Domain Focus',
    fact: 'Specializes in operations research, cuOpt linear programming, and Persian RTL typography.',
    createdAt: Date.now() - 86400000 * 5,
  },
];

export interface PrivacyMemoryModalProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
}

export const PrivacyMemoryModal: React.FC<PrivacyMemoryModalProps> = ({
  isOpen,
  isRtl,
  onClose,
}) => {
  const [memories, setMemories] = useState<StoredMemoryFact[]>(INITIAL_MEMORIES);
  const [optOutModelTraining, setOptOutModelTraining] = useState(true);
  const [incognitoMode, setIncognitoMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    setNotice(isRtl ? 'حافظه مورد نظر با موفقیت حذف شد.' : 'Memory item deleted.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handleClearAllMemories = () => {
    setMemories([]);
    setNotice(isRtl ? 'تمام حافظه‌های ذخیره شده پاک شدند.' : 'All stored memories cleared.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handleExportData = () => {
    const payload = {
      exportDate: new Date().toISOString(),
      user: 'parsa.vakili84@gmail.com',
      memories,
      optOutModelTraining,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parsa_assistant_personal_data_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(isRtl ? 'داده‌های شخصی شما دانلود گردید.' : 'Personal data package exported.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'حریم خصوصی، عدم آموزش مدل و حافظه بلندمدت' : 'Privacy, Opt-Out & AI Long-Term Memory'}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-xl rounded-3xl border border-cyan-400/30 bg-[#0B1220] shadow-2xl shadow-cyan-950/40 text-slate-100 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-500/20 text-purple-300 border border-purple-400/40">
              <Brain className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isRtl ? 'حریم خصوصی، عدم آموزش مدل و حافظه بلندمدت' : 'Privacy, Opt-Out & AI Long-Term Memory'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isRtl ? 'مدیریت داده‌های ذخیره‌شده و حفظ حاکمیت اطلاعات شما' : 'Inspect or delete personalized facts remembered by your assistant'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن تنظیمات حریم خصوصی' : 'Close privacy settings'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {notice && (
          <div className="bg-emerald-950/80 border-b border-emerald-500/30 px-5 py-2 text-xs font-semibold text-emerald-300">
            {notice}
          </div>
        )}

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Privacy Toggles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/50 p-4">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <span>{isRtl ? 'عدم استفاده از گفتگوها برای آموزش مدل‌ها' : 'Zero Model Training Opt-Out'}</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {isRtl ? 'مکالمات شما تحت هیچ شرایطی به شرکت‌های هوش مصنوعی ارائه نمی‌شود.' : 'Your chats are never used to train or fine-tune public LLMs.'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label={isRtl ? 'فعال‌سازی عدم استفاده از گفتگوها برای آموزش مدل' : 'Opt out of model training'}
                checked={optOutModelTraining}
                onChange={(e) => setOptOutModelTraining(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/50 p-4">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-cyan-400" />
                  <span>{isRtl ? 'چت ناشناس و موقت (Incognito / Temporary)' : 'Temporary / Incognito Chat Mode'}</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {isRtl ? 'پس از بستن چت، گفتگوها فوراً از کش مرورگر حذف می‌شوند.' : 'Chats are kept purely in volatile memory and deleted on close.'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label={isRtl ? 'فعال‌سازی حالت گفتگوی موقت و ناشناس' : 'Enable temporary incognito chat'}
                checked={incognitoMode}
                onChange={(e) => setIncognitoMode(e.target.checked)}
                className="h-4 w-4 rounded accent-cyan-500"
              />
            </div>
          </div>

          {/* Long-Term Memories Inspector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Brain className="h-4 w-4 text-purple-400" />
                <span>{isRtl ? 'حافظه‌های یادگرفته‌شده از شما' : 'Remembered Facts & Preferences'}</span>
              </h4>
              {memories.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllMemories}
                  className="text-[10px] text-rose-400 hover:text-rose-300 font-semibold"
                >
                  {isRtl ? 'پاک‌کردن همه' : 'Clear All'}
                </button>
              )}
            </div>

            {memories.length === 0 ? (
              <div className="rounded-xl border border-white/5 bg-slate-950/40 p-4 text-center text-xs text-slate-500">
                {isRtl ? 'هیچ حافظه‌ای ذخیره نشده است.' : 'No long-term memories recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2">
                {memories.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-slate-950/70 p-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[9px] font-mono text-cyan-300 uppercase">
                        {m.category}
                      </span>
                      <p className="text-slate-200 text-[11px] leading-relaxed">{m.fact}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteMemory(m.id)}
                      className="text-slate-500 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Export Personal Data */}
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-white">{isRtl ? 'دریافت خروجی داده‌های شخصی' : 'Export All Personal Data'}</div>
              <div className="text-[10px] text-slate-400">
                {isRtl ? 'شامل تاریخچه چت‌ها، حافظه و تنظیمات در قالب JSON' : 'Download copy of your memories, configs, and chat data'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isRtl ? 'دانلود JSON' : 'Export JSON'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
