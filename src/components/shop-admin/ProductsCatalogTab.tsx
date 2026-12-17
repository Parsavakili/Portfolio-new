import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  SHOP_CATEGORY_LABELS,
  computeDiscountPercent,
  formatShopPrice,
} from '../../shop/shopLogic';
import type { ProductCategoryId } from '../../shop/shopTypes';
import { SHOP_ADMIN_INPUT_CLASS } from './productEditorConstants';
import type {
  ShopAdminController,
  ShopProductStatusFilter,
} from './useShopAdminController';

interface ProductsCatalogTabProps {
  isFa: boolean;
  ctrl: ShopAdminController;
}

export const ProductsCatalogTab: React.FC<ProductsCatalogTabProps> = ({
  isFa,
  ctrl,
}) => {
  return (
    <div className="space-y-3">
      {/* Fast Filter Toolbar */}
      {ctrl.products.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              aria-label={isFa ? 'جستجوی محصولات' : 'Search products'}
              type="search"
              value={ctrl.searchQuery}
              onChange={(e) => ctrl.setSearchQuery(e.target.value)}
              placeholder={
                isFa ? 'جستجو در نام، SKU یا برچسب...' : 'Search title, SKU or tag...'
              }
              className={`${SHOP_ADMIN_INPUT_CLASS} ps-8`}
            />
          </div>
          <select
            aria-label={
              isFa ? 'فیلتر دسته‌بندی محصولات' : 'Filter products by category'
            }
            value={ctrl.categoryFilter}
            onChange={(e) =>
              ctrl.setCategoryFilter(e.target.value as 'all' | ProductCategoryId)
            }
            className="lg-select py-2 text-base sm:col-span-3 sm:text-xs"
          >
            <option value="all">{isFa ? 'همه دسته‌ها' : 'All Categories'}</option>
            {(
              [
                'can-automotive',
                'pcb-modules',
                'robotics-kits',
                'software-licenses',
              ] as ProductCategoryId[]
            ).map((cat) => (
              <option key={cat} value={cat}>
                {SHOP_CATEGORY_LABELS[isFa ? 'fa' : 'en'][cat]}
              </option>
            ))}
          </select>
          <select
            aria-label={isFa ? 'فیلتر وضعیت محصولات' : 'Filter products by status'}
            value={ctrl.statusFilter}
            onChange={(e) =>
              ctrl.setStatusFilter(e.target.value as ShopProductStatusFilter)
            }
            className="lg-select py-2 text-base sm:col-span-3 sm:text-xs"
          >
            <option value="all">{isFa ? 'همه وضعیت‌ها' : 'All Statuses'}</option>
            <option value="public">{isFa ? 'منتشرشده' : 'Public'}</option>
            <option value="hidden">{isFa ? 'مخفی' : 'Hidden'}</option>
            <option value="low-stock">{isFa ? 'موجودی کم (≤۳)' : 'Low Stock (≤3)'}</option>
            <option value="out-of-stock">{isFa ? 'ناموجود (۰)' : 'Out of Stock'}</option>
          </select>
        </div>
      )}

      {/* Multi-Select Batch Actions Bar */}
      {ctrl.selectedIds.length > 0 && (
        <div
          data-testid="admin-products-batch-bar"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/45 bg-cyan-500/10 px-3.5 py-2.5 text-xs"
        >
          <span className="font-bold text-cyan-200">
            {isFa
              ? `${ctrl.selectedIds.length} محصول انتخاب شده`
              : `${ctrl.selectedIds.length} selected`}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={ctrl.productsBusy}
              onClick={() => void ctrl.handleBatchAction('publish')}
              className="min-h-[34px] rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              {isFa ? 'انتشار' : 'Publish'}
            </button>
            <button
              type="button"
              disabled={ctrl.productsBusy}
              onClick={() => void ctrl.handleBatchAction('hide')}
              className="min-h-[34px] rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              {isFa ? 'مخفی‌سازی' : 'Hide'}
            </button>
            <button
              type="button"
              disabled={ctrl.productsBusy}
              onClick={() => void ctrl.handleBatchAction('stock_add', 5)}
              className="min-h-[34px] rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              {isFa ? '+۵ موجودی' : '+5 Stock'}
            </button>
            {ctrl.confirmBatchDelete ? (
              <button
                type="button"
                disabled={ctrl.productsBusy}
                onClick={() => void ctrl.handleBatchAction('delete')}
                className="min-h-[34px] rounded-lg border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-bold text-rose-100"
              >
                {isFa ? 'تأیید حذف گروهی' : 'Confirm Delete'}
              </button>
            ) : (
              <button
                type="button"
                disabled={ctrl.productsBusy}
                onClick={() => ctrl.setConfirmBatchDelete(true)}
                className="min-h-[34px] rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                {isFa ? 'حذف گروهی' : 'Delete'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                ctrl.setSelectedIds([]);
                ctrl.setConfirmBatchDelete(false);
              }}
              className="min-h-[34px] rounded-lg border border-slate-700 px-2 text-[11px] text-slate-300 hover:text-white"
            >
              {isFa ? 'لغو' : 'Clear'}
            </button>
          </div>
        </div>
      )}

      {ctrl.products.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-6 text-center">
          <p className="text-xs font-semibold text-slate-200">
            {isFa
              ? 'فروشگاه در حال حاضر خالی است.'
              : 'Your store catalog is currently empty.'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {isFa
              ? 'برای افزودن محصول مستقل با آپلود عکس یا ایمپورت پروژه، دکمه «افزودن محصول جدید» را بزنید.'
              : 'Click "Add Product" to create a standalone product with photos or prefill from a project.'}
          </p>
        </div>
      ) : ctrl.filteredProducts.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-5 text-center text-xs text-slate-400">
          {isFa
            ? 'محصولی با این فیلتر پیدا نشد.'
            : 'No products match the active filter.'}
        </div>
      ) : (
        <div className="space-y-2">
          {ctrl.filteredProducts.map((p, rowIdx) => {
            const disc = computeDiscountPercent(p.priceToman, p.compareAtToman);
            const photoCount = Math.max(p.galleryUrls.length, p.imageUrl ? 1 : 0);
            const isSelected = ctrl.selectedIds.includes(p.id);
            return (
              <div
                key={p.id}
                data-testid={`admin-product-row-${p.id}`}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[#050914] p-3 ${
                  isSelected ? 'border-cyan-500/70' : 'border-slate-800'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => ctrl.toggleSelectProduct(p.id)}
                    aria-label={`Select ${p.titleEn}`}
                    className="h-4 w-4 shrink-0 accent-cyan-500"
                  />
                  <div className="flex shrink-0 flex-col gap-0.5">
                    <button
                      type="button"
                      disabled={ctrl.productsBusy || rowIdx === 0}
                      onClick={() => void ctrl.handleMoveProductOrder(rowIdx, -1)}
                      aria-label={isFa ? 'انتقال به بالا' : 'Move up'}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-white disabled:opacity-25"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        ctrl.productsBusy || rowIdx === ctrl.filteredProducts.length - 1
                      }
                      onClick={() => void ctrl.handleMoveProductOrder(rowIdx, 1)}
                      aria-label={isFa ? 'انتقال به پایین' : 'Move down'}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-white disabled:opacity-25"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="relative shrink-0">
                    <img
                      src={p.imageUrl}
                      alt={isFa ? p.titleFa : p.titleEn}
                      className="h-14 w-16 rounded-lg border border-slate-800 object-cover"
                    />
                    {photoCount > 1 && (
                      <span className="absolute bottom-0.5 end-0.5 rounded bg-black/75 px-1 font-mono text-[9px] text-white">
                        {photoCount}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] text-cyan-400">
                        {p.sku}
                      </span>
                      {p.featured && (
                        <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          ★ {isFa ? 'ویژه' : 'Featured'}
                        </span>
                      )}
                      {disc > 0 && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          -{disc}%
                        </span>
                      )}
                      {!p.isPublic && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300">
                          <EyeOff className="h-3 w-3" />
                          {isFa ? 'مخفی' : 'Hidden'}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-bold text-white">
                      {isFa ? p.titleFa : p.titleEn}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-400">
                      {formatShopPrice(
                        p.priceToman,
                        p.priceUsd,
                        'TOMAN',
                        isFa ? 'fa' : 'en'
                      )}{' '}
                      · {formatShopPrice(p.priceToman, p.priceUsd, 'USD', 'en')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {ctrl.confirmDeleteId === p.id ? (
                    <>
                      <button
                        type="button"
                        disabled={ctrl.productsBusy}
                        onClick={async () => {
                          await ctrl.deleteProduct(p.id);
                          ctrl.setConfirmDeleteId(null);
                        }}
                        className="min-h-[36px] whitespace-nowrap rounded-lg border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
                      >
                        {isFa ? 'تأیید حذف' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => ctrl.setConfirmDeleteId(null)}
                        className="min-h-[36px] rounded-lg border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300 hover:text-white"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                    </>
                  ) : (
                    <>
                      {/* Inline Stock Stepper */}
                      <div
                        dir="ltr"
                        className="inline-flex h-9 items-center rounded-lg border border-slate-700 bg-slate-950"
                        title={isFa ? 'تنظیم سریع موجودی' : 'Quick stock adjuster'}
                      >
                        <button
                          type="button"
                          disabled={ctrl.productsBusy || p.stockCount <= 0}
                          onClick={() =>
                            void ctrl.saveProduct({
                              ...p,
                              stockCount: Math.max(0, p.stockCount - 1),
                            })
                          }
                          aria-label="Decrease stock"
                          className="inline-flex h-full w-8 items-center justify-center text-slate-300 hover:text-white disabled:opacity-30"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[2.1rem] text-center font-mono text-[11px] font-bold tabular-nums text-slate-200">
                          {p.stockCount}
                        </span>
                        <button
                          type="button"
                          disabled={ctrl.productsBusy}
                          onClick={() =>
                            void ctrl.saveProduct({
                              ...p,
                              stockCount: p.stockCount + 1,
                            })
                          }
                          aria-label="Increase stock"
                          className="inline-flex h-full w-8 items-center justify-center text-slate-300 hover:text-white disabled:opacity-30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={ctrl.productsBusy}
                        onClick={() =>
                          void ctrl.saveProduct({ ...p, featured: !p.featured })
                        }
                        title={isFa ? 'تغییر وضعیت ویژه' : 'Toggle Featured'}
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 ${
                          p.featured
                            ? 'text-amber-300'
                            : 'text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${p.featured ? 'fill-amber-300' : ''}`}
                        />
                      </button>

                      <button
                        type="button"
                        disabled={ctrl.productsBusy}
                        onClick={() =>
                          void ctrl.saveProduct({ ...p, isPublic: !p.isPublic })
                        }
                        title={
                          p.isPublic
                            ? isFa
                              ? 'مخفی کردن'
                              : 'Hide'
                            : isFa
                              ? 'نمایش'
                              : 'Show'
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                      >
                        {p.isPublic ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => ctrl.duplicateProduct(p)}
                        title={isFa ? 'کپی محصول' : 'Duplicate'}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => ctrl.startEdit(p)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={ctrl.productsBusy}
                        onClick={() => ctrl.setConfirmDeleteId(p.id)}
                        aria-label={isFa ? 'حذف محصول' : 'Delete product'}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
