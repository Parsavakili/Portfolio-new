import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Lock,
  MessageSquare,
  Reply,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { BlogCommentNode } from '../blog/blogTypes';
import { buildCommentTree } from '../blog/cloudMedia';
import { useBlogStore } from '../store/useBlogStore';
import { useCustomerStore } from '../store/useCustomerStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

interface BlogDiscussionSectionProps {
  postId: string;
  allowComments: boolean;
  isFa: boolean;
  onRequestAuth: (tab: 'login' | 'register') => void;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300/80 bg-white/85 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100';

export const BlogDiscussionSection: React.FC<BlogDiscussionSectionProps> = ({
  postId,
  allowComments,
  isFa,
  onRequestAuth,
}) => {
  const customer = useCustomerStore((s) => s.customer);
  const customerToken = useCustomerStore((s) => s.token);
  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);

  const commentsByPost = useBlogStore((s) => s.commentsByPost);
  const loadingComments = useBlogStore((s) => s.loadingComments);
  const loadPostComments = useBlogStore((s) => s.loadPostComments);
  const submitMemberComment = useBlogStore((s) => s.submitMemberComment);
  const submitAdminReply = useBlogStore((s) => s.submitAdminReply);

  const [commentBody, setCommentBody] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    authorName: string;
  } | null>(null);
  const [postAsAdmin, setPostAsAdmin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    void loadPostComments(postId, customerToken);
  }, [postId, customerToken, loadPostComments]);

  const rawComments = commentsByPost[postId] ?? [];
  const tree = useMemo(() => buildCommentTree(rawComments), [rawComments]);
  const approvedCount = useMemo(
    () => rawComments.filter((c) => c.status === 'approved').length,
    [rawComments]
  );

  const canPostAsMember = Boolean(
    customer && customerToken && customer.emailVerified && customer.isActive
  );
  const canPost = canPostAsMember || isAdmin;
  const effectiveAdminMode = isAdmin && (postAsAdmin || !canPostAsMember);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (trimmed.length < 2) return;
    setSubmitting(true);
    setFeedback(null);

    if (effectiveAdminMode) {
      const res = await submitAdminReply({
        postId,
        body: trimmed,
        parentId: replyingTo?.id ?? null,
        autoApproveParent: true,
      });
      setSubmitting(false);
      if (!res.ok) {
        setFeedback({
          tone: 'err',
          text: res.error ?? (isFa ? 'ارسال پاسخ انجام نشد.' : 'Could not post reply.'),
        });
        return;
      }
      setCommentBody('');
      setReplyingTo(null);
      setFeedback({
        tone: 'ok',
        text: isFa
          ? 'پاسخت همین الان منتشر شد.'
          : 'Your reply is live now.',
      });
      return;
    }

    if (!canPostAsMember || !customerToken) {
      setSubmitting(false);
      onRequestAuth('register');
      return;
    }

    const res = await submitMemberComment({
      postId,
      body: trimmed,
      parentId: replyingTo?.id ?? null,
      customerToken,
      isFa,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFeedback({
        tone: 'err',
        text: res.error ?? (isFa ? 'ارسال پیام انجام نشد.' : 'Could not submit comment.'),
      });
      return;
    }
    setCommentBody('');
    setReplyingTo(null);
    setFeedback({
      tone: 'ok',
      text: isFa
        ? 'مرسی از پیامت! بعد از یه بررسی کوتاه همین‌جا منتشر می‌شه.'
        : 'Thanks for sharing! Your message will appear here after a quick review.',
    });
  };

  const renderNode = (node: BlogCommentNode) => {
    const isAuthorAdmin = node.authorRole === 'admin';
    const isPending = node.status === 'pending';
    const canReplyHere = allowComments && node.status === 'approved';

    return (
      <div
        key={node.id}
        data-testid={`blog-comment-${node.id}`}
        className={
          node.depth > 0
            ? 'mt-3 border-s-2 border-slate-200 ps-3.5 sm:ms-4 sm:ps-4 dark:border-slate-700/80'
            : ''
        }
      >
        <div
          className={`rounded-2xl border p-4 ${
            isAuthorAdmin
              ? 'border-cyan-500/35 bg-cyan-500/8 dark:border-cyan-400/30 dark:bg-cyan-500/10'
              : isPending
                ? 'border-amber-500/40 bg-amber-500/8 dark:border-amber-400/35 dark:bg-amber-500/10'
                : 'border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-slate-900/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-950 dark:text-white">
                {node.authorName}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              {isAuthorAdmin ? (
                <span className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{isFa ? 'نویسنده' : 'Author'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{isFa ? 'عضو وبلاگ' : 'Member'}</span>
                </span>
              )}
              {isPending && (
                <>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {isFa ? 'در صف بررسی' : 'Under review'}
                    </span>
                  </span>
                </>
              )}
            </div>

            <time className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {new Date(node.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-GB', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </time>
          </div>

          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            {node.body}
          </p>

          {canReplyHere && (
            <div className="mt-3 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!canPost) {
                    onRequestAuth('login');
                    return;
                  }
                  setReplyingTo({ id: node.id, authorName: node.authorName });
                  setFeedback(null);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <Reply className="h-3.5 w-3.5" />
                <span>{isFa ? 'پاسخ در گفتگو' : 'Reply'}</span>
              </button>
            </div>
          )}
        </div>

        {node.replies.length > 0 && (
          <div className="space-y-3">
            {node.replies.map((child) => renderNode(child))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label={isFa ? 'بخش نظرات و گفت‌وگو' : 'Discussion & Comments'}
      data-testid="blog-discussion-section"
      className="mt-10 border-t border-slate-200/80 pt-8 dark:border-white/10"
    >
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="typo-display flex items-center gap-2 text-lg font-extrabold text-slate-950 dark:text-white">
            <MessageSquare className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>{isFa ? 'گپ‌وگفت و دیدگاه‌ها' : 'Comments & Chat'}</span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {isFa
              ? 'خوشحال می‌شم نظرت رو بشنوم! می‌تونی با بقیه هم گپ بزنی و هر پیامی بعد از یه بررسی کوتاه اینجا منتشر می‌شه.'
              : 'I’d love to hear what you think! Chat with other readers too—comments appear shortly after a quick review.'}
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {isFa ? `${approvedCount} دیدگاه` : `${approvedCount} comments`}
        </span>
      </div>

      {/* Composer OR Membership Gate */}
      {!allowComments ? (
        <div className="mb-6 rounded-2xl border border-slate-200/80 bg-slate-100/70 p-4 text-xs text-slate-600 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-400">
          {isFa
            ? 'بخش ارسال نظر برای این مطلب بسته است.'
            : 'Comments are closed for this post.'}
        </div>
      ) : !canPost ? (
        <div
          data-testid="blog-auth-gate"
          className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-5 dark:border-emerald-400/25 dark:bg-emerald-500/10"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {isFa
                    ? 'بیا تو گپ‌وگفت همراهمون شو!'
                    : 'Join the conversation!'}
                </span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isFa
                  ? 'کافیه یه لحظه با ایمیلت وارد شی یا عضو بشی تا بتونی نظرت رو بنویسی و با بقیه گپ بزنی.'
                  : 'Sign in or create a quick account with your email to share your thoughts and reply to others.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="blog-gate-login-btn"
                onClick={() => onRequestAuth('login')}
                className="lg-btn--adaptive inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
              >
                <span>{isFa ? 'ورود' : 'Sign In'}</span>
              </button>
              <button
                type="button"
                data-testid="blog-gate-register-btn"
                onClick={() => onRequestAuth('register')}
                className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{isFa ? 'عضویت سریع' : 'Join Now'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          data-testid="blog-comment-form"
          className="mb-7 space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {effectiveAdminMode
                ? isFa
                  ? 'ارسال پاسخ به عنوان نویسنده (انتشار فوری)'
                  : 'Replying as Author (published immediately)'
                : isFa
                  ? `سلام ${customer?.fullName}، خوش اومدی!`
                  : `Hi ${customer?.fullName}, glad you're here!`}
            </span>
            {isAdmin && canPostAsMember && (
              <button
                type="button"
                onClick={() => setPostAsAdmin((v) => !v)}
                className="text-xs font-semibold text-cyan-700 underline dark:text-cyan-300"
              >
                {postAsAdmin
                  ? isFa
                    ? 'ارسال به عنوان عضو'
                    : 'Switch to Member'
                  : isFa
                    ? 'پاسخ به عنوان نویسنده'
                    : 'Reply as Author'}
              </button>
            )}
          </div>

          {replyingTo && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-900 dark:text-cyan-200">
              <span>
                {isFa
                  ? `در حال پاسخ به ${replyingTo.authorName}`
                  : `Replying to ${replyingTo.authorName}`}
              </span>
              <button
                type="button"
                aria-label={isFa ? 'لغو پاسخ' : 'Cancel reply'}
                onClick={() => setReplyingTo(null)}
                className="rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <label htmlFor="blog-comment-textarea" className="sr-only">
            {isFa ? 'متن دیدگاه یا پاسخ' : 'Comment or reply text'}
          </label>
          <textarea
            id="blog-comment-textarea"
            rows={3}
            required
            maxLength={2000}
            data-testid="blog-comment-textarea"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder={
              replyingTo
                ? isFa
                  ? `پاسخ خود به ${replyingTo.authorName} را بنویسید...`
                  : `Write your reply to ${replyingTo.authorName}...`
                : isFa
                  ? 'دیدگاه، سؤال یا نظر خود را درباره این مطلب بنویسید...'
                  : 'Share your thoughts or start a conversation...'
            }
            className={INPUT_CLASS}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {effectiveAdminMode
                ? isFa
                  ? 'پاسخ نویسنده همین الان نمایش داده می‌شه.'
                  : 'Author replies appear right away.'
                : isFa
                  ? 'پیامت بعد از یه بررسی کوتاه همین‌جا منتشر می‌شه.'
                  : 'Your message appears here after a quick review.'}
            </span>
            <button
              type="submit"
              disabled={submitting || commentBody.trim().length < 2}
              data-testid="blog-comment-submit"
              className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {submitting
                  ? isFa
                    ? 'در حال ارسال...'
                    : 'Sending...'
                  : replyingTo
                    ? isFa
                      ? 'ارسال پاسخ'
                      : 'Post Reply'
                    : isFa
                      ? 'ارسال پیام'
                      : 'Post Comment'}
              </span>
            </button>
          </div>

          {feedback && (
            <p
              data-testid="blog-comment-feedback"
              className={`rounded-xl border px-3 py-2 text-xs ${
                feedback.tone === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </form>
      )}

      {/* Threaded Comments List */}
      {loadingComments && rawComments.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {isFa ? 'در حال بارگذاری گفت‌وگوها...' : 'Loading discussion...'}
        </p>
      ) : tree.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300/80 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {isFa
            ? 'هنوز کسی چیزی ننوشته — اولین نفری باش که سر صحبت رو باز می‌کنه!'
            : 'No comments yet—be the first to say hi and start the conversation!'}
        </div>
      ) : (
        <div className="space-y-4">{tree.map((node) => renderNode(node))}</div>
      )}
    </section>
  );
};
