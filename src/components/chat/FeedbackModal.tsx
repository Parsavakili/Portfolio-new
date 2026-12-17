import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import { CheckCircle2, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { feedbackStore } from '../../services/feedback/feedbackStore';

export interface FeedbackModalProps {
  isOpen: boolean;
  isRtl: boolean;
  messageId: string;
  initialRating: 'up' | 'down';
  onClose: () => void;
  onSubmitSuccess?: () => void;
}

const UPVOTE_TAGS_EN = ['Accurate & Fact-Checked', 'Great Code Quality', 'Helpful Citations', 'Fast Response', 'Clear Step-by-Step'];
const UPVOTE_TAGS_FA = ['دقیق و مستند', 'کیفیت عالی کد', 'ارجاعات مفید', 'پاسخ سریع', 'گام‌به‌گام و واضح'];

const DOWNVOTE_TAGS_EN = ['Hallucination / Inaccurate', 'Code Bug / Failed Syntax', 'Too Verbose', 'Ignored Instruction', 'Language Flaw'];
const DOWNVOTE_TAGS_FA = ['توهم یا عدم صحت', 'خطا در کد یا سینتکس', 'بسیار طولانی', 'نادیده‌گرفتن دستور', 'اشکال در زبان/ترجمه'];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  isRtl,
  messageId,
  initialRating,
  onClose,
  onSubmitSuccess,
}) => {
  const [rating, setRating] = useState<'up' | 'down'>(initialRating);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const tags =
    rating === 'up'
      ? isRtl ? UPVOTE_TAGS_FA : UPVOTE_TAGS_EN
      : isRtl ? DOWNVOTE_TAGS_FA : DOWNVOTE_TAGS_EN;

  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    feedbackStore.submitFeedback(messageId, rating, selectedTags, comment);
    setSubmitted(true);
    setTimeout(() => {
      onSubmitSuccess?.();
      onClose();
    }, 1200);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'ثبت بازخورد درباره کیفیت پاسخ' : 'Response Feedback & Quality Vote'}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-cyan-400/30 bg-[#0B1220] p-5 shadow-2xl text-slate-100 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            {rating === 'up' ? (
              <ThumbsUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <ThumbsDown className="h-4 w-4 text-rose-400" />
            )}
            <h3 className="text-xs font-bold text-white">
              {isRtl ? 'ثبت بازخورد درباره کیفیت پاسخ' : 'Response Feedback & Quality Vote'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن بازخورد' : 'Close feedback'}
            className="rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <div className="text-xs font-bold text-white">
              {isRtl ? 'سپاس! بازخورد شما با موفقیت ثبت شد.' : 'Thank you! Your feedback has been recorded.'}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRating('up')}
                aria-pressed={rating === 'up'}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold ${
                  rating === 'up'
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>{isRtl ? 'مفید و عالی' : 'Helpful'}</span>
              </button>
              <button
                type="button"
                onClick={() => setRating('down')}
                aria-pressed={rating === 'down'}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold ${
                  rating === 'down'
                    ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                <span>{isRtl ? 'دارای اشکال' : 'Needs Improvement'}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] text-slate-400 font-semibold block">
                {isRtl ? 'دلیل یا برچسب‌ها را انتخاب کنید:' : 'Select quick tags:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const isSel = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      aria-pressed={isSel}
                      className={`rounded-lg px-2.5 py-1 text-[11px] border transition-colors ${
                        isSel
                          ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 font-semibold'
                          : 'border-white/10 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                aria-label={isRtl ? 'توضیحات اختیاری بازخورد' : 'Optional feedback comment'}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={isRtl ? 'توضیحات اختیاری درباره تجربه شما...' : 'Optional comment on how we can improve this answer...'}
                className="w-full rounded-xl border border-white/10 bg-slate-950 p-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/10 px-3 py-1.5 text-slate-400 hover:text-white"
              >
                {isRtl ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-cyan-600 hover:bg-cyan-500 font-semibold text-white px-4 py-1.5"
              >
                {isRtl ? 'ارسال بازخورد' : 'Submit Feedback'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
