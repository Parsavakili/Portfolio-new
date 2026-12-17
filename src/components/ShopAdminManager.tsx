import React from 'react';
import {
  Check,
  Download,
  MessageSquareText,
  Package,
  PackagePlus,
  Trash2,
} from 'lucide-react';
import { CustomerReviewsTab } from './shop-admin/CustomerReviewsTab';
import { ProductEditorForm } from './shop-admin/ProductEditorForm';
import { ProductsCatalogTab } from './shop-admin/ProductsCatalogTab';
import { useShopAdminController } from './shop-admin/useShopAdminController';

interface ShopAdminManagerProps {
  isFa: boolean;
}

export const ShopAdminManager: React.FC<ShopAdminManagerProps> = ({ isFa }) => {
  const ctrl = useShopAdminController(isFa);

  if (ctrl.editing) {
    return <ProductEditorForm isFa={isFa} ctrl={ctrl} />;
  }

  return (
    <div className="space-y-4">
      {/* Sub-Tabs Switcher: Products vs Customer Reviews */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => ctrl.setSubTab('products')}
            data-testid="shop-admin-subtab-products"
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              ctrl.subTab === 'products'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>
              {isFa
                ? `محصولات (${ctrl.products.length})`
                : `Products (${ctrl.products.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => ctrl.setSubTab('reviews')}
            data-testid="shop-admin-subtab-reviews"
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              ctrl.subTab === 'reviews'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>{isFa ? 'نظرات مشتریان' : 'Customer Reviews'}</span>
            {ctrl.pendingReviewsCount > 0 && (
              <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#02040a]">
                {ctrl.pendingReviewsCount}
              </span>
            )}
          </button>
        </div>

        {ctrl.subTab === 'products' && (
          <div className="flex flex-wrap items-center gap-2">
            {ctrl.filteredProducts.length > 0 && (
              <button
                type="button"
                onClick={ctrl.handleExportProductsCsv}
                data-testid="admin-export-products-csv-btn"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isFa ? 'خروجی CSV' : 'CSV'}</span>
              </button>
            )}
            {ctrl.products.length > 0 &&
              (ctrl.confirmReset ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await ctrl.resetDefaultProducts();
                      ctrl.setConfirmReset(false);
                    }}
                    className="min-h-[38px] rounded-xl border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100"
                  >
                    {isFa ? 'تأیید پاک‌سازی' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => ctrl.setConfirmReset(false)}
                    className="min-h-[38px] rounded-xl border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300"
                  >
                    {isFa ? 'انصراف' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => ctrl.setConfirmReset(true)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-300 hover:border-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isFa ? 'خالی کردن فروشگاه' : 'Clear Store'}</span>
                </button>
              ))}

            <button
              type="button"
              onClick={ctrl.startNew}
              data-testid="admin-add-product-btn"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-[#02040a] hover:bg-cyan-300"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>{isFa ? 'افزودن محصول جدید' : 'Add Product'}</span>
            </button>
          </div>
        )}
      </div>

      {ctrl.adminError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {ctrl.adminError}
        </div>
      )}

      {ctrl.notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{ctrl.notice}</span>
        </div>
      )}

      {ctrl.subTab === 'products' ? (
        <ProductsCatalogTab isFa={isFa} ctrl={ctrl} />
      ) : (
        <CustomerReviewsTab isFa={isFa} ctrl={ctrl} />
      )}
    </div>
  );
};
