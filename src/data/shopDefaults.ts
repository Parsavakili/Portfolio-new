import type { ShopProduct } from '../shop/shopTypes';

/**
 * The public storefront starts intentionally empty so only projects and
 * hardware products explicitly added via the Admin console appear for sale.
 */
export const DEFAULT_SHOP_PRODUCTS: ShopProduct[] = [];
