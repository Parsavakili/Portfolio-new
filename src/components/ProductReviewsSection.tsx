import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageSquareText,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { computeProductRatingSummary } from '../shop/shopLogic';
import type { ShopProduct } from '../shop/shopTypes';
import { useCustomerStore } from '../store/useCustomerStore';
import { useShopStore } from '../store/useShopStore';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300/80 bg-white/85 px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none sm:text-xs dark:border-slate-700/80 dark:bg-[#090F1E] dark:text-slate-100 dark:focus:border-cyan-400';

interface ProductReviewsSectionProps {
  product: ShopProduct;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  product,
}) => {
  const { language, t } = usePortfolioI18n();
  const isFa = language === 'fa';

  const reviewsByProduct = useShopStore((s) => s.reviewsByProduct);
  const ratingSummaries = useShopStore((s) => s.ratingSummaries);
  const reviewsBusy = useShopStore((s) => s.reviewsBusy);
  const loadReviews = useShopStore((s) => s.loadReviews);
  const submitReview = useShopStore((s) => s.submitReview);
  const signedInCustomer = useCustomerStore((s) => s.customer);

  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [authorName, setAuthorName] = useState('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  useEffect(() => {
    void loadReviews(product.id);
    setFormOpen(false);
    setErrorMsg(null);
    setSubmitNotice(null);
  }, [product.id, loadReviews]);

  useEffect(() => {
    if (signedInCustomer?.fullName && !authorName.trim()) {
      setAuthorName(signedInCustomer.fullName);
    }
  }, [signedInCustomer, authorName]);

  const reviews = useMemo(
    () => reviewsByProduct[product.id] ?? [],
    [reviewsByProduct, product.id]
  );

  const summary = useMemo(
    () => ratingSummaries[product.id] ?? computeProductRatingSummary(reviews),
    [ratingSummaries, product.id, reviews]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitNotice(null);

    if (authorName.trim().length < 2) {
      setErrorMsg(
        isFa ? 'لطفاً نام خود را وارد کنید.' : 'Please enter your name (at least 2 characters).'
      );
      return;
    }
    if (comment.trim().length < 5) {
      setErrorMsg(
        isFa
          ? 'لطفاً نظر خود را کامل‌تر بنویسید (حداقل ۵ کاراکتر).'
          : 'Please write a short review (at least 5 characters).'
      );
      return;
    }

    const res = await submitReview(
      {
        productId: product.id,
        rating,
        authorName: authorName.trim(),
        title: title.trim() || undefined,
        comment: comment.trim(),
        orderCode: orderCode.trim() || undefined,
        phone: phone.trim() || undefined,
      },
      isFa
    );

    if (!res.ok) {
      setErrorMsg(
        res.error ??
          (isFa ? 'خطا در ثبت نظر. لطفاً دوباره تلاش کنید.' : 'Failed to submit review.')
      );
      return;
    }

    setAuthorName('');
    setTitle('');
    setComment('');
    setOrderCode('');
    setPhone('');
    setRating(5);
    setFormOpen(false);
    setSubmitNotice(
      res.status === 'approved'
        ? isFa
          ? 'نظر و امتیاز شما با موفقیت ثبت و منتشر شد.'
          : 'Thank you! Your review has been published.'
        : isFa
          ? 'نظر شما ثبت شد و پس از بررسی ادمین نمایش داده می‌شود.'
          : 'Thank you! Your review was submitted and is awaiting moderation.'
    );
  };

  return (
    <section
      id="product-reviews-section"
      data-testid="product-reviews-section"
      className="border-t border-slate-200 px-4 py-5 sm:px-6 sm:py-6 dark:border-slate-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquareText
            className="h-4 w-4 text-cyan-700 dark:text-cyan-400"
            aria-hidden="true"
          />
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            {t.shop.reviewsTitle}
          </h4>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((v) => !v);
            setErrorMsg(null);
          }}
          data-testid="toggle-review-form-btn"
          className="lg-btn--prominent inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold sm:min-h-[36px]"
        >
          <Star className="h-3.5 w-3.5" />
          <span>{t.shop.writeReviewBtn}</span>
        </button>
      </div>

      {/* Rating Summary & Breakdown */}
      <div className="lg-tile--adaptive mt-4 grid gap-4 rounded-2xl p-4 sm:grid-cols-12 sm:items-center">
        <div className="flex items-center gap-3 sm:col-span-5">
          <div className="text-center">
            <p className="typo-telemetry text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {summary.totalCount > 0 ? summary.averageRating.toFixed(1) : '—'}
            </p>
            <div className="mt-1 flex items-center justify-center gap-0.5 text-amber-500">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-3.5 w-3.5 ${
                    summary.totalCount > 0 && star <= Math.round(summary.averageRating)
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300 dark:text-slate-600'
                  }`}
                />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t.shop.reviewsCountLabel(summary.totalCount)}
            </p>
          </div>
        </div>

        <div className="space-y-1.5 sm:col-span-7">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = summary.breakdown[star] ?? 0;
            const pct =
              summary.totalCount > 0 ? Math.round((count / summary.totalCount) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2 text-[11px]">
                <span className="inline-flex w-7 shrink-0 items-center gap-0.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {star}
                  <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-6 shrink-0 text-end font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {submitNotice && (
        <div
          role="status"
          data-testid="review-submit-notice"
          className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{submitNotice}</span>
        </div>
      )}

      {/* Write a Review Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="product-review-form"
          className="lg-tile--adaptive mt-4 space-y-3 rounded-2xl p-4"
        >
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isFa ? 'امتیاز شما به این محصول' : 'Your Rating'}
            </p>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  data-testid={`review-star-${star}`}
                  aria-label={`${star} ${isFa ? 'ستاره' : 'stars'}`}
                  aria-pressed={rating === star}
                  className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white/70 transition-colors hover:border-amber-400 sm:min-h-[36px] sm:min-w-[36px] dark:border-slate-700 dark:bg-slate-900/70"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="review-author"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {isFa ? 'نام شما *' : 'Your Name *'}
              </label>
              <input
                id="review-author"
                data-testid="review-author-input"
                type="text"
                required
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder={isFa ? 'مثلاً سارا کریمی' : 'e.g. Sara Karimi'}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="review-title"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {isFa ? 'تیتر کوتاه (اختیاری)' : 'Review Headline (optional)'}
              </label>
              <input
                id="review-title"
                data-testid="review-title-input"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isFa ? 'مثلاً کیفیت برد و بسته بندی عالی' : 'e.g. Solid CAN transceiver'
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {isFa ? 'متن نظر *' : 'Your Experience *'}
            </label>
            <textarea
              id="review-comment"
              data-testid="review-comment-input"
              rows={3}
              required
              maxLength={1500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isFa
                  ? 'تجربه خود از کیفیت ساخت، دقت و عملکرد این محصول را بنویسید…'
                  : 'Share your experience with build quality, latency, or setup…'
              }
              className={INPUT_CLASS}
            />
          </div>

          {signedInCustomer ? (
            <p className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isFa
                  ? `واردشده با حساب ${signedInCustomer.fullName} — در صورت خرید این کالا، نشان «خریدار تأییدشده» به‌طور خودکار ثبت می‌شود.`
                  : `Signed in as ${signedInCustomer.fullName} — Verified Buyer badge applies automatically if you purchased this item.`}
              </span>
            </p>
          ) : (
            <details className="rounded-xl border border-slate-200/70 bg-white/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-white/[0.02]">
              <summary className="cursor-pointer select-none font-medium text-slate-700 dark:text-slate-300">
                {isFa
                  ? 'ثبت به‌عنوان خریدار تأییدشده (اختیاری — با کد سفارش)'
                  : 'Purchased this item? Enter order code for Verified badge (optional)'}
              </summary>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  dir="ltr"
                  aria-label={isFa ? 'کد سفارش برای نشان خریدار تأییدشده' : 'Order code for verified buyer badge'}
                  value={orderCode}
                  onChange={(e) => setOrderCode(e.target.value)}
                  placeholder={isFa ? 'کد سفارش (مثلاً PV-XXXXXX)' : 'Order Code (e.g. PV-XXXXXX)'}
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
                <input
                  type="tel"
                  dir="ltr"
                  aria-label={isFa ? 'شماره تماس سفارش برای تأیید خریدار' : 'Order phone number for buyer verification'}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={isFa ? '۴ رقم آخر یا شماره تماس سفارش' : 'Phone or last 4 digits'}
                  className={INPUT_CLASS}
                />
              </div>
            </details>
          )}

          {errorMsg && (
            <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="lg-btn--adaptive min-h-[40px] rounded-xl px-3.5 text-xs font-medium"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={reviewsBusy}
              data-testid="review-submit-btn"
              className="lg-btn--prominent inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {reviewsBusy
                  ? isFa
                    ? 'در حال ارسال...'
                    : 'Submitting...'
                  : isFa
                    ? 'ثبت نظر'
                    : 'Submit Review'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Approved Reviews List */}
      <div className="mt-4 space-y-3">
        {reviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300/70 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t.shop.noReviewsYet}
          </p>
        ) : (
          reviews.map((rev) => (
            <article
              key={rev.id}
              data-testid={`product-review-${rev.id}`}
              className="lg-tile--adaptive rounded-2xl p-3.5 sm:p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-950 dark:text-white">
                    {rev.authorName}
                  </span>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      {t.shop.verifiedBuyerBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3 w-3 ${
                          s <= rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                  <time className="font-mono text-[10px] tabular-nums text-slate-400">
                    {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-GB')}
                  </time>
                </div>
              </div>

              {rev.title && (
                <p className="mt-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                  {rev.title}
                </p>
              )}

              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {rev.comment}
              </p>

              {rev.adminReply && (
                <div className="mt-2.5 rounded-xl border-s-2 border-cyan-500/60 bg-cyan-500/10 px-3 py-2 text-[11px]">
                  <p className="font-bold text-cyan-800 dark:text-cyan-300">
                    {t.shop.sellerReplyLabel}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                    {rev.adminReply}
                  </p>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
};
