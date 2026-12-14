import type { BlueprintKind } from '../data/portfolio';

export const SHOP_CATEGORIES = [
  'All',
  'can-automotive',
  'pcb-modules',
  'robotics-kits',
  'software-licenses',
] as const;

export type ShopCategory = (typeof SHOP_CATEGORIES)[number];
export type ProductCategoryId = Exclude<ShopCategory, 'All'>;

export type ShopCurrency = 'TOMAN' | 'USD';

export type ShippingMethod = 'post' | 'express' | 'pickup';
export type PaymentMethod = 'card_to_card' | 'cod' | 'invoice';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'submitted' | 'verified' | 'cod';

export interface OrderMessage {
  id: string;
  sender: 'customer' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface ShopProductVariant {
  id: string;
  labelEn: string;
  labelFa: string;
  priceDeltaToman: number;
  priceDeltaUsd: number;
}

export interface ShopProduct {
  id: string;
  sku: string;
  category: ProductCategoryId;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  specsEn: string[];
  specsFa: string[];
  tags: string[];
  priceToman: number;
  priceUsd: number;
  compareAtToman?: number;
  compareAtUsd?: number;
  stockCount: number;
  leadTimeEn: string;
  leadTimeFa: string;
  warrantyEn: string;
  warrantyFa: string;
  imageUrl: string;
  galleryUrls: string[];
  blueprint: BlueprintKind;
  badgeEn?: string;
  badgeFa?: string;
  allowReviews?: boolean;
  variants: ShopProductVariant[];
  isPublic: boolean;
  featured: boolean;
  sortOrder: number;
  updatedAt?: string;
}

export type ShopReviewStatus = 'pending' | 'approved' | 'rejected';

export interface ShopProductReview {
  id: string;
  productId: string;
  customerId?: string;
  rating: number;
  authorName: string;
  title?: string;
  comment: string;
  verifiedPurchase?: boolean;
  adminReply?: string;
  repliedAt?: string | null;
  status?: ShopReviewStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  totalCount: number;
  breakdown: { 1: number; 2: number; 3: number; 4: number; 5: number };
}

export interface CartItem {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface CheckoutFormInput {
  customerName: string;
  phone: string;
  email: string;
  emailVerificationToken?: string;
  couponCode?: string;
  city: string;
  postalCode: string;
  address: string;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  notes: string;
}

export interface ShopOrderItem {
  productId: string;
  sku: string;
  titleEn: string;
  titleFa: string;
  variantId?: string;
  variantLabelEn?: string;
  variantLabelFa?: string;
  quantity: number;
  unitPriceToman: number;
  unitPriceUsd: number;
}

export type OrderEmailDeliveryKind =
  | 'confirmation'
  | 'payment_proof'
  | 'status'
  | 'invoice'
  | 'reply';

export interface OrderEmailDelivery {
  status: 'sent' | 'failed';
  kind: OrderEmailDeliveryKind;
  channel: 'gmail' | 'smtp' | 'resend' | null;
  errorCode: string | null;
  errorDetail: string | null;
  updatedAt: string;
}

export interface ShopOrder {
  id: string;
  orderCode: string;
  customerId?: string;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paymentSubmittedAt?: string;
  receiptImageDataUrl?: string;
  trackingCode?: string;
  couponCode?: string;
  discountToman?: number;
  discountUsd?: number;
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  currency: ShopCurrency;
  items: ShopOrderItem[];
  subtotalToman: number;
  shippingToman: number;
  totalToman: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  customerName: string;
  phone: string;
  email: string;
  city: string;
  postalCode: string;
  address: string;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  notes: string;
  adminNote: string;
  messages?: OrderMessage[];
  emailDelivery?: OrderEmailDelivery;
  createdAt: string;
  updatedAt: string;
}

export interface TrackedOrderSummary {
  orderCode: string;
  customerId?: string;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paymentSubmittedAt?: string;
  receiptImageDataUrl?: string;
  trackingCode?: string;
  couponCode?: string;
  discountToman?: number;
  discountUsd?: number;
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  currency: ShopCurrency;
  items: ShopOrderItem[];
  subtotalToman: number;
  shippingToman: number;
  totalToman: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  customerName: string;
  city: string;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  adminNote: string;
  messages?: OrderMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ShopPaymentInstructions {
  bankName: string;
  cardHolder: string;
  cardNumber: string;
  iban: string;
  paymentLink: string;
}

export interface ShopCustomerProfile {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  city: string;
  postalCode: string;
  address: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface AdminCustomerSummary {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  city: string;
  isActive: boolean;
  orderCount: number;
  totalSpentToman: number;
  totalSpentUsd: number;
  createdAt: string;
  lastLoginAt?: string | null;
}

export type ShopCouponDiscountType = 'percent' | 'fixed_toman' | 'fixed_usd';

export interface ShopCoupon {
  id: string;
  code: string;
  descriptionEn: string;
  descriptionFa: string;
  discountType: ShopCouponDiscountType;
  discountValue: number;
  minSubtotalToman: number;
  minSubtotalUsd: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouponValidationResult {
  valid: boolean;
  code: string;
  discountToman: number;
  discountUsd: number;
  coupon?: ShopCoupon;
  reason?:
    | 'not_found'
    | 'inactive'
    | 'expired'
    | 'usage_limit'
    | 'min_subtotal'
    | 'empty_cart';
  messageEn?: string;
  messageFa?: string;
}

export interface ShopAdminAnalytics {
  totalRevenueToman: number;
  totalRevenueUsd: number;
  verifiedRevenueToman: number;
  verifiedRevenueUsd: number;
  totalOrders: number;
  activeOrders: number;
  pendingPaymentOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  statusBreakdown: Record<OrderStatus, number>;
  topProducts: Array<{
    productId: string;
    sku: string;
    titleEn: string;
    titleFa: string;
    unitsSold: number;
    revenueToman: number;
    revenueUsd: number;
  }>;
  lowStockProducts: ShopProduct[];
  outOfStockProducts: ShopProduct[];
  totalCustomers: number;
  verifiedCustomers: number;
  approvedReviewsCount: number;
  pendingReviewsCount: number;
}

