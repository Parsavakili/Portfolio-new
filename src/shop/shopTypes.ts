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
  variants: ShopProductVariant[];
  isPublic: boolean;
  featured: boolean;
  sortOrder: number;
  updatedAt?: string;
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
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paymentSubmittedAt?: string;
  receiptImageDataUrl?: string;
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
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paymentSubmittedAt?: string;
  receiptImageDataUrl?: string;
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

