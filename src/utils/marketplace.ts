/**
 * Pure Marketplace Helpers & Supabase Row Mappers
 * Decoupled from React components for deterministic unit testing.
 */

import type {
  Address,
  CartItem,
  Coupon,
  Order,
  Product,
  ProductCategory,
  ProductReview,
  PromotionalBanner,
  SellerProfile,
  UserProfile,
  WebsiteSettings,
} from '../types';

export const DEFAULT_EVERGREEN_BANNER: PromotionalBanner = {
  id: 'default-evergreen',
  title: "Nepal's Trusted Online Marketplace",
  subtitle: 'Nationwide Delivery Across All 7 Provinces & Secure Payments with eSewa, Khalti, Bank Transfer & Cash on Delivery.',
  badge: 'VERIFIED MARKETPLACE',
  imageUrl: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80',
  targetLink: '/search',
  backgroundColorHex: '#064e3b',
  active: true,
  displayOrder: 1,
};

export const DEFAULT_SETTINGS: WebsiteSettings = {
  siteName: 'HaatBazaar',
  supportPhone: '+977-9806606729',
  supportEmail: 'support@haatbazaar.com.np',
  officeAddress: 'Pokhara, Gandaki, Nepal',
  defaultDeliveryFee: 100,
  freeDeliveryThreshold: 4000,
  currency: 'NPR',
  esewaMerchantCode: '',
  khaltiPublicKey: '',
  bankAccountDetails: {
    bankName: '',
    accountName: '',
    accountNumber: '',
    branch: '',
  },
  enableCod: true,
  enableEsewa: true,
  enableKhalti: true,
  enableBankTransfer: true,
  announcementText: 'Nationwide Delivery Across All 7 Provinces of Nepal | Secure Payments Available',
};

export function isSafeUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(url: string | undefined | null): string {
  return isSafeUrl(url) ? (url as string) : '';
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discountTotal: number;
  grandTotal: number;
}

export function calculateCartTotals(
  cart: Pick<CartItem, 'selectedPrice' | 'quantity'>[],
  defaultDeliveryFee: number,
  freeDeliveryThreshold: number,
  activeCoupon: Coupon | null
): CartTotals {
  const itemCount = cart.reduce((acc, item) => acc + Math.max(0, item.quantity), 0);
  const subtotal = cart.reduce(
    (acc, item) => acc + Math.max(0, item.selectedPrice) * Math.max(0, item.quantity),
    0
  );

  const deliveryFee =
    itemCount === 0 ? 0 : subtotal >= freeDeliveryThreshold ? 0 : Math.max(0, defaultDeliveryFee);

  let discountTotal = 0;
  if (activeCoupon && activeCoupon.isActive && subtotal > 0) {
    const meetsMinimum = !activeCoupon.minPurchaseAmount || subtotal >= activeCoupon.minPurchaseAmount;
    if (meetsMinimum) {
      if (activeCoupon.discountType === 'percentage') {
        const raw = (subtotal * activeCoupon.discountValue) / 100;
        discountTotal = activeCoupon.maxDiscountAmount
          ? Math.min(raw, activeCoupon.maxDiscountAmount)
          : raw;
      } else {
        discountTotal = Math.min(activeCoupon.discountValue, subtotal);
      }
    }
  }

  const grandTotal = Math.max(0, subtotal + deliveryFee - discountTotal);
  return { itemCount, subtotal, deliveryFee, discountTotal, grandTotal };
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message : '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table .* in the schema cache/i.test(message) ||
    /relation .* does not exist/i.test(message)
  );
}

export function extractMissingColumnName(err: unknown, tableName?: string): string | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as { code?: unknown; message?: unknown };
  const message = typeof record.message === 'string' ? record.message : '';
  const code = typeof record.code === 'string' ? record.code : '';
  if (code !== 'PGRST204' && !/could not find the '[^']+' column of '[^']+'/i.test(message)) {
    return null;
  }
  const match = message.match(/could not find the '([^']+)' column of '([^']+)'/i);
  if (!match) return null;
  const [, column, foundTable] = match;
  if (tableName && foundTable.toLowerCase() !== tableName.toLowerCase()) {
    return null;
  }
  return column;
}

export function getRemainingStock(stock: number, existingQty: number): number {
  return Math.max(0, Math.max(0, stock) - Math.max(0, existingQty));
}

export function clampQuantityToStock(requestedQty: number, stock: number): number {
  return Math.max(0, Math.min(Math.max(0, stock), Math.floor(requestedQty)));
}

export function getStockLimitMessage(stock: number, existingQty: number): string {
  if (stock <= 0) {
    return 'This product is currently out of stock.';
  }
  if (existingQty > 0) {
    return `Only ${stock} left in stock (you already have ${existingQty} in your cart).`;
  }
  return `Only ${stock} left in stock.`;
}

export interface SupabaseAuthUserLike {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at?: string;
  updated_at?: string;
  user_metadata?: Record<string, any> | null;
}

export function getAuthDisplayName(authUser: SupabaseAuthUserLike): string {
  const meta = authUser.user_metadata || {};
  const fromFull = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  const fromName = typeof meta.name === 'string' ? meta.name.trim() : '';
  const fromEmail =
    typeof authUser.email === 'string' && authUser.email.includes('@')
      ? authUser.email.split('@')[0].trim()
      : '';
  return fromFull || fromName || fromEmail || 'Customer';
}

export function buildUserFromSession(
  authUser: SupabaseAuthUserLike,
  existingAddresses: Address[] = []
): UserProfile {
  const meta = authUser.user_metadata || {};
  const avatarCandidate =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
      ? meta.picture
      : undefined;
  const now = new Date().toISOString();
  return {
    id: String(authUser.id),
    email: String(authUser.email || ''),
    fullName: getAuthDisplayName(authUser),
    phone: typeof meta.phone === 'string' ? meta.phone : undefined,
    // Always default to least-privileged role until authoritative profiles row confirms role
    role: 'customer',
    avatarUrl: avatarCandidate ? sanitizeImageUrl(avatarCandidate) : undefined,
    emailVerified: Boolean(authUser.email_confirmed_at),
    savedAddresses: existingAddresses,
    createdAt: String(authUser.created_at || now),
    updatedAt: String(authUser.updated_at || now),
    status: 'active',
  };
}

export function mapAddressRow(row: Record<string, any>): Address {
  return {
    id: String(row.id),
    fullName: String(row.full_name || ''),
    phone: String(row.phone || ''),
    street: String(row.street || ''),
    city: String(row.city || ''),
    province: String(row.province || ''),
    postalCode: row.postal_code ? String(row.postal_code) : undefined,
    isDefault: Boolean(row.is_default),
  };
}

export function mapProfileRow(row: Record<string, any>, addresses: Address[] = []): UserProfile {
  const role =
    row.role === 'admin' || row.role === 'seller' || row.role === 'customer'
      ? row.role
      : 'customer';
  return {
    id: String(row.id),
    email: String(row.email || ''),
    fullName: String(row.full_name || ''),
    phone: row.phone ? String(row.phone) : undefined,
    role,
    avatarUrl: row.avatar_url ? sanitizeImageUrl(row.avatar_url) : undefined,
    emailVerified: Boolean(row.email_verified),
    savedAddresses: addresses,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
    status: row.status === 'suspended' ? 'suspended' : 'active',
  };
}

export function mapSellerRow(row: Record<string, any>): SellerProfile {
  const bank = (row.bank_details || {}) as Record<string, any>;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    storeName: String(row.store_name || ''),
    storeSlug: String(row.store_slug || ''),
    description: String(row.description || ''),
    logoUrl: row.logo_url ? sanitizeImageUrl(row.logo_url) : undefined,
    bannerUrl: row.banner_url ? sanitizeImageUrl(row.banner_url) : undefined,
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    panNumber: String(row.pan_number || ''),
    businessRegistrationNumber: row.business_registration_number
      ? String(row.business_registration_number)
      : undefined,
    locationCity: String(row.location_city || ''),
    locationProvince: String(row.location_province || ''),
    bankDetails: {
      bankName: String(bank.bankName || bank.bank_name || ''),
      accountName: String(bank.accountName || bank.account_name || ''),
      accountNumber: String(bank.accountNumber || bank.account_number || ''),
      branch: String(bank.branch || ''),
    },
    status: row.status || 'pending',
    rating: Number(row.rating || 0),
    ratingCount: Number(row.rating_count || 0),
    totalSales: Number(row.total_sales || 0),
    revenue: Number(row.revenue || 0),
    commissionRate: Number(row.commission_rate || 10),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function mapCategoryRow(row: Record<string, any>): ProductCategory {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    slug: String(row.slug || ''),
    description: row.description ? String(row.description) : undefined,
    iconName: String(row.icon_name || 'Boxes'),
    imageUrl: row.image_url ? sanitizeImageUrl(row.image_url) : undefined,
    displayOrder: Number(row.display_order || 0),
    featured: Boolean(row.featured),
  };
}

export function mapProductRow(row: Record<string, any>): Product {
  const images = Array.isArray(row.images)
    ? row.images.map((u) => sanitizeImageUrl(String(u))).filter(Boolean)
    : [];
  const specs = Array.isArray(row.specifications) ? row.specifications : [];
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    sellerStoreName: String(row.seller_store_name || ''),
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    description: String(row.description || ''),
    categoryId: String(row.category_id || ''),
    categoryName: String(row.category_name || 'General'),
    brand: String(row.brand || ''),
    price: Number(row.price || 0),
    discountPrice: row.discount_price != null ? Number(row.discount_price) : undefined,
    images,
    stock: Number(row.stock || 0),
    condition: row.condition === 'Used' ? 'Used' : 'New',
    specifications: specs,
    locationCity: String(row.location_city || ''),
    locationProvince: String(row.location_province || ''),
    isAvailable: Boolean(row.is_available),
    isFeatured: Boolean(row.is_featured),
    isTrending: Boolean(row.is_trending),
    isLatest: Boolean(row.is_latest),
    isBestSeller: Boolean(row.is_best_seller),
    approvalStatus: row.approval_status || 'pending',
    rating: Number(row.rating || 0),
    reviewCount: Number(row.review_count || 0),
    viewsCount: Number(row.views_count || 0),
    salesCount: Number(row.sales_count || 0),
    deliveryTimeDays: row.delivery_time_days != null ? Number(row.delivery_time_days) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function mapBannerRow(row: Record<string, any>): PromotionalBanner {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    imageUrl: sanitizeImageUrl(row.image_url),
    targetLink: isSafeUrl(row.target_link) ? String(row.target_link) : '/search',
    categorySlug: row.category_slug ? String(row.category_slug) : undefined,
    badge: row.badge ? String(row.badge) : undefined,
    backgroundColorHex: row.background_color_hex ? String(row.background_color_hex) : undefined,
    active: Boolean(row.active),
    displayOrder: Number(row.display_order || 0),
  };
}

export function mapCouponRow(row: Record<string, any>): Coupon {
  return {
    id: String(row.id),
    code: String(row.code || '').toUpperCase(),
    discountType: row.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(row.discount_value || 0),
    minPurchaseAmount: row.min_purchase_amount != null ? Number(row.min_purchase_amount) : undefined,
    maxDiscountAmount: row.max_discount_amount != null ? Number(row.max_discount_amount) : undefined,
    expiryDate: String(row.expiry_date || ''),
    isActive: Boolean(row.is_active),
    usageCount: Number(row.usage_count || 0),
    usageLimit: row.usage_limit != null ? Number(row.usage_limit) : undefined,
  };
}

export function mapOrderRow(row: Record<string, any>): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number || ''),
    userId: String(row.user_id || ''),
    customerName: String(row.customer_name || ''),
    customerEmail: String(row.customer_email || ''),
    customerPhone: String(row.customer_phone || ''),
    shippingAddress: (row.shipping_address || {}) as Address,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal || 0),
    deliveryFee: Number(row.delivery_fee || 0),
    discountAmount: Number(row.discount_amount || 0),
    couponCode: row.coupon_code ? String(row.coupon_code) : undefined,
    totalAmount: Number(row.total_amount || 0),
    paymentMethod: row.payment_method || 'cod',
    paymentStatus: row.payment_status || 'pending',
    paymentDetails: row.payment_details || undefined,
    orderStatus: row.order_status || 'pending',
    statusHistory: Array.isArray(row.status_history) ? row.status_history : [],
    sellerIds: Array.isArray(row.seller_ids) ? row.seller_ids : [],
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function mapReviewRow(row: Record<string, any>): ProductReview {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    userId: String(row.user_id),
    userName: String(row.user_name || 'Verified Customer'),
    userAvatar: row.user_avatar ? sanitizeImageUrl(row.user_avatar) : undefined,
    rating: Number(row.rating || 5),
    comment: String(row.comment || ''),
    verifiedPurchase: Boolean(row.verified_purchase),
    sellerReply: row.seller_reply ? String(row.seller_reply) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    status: row.status === 'hidden' ? 'hidden' : 'published',
  };
}

export function mapSettingsRow(row: Record<string, any>): WebsiteSettings {
  const bank = (row.bank_account_details || {}) as Record<string, any>;
  return {
    siteName: String(row.site_name || DEFAULT_SETTINGS.siteName),
    supportPhone: (() => {
      const raw = String(row.support_phone || '').trim();
      return !raw || raw === '+977-1-4268999' ? DEFAULT_SETTINGS.supportPhone : raw;
    })(),
    supportEmail: String(row.support_email || DEFAULT_SETTINGS.supportEmail),
    officeAddress: (() => {
      const raw = String(row.office_address || '').trim();
      return !raw || raw === 'Kathmandu 44600, Nepal' || raw === 'Kathmandu, Nepal'
        ? DEFAULT_SETTINGS.officeAddress
        : raw;
    })(),
    defaultDeliveryFee: Number(row.default_delivery_fee ?? DEFAULT_SETTINGS.defaultDeliveryFee),
    freeDeliveryThreshold: Number(row.free_delivery_threshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold),
    currency: String(row.currency || DEFAULT_SETTINGS.currency),
    esewaMerchantCode: String(row.esewa_merchant_code || ''),
    khaltiPublicKey: String(row.khalti_public_key || ''),
    bankAccountDetails: {
      bankName: String(bank.bankName || bank.bank_name || ''),
      accountName: String(bank.accountName || bank.account_name || ''),
      accountNumber: String(bank.accountNumber || bank.account_number || ''),
      branch: String(bank.branch || ''),
    },
    enableCod: Boolean(row.enable_cod ?? true),
    enableEsewa: Boolean(row.enable_esewa ?? true),
    enableKhalti: Boolean(row.enable_khalti ?? true),
    enableBankTransfer: Boolean(row.enable_bank_transfer ?? true),
    announcementText: row.announcement_text ? String(row.announcement_text) : undefined,
  };
}
