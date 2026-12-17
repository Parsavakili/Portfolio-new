import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  Check,
  Copy,
  FileCode,
  Save,
  X,
} from 'lucide-react';

export interface InlineCanvasDrawerProps {
  isOpen: boolean;
  initialContent: string;
  isRtl: boolean;
  title?: string;
  onClose: () => void;
  onSave?: (updatedContent: string) => void;
}

export const InlineCanvasDrawer: React.FC<InlineCanvasDrawerProps> = ({
  isOpen,
  initialContent,
  isRtl,
  title = 'Interactive Output Canvas',
  onClose,
  onSave,
}) => {
  const [content, setContent] = useState(initialContent);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [saved, setSaved] = useState(false);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleSave = () => {
    onSave?.(content);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(content);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[75] flex items-center justify-end bg-black/60 backdrop-blur-sm"
    >
      <div className="h-full w-full max-w-2xl bg-[#090E17] border-s border-cyan-400/30 flex flex-col shadow-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 bg-slate-950/80">
          <div className="flex items-center gap-2">
            <FileCode className="h-4 w-4 text-cyan-400" />
            <span className="text-xs font-bold text-white truncate max-w-xs">{title}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-white/10 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  activeTab === 'edit' ? 'bg-cyan-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {isRtl ? 'ویرایش' : 'Editor'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  activeTab === 'preview' ? 'bg-cyan-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {isRtl ? 'پیش‌نمایش' : 'Preview'}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 text-xs font-semibold"
            >
              {saved ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
              <span>{saved ? (isRtl ? 'ذخیره شد' : 'Saved') : (isRtl ? 'ذخیره' : 'Save')}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              title={isRtl ? 'کپی متن' : 'Copy content'}
              className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-white/5"
            >
              <Copy className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isRtl ? 'بستن ویرایشگر' : 'Close editor'}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-hidden p-4">
          {activeTab === 'edit' ? (
            <textarea
              aria-label={isRtl ? 'ویرایش محتوا' : 'Edit content'}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="h-full w-full resize-none rounded-xl border border-white/10 bg-slate-950 p-4 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
              placeholder="Edit markdown or code..."
            />
          ) : (
            <div className="h-full w-full overflow-y-auto rounded-xl border border-white/10 bg-slate-950 p-4 text-xs font-sans text-slate-200 whitespace-pre-wrap leading-relaxed">
              {content}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
