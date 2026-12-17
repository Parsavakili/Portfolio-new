import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit2,
  FileCode,
  GitBranch,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Zap,
} from 'lucide-react';
import { FeedbackModal } from './FeedbackModal';

export interface MessageActionToolbarProps {
  messageId: string;
  text: string;
  role: 'user' | 'assistant';
  isRtl: boolean;
  versionCount?: number;
  currentVersionIndex?: number;
  tokensSaved?: number;
  isDeterministic?: boolean;
  crawledPagesCount?: number;
  onCopy: () => void;
  onRegenerate?: () => void;
  onEdit?: () => void;
  onBranch?: () => void;
  onOpenCanvas?: () => void;
  onVersionChange?: (idx: number) => void;
}

export const MessageActionToolbar: React.FC<MessageActionToolbarProps> = ({
  messageId,
  text,
  role,
  isRtl,
  versionCount = 1,
  currentVersionIndex = 0,
  tokensSaved = 0,
  isDeterministic = false,
  crawledPagesCount,
  onCopy,
  onRegenerate,
  onEdit,
  onBranch,
  onOpenCanvas,
  onVersionChange,
}) => {
  const [copied, setCopied] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<'up' | 'down'>('up');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const handleCopyClick = () => {
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportText = (format: 'md' | 'txt' | 'json') => {
    let content = text;
    let mime = 'text/markdown';
    if (format === 'json') {
      content = JSON.stringify({ messageId, role, text, timestamp: Date.now() }, null, 2);
      mime = 'application/json';
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parsa_message_${messageId.slice(0, 6)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  return (
    <div className="mt-1.5 flex flex-wrap items-center justify-start gap-1.5 px-1 text-[10px] text-[#8E8E9E] opacity-70 transition-opacity hover:opacity-100 focus-within:opacity-100 sm:opacity-55 sm:group-hover/msg:opacity-100">
      {/* Left: Provenance and 0-Token Badges */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {isDeterministic && (
          <span
            data-testid="deterministic-badge"
            className="magma-eco-badge magma-mono inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          >
            <Zap className="h-3 w-3 text-[#22C55E]" />
            <span>⚡ Handled locally (0 tokens)</span>
          </span>
        )}

        {crawledPagesCount !== undefined && crawledPagesCount > 0 && (
          <span className="magma-mono inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#121218] px-1.5 py-0.5 text-[10px] text-[#C8C8D4]">
            <span>Crawled {crawledPagesCount} pages • 84% tokens saved</span>
          </span>
        )}

        {tokensSaved > 0 && (
          <span className="magma-mono inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#121218] px-1.5 py-0.5 text-[10px] text-[#B8B8C6]">
            <span>Saved ~{tokensSaved.toLocaleString()} tokens</span>
          </span>
        )}

        {versionCount > 1 && onVersionChange && (
          <div className="magma-mono inline-flex items-center gap-1 text-[10px] bg-[#101016] border border-white/10 rounded-md px-1.5 py-0.5">
            <button
              type="button"
              disabled={currentVersionIndex <= 0}
              onClick={() => onVersionChange(currentVersionIndex - 1)}
              className="hover:text-white disabled:opacity-30"
            >
              &lt;
            </button>
            <span>
              {currentVersionIndex + 1}/{versionCount}
            </span>
            <button
              type="button"
              disabled={currentVersionIndex >= versionCount - 1}
              onClick={() => onVersionChange(currentVersionIndex + 1)}
              className="hover:text-white disabled:opacity-30"
            >
              &gt;
            </button>
          </div>
        )}
      </div>

      {/* Right: Actions (Copy, Feedback, Edit, Canvas, Export) */}
      <div className="flex items-center gap-1">
        {/* Copy Button */}
        <button
          type="button"
          onClick={handleCopyClick}
          aria-label={isRtl ? 'کپی متن پیام' : 'Copy message text'}
          title={isRtl ? 'کپی' : 'Copy'}
          className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#F4F4F7] transition-colors"
        >
          {copied ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
        </button>

        {/* Edit Sent Message (User only) */}
        {role === 'user' && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            title={isRtl ? 'ویرایش پیام' : 'Edit message'}
            className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#F4F4F7] transition-colors"
          >
            <Edit2 className="h-3 w-3" />
          </button>
        )}

        {/* Regenerate (Assistant only) */}
        {role === 'assistant' && onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            title={isRtl ? 'تولید مجدد پاسخ' : 'Regenerate response'}
            className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#F4F4F7] transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        )}

        {/* Open in Editable Canvas */}
        {role === 'assistant' && onOpenCanvas && (
          <button
            type="button"
            onClick={onOpenCanvas}
            title={isRtl ? 'باز کردن در بوم ویرایش' : 'Open in Canvas'}
            className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#FF5A36] transition-colors"
          >
            <FileCode className="h-3 w-3" />
          </button>
        )}

        {/* Branch Conversation */}
        {onBranch && (
          <button
            type="button"
            onClick={onBranch}
            title={isRtl ? 'شاخه جدید گفتگو' : 'Branch conversation'}
            className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#F4F4F7] transition-colors"
          >
            <GitBranch className="h-3 w-3" />
          </button>
        )}

        {/* Thumbs Up / Down (Assistant only) */}
        {role === 'assistant' && (
          <>
            <button
              type="button"
              onClick={() => {
                setFeedbackRating('up');
                setFeedbackOpen(true);
              }}
              title={isRtl ? 'پاسخ مفید بود' : 'Good response'}
              className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#22C55E] transition-colors"
            >
              <ThumbsUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFeedbackRating('down');
                setFeedbackOpen(true);
              }}
              title={isRtl ? 'پاسخ نیاز به بهبود دارد' : 'Bad response'}
              className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#FF5A36] transition-colors"
            >
              <ThumbsDown className="h-3 w-3" />
            </button>
          </>
        )}

        {/* Export dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportMenuOpen(!exportMenuOpen)}
            title={isRtl ? 'دانلود یا اشتراک' : 'Export message'}
            className="rounded-md p-1 hover:bg-white/[0.08] hover:text-[#F4F4F7] transition-colors"
          >
            <Download className="h-3 w-3" />
          </button>
          {exportMenuOpen && (
            <div className="magma-popover absolute bottom-full end-0 mb-1.5 z-30 w-36 max-w-[calc(100vw-1.5rem)] rounded-xl p-1 space-y-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => handleExportText('md')}
                className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-white/[0.07] text-[#EAEAEE]"
              >
                Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => handleExportText('txt')}
                className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-white/[0.07] text-[#EAEAEE]"
              >
                Plain Text (.txt)
              </button>
              <button
                type="button"
                onClick={() => handleExportText('json')}
                className="w-full text-start px-2.5 py-1.5 rounded-lg hover:bg-white/[0.07] text-[#EAEAEE]"
              >
                JSON Object (.json)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Modal */}
      <FeedbackModal
        isOpen={feedbackOpen}
        isRtl={isRtl}
        messageId={messageId}
        initialRating={feedbackRating}
        onClose={() => setFeedbackOpen(false)}
      />
    </div>
  );
};
