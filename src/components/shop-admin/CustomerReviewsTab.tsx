import React from 'react';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { ShopProductReview, ShopReviewStatus } from '../../shop/shopTypes';
import { SHOP_ADMIN_INPUT_CLASS } from './productEditorConstants';
import type { ShopAdminController } from './useShopAdminController';

interface CustomerReviewsTabProps {
  isFa: boolean;
  ctrl: ShopAdminController;
}

export const CustomerReviewsTab: React.FC<CustomerReviewsTabProps> = ({
  isFa,
  ctrl,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 gap-2 sm:grid-cols-2">
          <select
            aria-label={isFa ? 'فیلتر وضعیت دیدگاه‌ها' : 'Filter reviews by status'}
            value={ctrl.reviewStatusFilter}
            onChange={(e) =>
              ctrl.setReviewStatusFilter(e.target.value as 'all' | ShopReviewStatus)
            }
            className="lg-select py-2 text-base sm:text-xs"
          >
            <option value="all">{isFa ? 'همه وضعیت‌ها' : 'All Review Statuses'}</option>
            <option value="pending">{isFa ? 'در انتظار تأیید' : 'Pending Moderation'}</option>
            <option value="approved">{isFa ? 'تأییدشده' : 'Approved'}</option>
            <option value="rejected">{isFa ? 'ردشده' : 'Rejected'}</option>
          </select>

          <select
            aria-label={
              isFa ? 'فیلتر دیدگاه‌ها بر اساس محصول' : 'Filter reviews by product'
            }
            value={ctrl.reviewProductFilter}
            onChange={(e) => ctrl.setReviewProductFilter(e.target.value)}
            className="lg-select py-2 text-base sm:text-xs"
          >
            <option value="all">{isFa ? 'همه محصولات' : 'All Products'}</option>
            {ctrl.products.map((p) => (
              <option key={p.id} value={p.id}>
                {isFa ? p.titleFa : p.titleEn}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            ctrl.setShowAddReview((v) => !v);
            if (!ctrl.newRevProductId && ctrl.products[0]) {
              ctrl.setNewRevProductId(ctrl.products[0].id);
            }
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isFa ? 'افزودن نظر تأییدشده' : 'Add Verified Review'}</span>
        </button>
      </div>

      {ctrl.showAddReview && (
        <form
          onSubmit={ctrl.handleCreateAdminReview}
          className="space-y-3 rounded-xl border border-cyan-500/35 bg-[#050914] p-3.5"
        >
          <div className="grid gap-2.5 sm:grid-cols-3">
            <select
              aria-label={isFa ? 'محصول برای دیدگاه جدید' : 'Product for new review'}
              value={ctrl.newRevProductId || ctrl.products[0]?.id || ''}
              onChange={(e) => ctrl.setNewRevProductId(e.target.value)}
              className="lg-select py-2 text-base sm:text-xs"
            >
              {ctrl.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {isFa ? p.titleFa : p.titleEn}
                </option>
              ))}
            </select>
            <input
              aria-label={
                isFa ? 'نام مشتری نویسنده دیدگاه' : 'Review author customer name'
              }
              type="text"
              required
              value={ctrl.newRevAuthor}
              onChange={(e) => ctrl.setNewRevAuthor(e.target.value)}
              placeholder={isFa ? 'نام مشتری *' : 'Customer Name *'}
              className={SHOP_ADMIN_INPUT_CLASS}
            />
            <select
              aria-label={isFa ? 'امتیاز دیدگاه جدید' : 'New review rating'}
              value={ctrl.newRevRating}
              onChange={(e) => ctrl.setNewRevRating(Number(e.target.value))}
              className="lg-select py-2 text-base sm:text-xs"
            >
              {[5, 4, 3, 2, 1].map((s) => (
                <option key={s} value={s}>
                  {s} ★
                </option>
              ))}
            </select>
          </div>
          <input
            aria-label={isFa ? 'عنوان دیدگاه مشتری' : 'Customer review headline'}
            type="text"
            value={ctrl.newRevTitle}
            onChange={(e) => ctrl.setNewRevTitle(e.target.value)}
            placeholder={isFa ? 'تیتر نظر (اختیاری)' : 'Headline (optional)'}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
          <textarea
            aria-label={isFa ? 'متن دیدگاه مشتری' : 'Customer review text'}
            rows={2}
            required
            value={ctrl.newRevComment}
            onChange={(e) => ctrl.setNewRevComment(e.target.value)}
            placeholder={isFa ? 'متن نظر مشتری *' : 'Review text *'}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={ctrl.newRevVerified}
                onChange={(e) => ctrl.setNewRevVerified(e.target.checked)}
                className="h-4 w-4 accent-[#10B981]"
              />
              <span>{isFa ? 'نشان خریدار تأییدشده' : 'Mark as Verified Purchase'}</span>
            </label>
            <button
              type="submit"
              disabled={ctrl.adminReviewsBusy || ctrl.products.length === 0}
              className="min-h-[38px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] hover:bg-cyan-300 disabled:opacity-50"
            >
              {isFa ? 'ثبت و انتشار' : 'Publish Review'}
            </button>
          </div>
        </form>
      )}

      {ctrl.filteredAdminReviews.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-6 text-center text-xs text-slate-400">
          {isFa
            ? 'نظری با فیلتر انتخاب‌شده یافت نشد.'
            : 'No customer reviews match this filter yet.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {ctrl.filteredAdminReviews.map((rev: ShopProductReview) => {
            const matchedProd = ctrl.products.find((p) => p.id === rev.productId);
            const replyValue =
              ctrl.replyDrafts[rev.id] !== undefined
                ? ctrl.replyDrafts[rev.id]
                : (rev.adminReply ?? '');
            return (
              <div
                key={rev.id}
                data-testid={`admin-review-row-${rev.id}`}
                className="space-y-2.5 rounded-xl border border-slate-800 bg-[#050914] p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {rev.authorName}
                      </span>
                      <span className="font-mono text-[11px] text-amber-300">
                        {'★'.repeat(rev.rating)}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          {isFa ? 'خریدار' : 'Verified'}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          rev.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : rev.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {rev.status === 'approved'
                          ? isFa
                            ? 'منتشرشده'
                            : 'Approved'
                          : rev.status === 'rejected'
                            ? isFa
                              ? 'ردشده'
                              : 'Rejected'
                            : isFa
                              ? 'در انتظار'
                              : 'Pending'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-cyan-400">
                      {matchedProd
                        ? isFa
                          ? matchedProd.titleFa
                          : matchedProd.titleEn
                        : rev.productId}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={ctrl.adminReviewsBusy}
                        onClick={() =>
                          void ctrl.moderateReview(rev.id, { status: 'approved' })
                        }
                        className="min-h-[34px] rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        {isFa ? 'تأیید و انتشار' : 'Approve'}
                      </button>
                    )}
                    {rev.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={ctrl.adminReviewsBusy}
                        onClick={() =>
                          void ctrl.moderateReview(rev.id, { status: 'rejected' })
                        }
                        className="min-h-[34px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                      >
                        {isFa ? 'رد کردن' : 'Reject'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={ctrl.adminReviewsBusy}
                      onClick={() => void ctrl.deleteReview(rev.id)}
                      aria-label={isFa ? 'حذف نظر' : 'Delete review'}
                      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {rev.title && (
                  <p className="text-xs font-semibold text-slate-100">{rev.title}</p>
                )}
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                  {rev.comment}
                </p>

                <div className="flex gap-2 border-t border-slate-800/80 pt-2">
                  <input
                    aria-label={isFa ? 'پاسخ مدیر به دیدگاه' : 'Admin reply to review'}
                    type="text"
                    value={replyValue}
                    onChange={(e) =>
                      ctrl.setReplyDrafts((prev) => ({
                        ...prev,
                        [rev.id]: e.target.value,
                      }))
                    }
                    placeholder={
                      isFa ? 'پاسخ فروشنده (نمایش عمومی)...' : 'Public seller reply...'
                    }
                    className={SHOP_ADMIN_INPUT_CLASS}
                  />
                  <button
                    type="button"
                    disabled={ctrl.adminReviewsBusy}
                    onClick={() =>
                      void ctrl
                        .moderateReview(rev.id, {
                          adminReply: replyValue.trim(),
                        })
                        .then((ok) => {
                          if (ok) {
                            ctrl.showToast(isFa ? 'پاسخ ذخیره شد.' : 'Reply saved.');
                          }
                        })
                    }
                    className="min-h-[38px] shrink-0 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    {isFa ? 'ثبت پاسخ' : 'Save Reply'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
