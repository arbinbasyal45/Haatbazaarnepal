import type { CartItem, Order, OrderItem, OrderStatus, SellerProfile, SellerSubOrder } from '../types';

export const PLATFORM_COMMISSION_RATE = 0.1; // 10% platform commission per sale

export function roundCurrency(value: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.round((safe + Number.EPSILON) * 100) / 100;
}

export interface CommissionBreakdown {
  itemSubtotal: number;
  commissionRate: number;
  commissionAmount: number;
  sellerPayoutAmount: number;
}

export function calculateCommissionBreakdown(
  itemSubtotal: number,
  commissionRate: number = PLATFORM_COMMISSION_RATE
): CommissionBreakdown {
  const safeSubtotal = roundCurrency(Math.max(0, itemSubtotal));
  const safeRate = Math.max(0, Math.min(1, Number.isFinite(commissionRate) ? commissionRate : PLATFORM_COMMISSION_RATE));
  const commissionAmount = roundCurrency(safeSubtotal * safeRate);
  const sellerPayoutAmount = roundCurrency(safeSubtotal - commissionAmount);
  return {
    itemSubtotal: safeSubtotal,
    commissionRate: safeRate,
    commissionAmount,
    sellerPayoutAmount,
  };
}

export function buildOrderItemsWithCommission(
  cart: Pick<CartItem, 'productId' | 'product' | 'selectedPrice' | 'quantity'>[],
  commissionRate: number = PLATFORM_COMMISSION_RATE
): OrderItem[] {
  return cart.map((item) => {
    const subtotal = roundCurrency(Math.max(0, item.selectedPrice) * Math.max(0, item.quantity));
    const breakdown = calculateCommissionBreakdown(subtotal, commissionRate);
    return {
      productId: item.productId,
      title: item.product.title,
      image: item.product.images[0] || '',
      price: item.selectedPrice,
      quantity: item.quantity,
      sellerId: item.product.sellerId,
      sellerStoreName: item.product.sellerStoreName,
      itemSubtotal: breakdown.itemSubtotal,
      commissionRate: breakdown.commissionRate,
      commissionAmount: breakdown.commissionAmount,
      sellerPayoutAmount: breakdown.sellerPayoutAmount,
    };
  });
}

export function buildSellerSubOrders(
  items: OrderItem[],
  initialShippingStatus: OrderStatus = 'pending',
  commissionRate: number = PLATFORM_COMMISSION_RATE
): SellerSubOrder[] {
  const bySeller = new Map<string, OrderItem[]>();
  for (const item of items) {
    const key = item.sellerId || 'unknown';
    const existing = bySeller.get(key) || [];
    existing.push(item);
    bySeller.set(key, existing);
  }

  const subOrders: SellerSubOrder[] = [];
  for (const [sellerId, sellerItems] of bySeller.entries()) {
    const allItemsHaveSnapshot = sellerItems.every(
      (i) =>
        i.itemSubtotal != null &&
        i.commissionRate != null &&
        i.commissionAmount != null &&
        i.sellerPayoutAmount != null
    );

    let itemSubtotal: number;
    let effectiveRate: number;
    let commissionAmount: number;
    let sellerPayoutAmount: number;

    if (allItemsHaveSnapshot) {
      itemSubtotal = roundCurrency(
        sellerItems.reduce((sum, i) => sum + Math.max(0, i.itemSubtotal ?? 0), 0)
      );
      commissionAmount = roundCurrency(
        sellerItems.reduce((sum, i) => sum + Math.max(0, i.commissionAmount ?? 0), 0)
      );
      sellerPayoutAmount = roundCurrency(
        sellerItems.reduce((sum, i) => sum + Math.max(0, i.sellerPayoutAmount ?? 0), 0)
      );
      effectiveRate = sellerItems[0]?.commissionRate ?? commissionRate;
    } else {
      const rawSubtotal = sellerItems.reduce((sum, i) => {
        const lineSub = i.itemSubtotal != null ? i.itemSubtotal : i.price * i.quantity;
        return sum + Math.max(0, lineSub);
      }, 0);
      const breakdown = calculateCommissionBreakdown(rawSubtotal, commissionRate);
      itemSubtotal = breakdown.itemSubtotal;
      effectiveRate = breakdown.commissionRate;
      commissionAmount = breakdown.commissionAmount;
      sellerPayoutAmount = breakdown.sellerPayoutAmount;
    }

    subOrders.push({
      id: `sub-${sellerId}`,
      sellerId,
      sellerStoreName: sellerItems[0]?.sellerStoreName || 'Seller Store',
      items: sellerItems,
      itemSubtotal,
      commissionRate: effectiveRate,
      commissionAmount,
      sellerPayoutAmount,
      shippingStatus: initialShippingStatus,
      payoutStatus: 'unpaid',
    });
  }
  return subOrders;
}

export interface OrderItemDbRow {
  order_id: string;
  seller_id: string;
  product_id: string | null;
  title: string;
  quantity: number;
  unit_price: number;
  item_subtotal: number;
  commission_rate: number;
  commission_amount: number;
  seller_payout_amount: number;
  shipping_status: string;
  payout_status: 'unpaid';
}

export function buildOrderItemRows(
  orderId: string,
  items: OrderItem[],
  initialShippingStatus: OrderStatus = 'pending'
): OrderItemDbRow[] {
  return items.map((item) => {
    const subtotal = roundCurrency(
      item.itemSubtotal != null ? Math.max(0, item.itemSubtotal) : Math.max(0, item.price) * Math.max(0, item.quantity)
    );
    const rate =
      item.commissionRate != null && Number.isFinite(item.commissionRate)
        ? Math.max(0, Math.min(1, item.commissionRate))
        : PLATFORM_COMMISSION_RATE;
    const commissionAmount =
      item.commissionAmount != null
        ? roundCurrency(Math.max(0, item.commissionAmount))
        : roundCurrency(subtotal * rate);
    const sellerPayoutAmount =
      item.sellerPayoutAmount != null
        ? roundCurrency(Math.max(0, item.sellerPayoutAmount))
        : roundCurrency(subtotal - commissionAmount);

    return {
      order_id: orderId,
      seller_id: item.sellerId,
      product_id: item.productId || null,
      title: item.title,
      quantity: Math.max(1, Math.floor(item.quantity)),
      unit_price: roundCurrency(Math.max(0, item.price)),
      item_subtotal: subtotal,
      commission_rate: rate,
      commission_amount: commissionAmount,
      seller_payout_amount: sellerPayoutAmount,
      shipping_status: initialShippingStatus,
      payout_status: 'unpaid',
    };
  });
}

/**
 * Returns persisted seller sub-orders for an order, preserving snapshotted commission
 * values untouched so later commission rate edits never rewrite historical orders.
 * Falls back to deriving from order.items only for legacy orders without sub-order snapshots.
 */
export function getOrderSellerSubOrders(order: Order): SellerSubOrder[] {
  const stored = order.paymentDetails?.sellerSubOrders;
  if (Array.isArray(stored) && stored.length > 0) {
    return stored.map((sub) => {
      const effectiveShipping =
        sub.shippingStatus ||
        (order.paymentDetails?.fulfillmentStatus as OrderStatus | undefined) ||
        order.orderStatus;
      return {
        ...sub,
        shippingStatus: effectiveShipping,
        payoutStatus: sub.payoutStatus === 'paid' ? 'paid' : 'unpaid',
      };
    });
  }

  const fallbackStatus =
    (order.paymentDetails?.fulfillmentStatus as OrderStatus | undefined) || order.orderStatus;
  return buildSellerSubOrders(order.items || [], fallbackStatus, PLATFORM_COMMISSION_RATE);
}

export interface SellerSubOrderEntry {
  orderId: string;
  orderNumber: string;
  orderCreatedAt: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: Order['shippingAddress'];
  paymentMethod: Order['paymentMethod'];
  paymentStatus: Order['paymentStatus'];
  subOrder: SellerSubOrder;
}

export function getSellerSubOrderEntries(orders: Order[], sellerId: string): SellerSubOrderEntry[] {
  if (!sellerId) return [];
  const entries: SellerSubOrderEntry[] = [];
  for (const order of orders) {
    const subs = getOrderSellerSubOrders(order);
    const mine = subs.find((s) => s.sellerId === sellerId);
    if (!mine) continue;
    entries.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderCreatedAt: order.createdAt,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      shippingAddress: order.shippingAddress,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subOrder: mine,
    });
  }
  return entries;
}

export interface SellerEarningsSummary {
  grossSales: number;
  platformFee: number;
  netEarnings: number;
  paidOutAmount: number;
  pendingPayoutAmount: number;
  deliveredUnpaidCount: number;
  pendingFulfillmentCount: number;
  totalSubOrders: number;
}

export function calculateSellerEarningsSummary(
  entries: SellerSubOrderEntry[]
): SellerEarningsSummary {
  let grossSales = 0;
  let platformFee = 0;
  let netEarnings = 0;
  let paidOutAmount = 0;
  let pendingPayoutAmount = 0;
  let deliveredUnpaidCount = 0;
  let pendingFulfillmentCount = 0;

  for (const entry of entries) {
    const { subOrder } = entry;
    const isCancelled = subOrder.shippingStatus === 'cancelled';
    if (!isCancelled) {
      grossSales += subOrder.itemSubtotal;
      platformFee += subOrder.commissionAmount;
      netEarnings += subOrder.sellerPayoutAmount;
      if (subOrder.payoutStatus === 'paid') {
        paidOutAmount += subOrder.sellerPayoutAmount;
      } else {
        pendingPayoutAmount += subOrder.sellerPayoutAmount;
        if (subOrder.shippingStatus === 'delivered') {
          deliveredUnpaidCount += 1;
        }
      }
    }
    if (
      subOrder.shippingStatus === 'pending' ||
      subOrder.shippingStatus === 'pending_confirmation' ||
      subOrder.shippingStatus === 'confirmed'
    ) {
      pendingFulfillmentCount += 1;
    }
  }

  return {
    grossSales: roundCurrency(grossSales),
    platformFee: roundCurrency(platformFee),
    netEarnings: roundCurrency(netEarnings),
    paidOutAmount: roundCurrency(paidOutAmount),
    pendingPayoutAmount: roundCurrency(pendingPayoutAmount),
    deliveredUnpaidCount,
    pendingFulfillmentCount,
    totalSubOrders: entries.length,
  };
}

export interface SellerPayoutGroup {
  sellerId: string;
  sellerStoreName: string;
  seller?: SellerProfile;
  grossSales: number;
  commissionTotal: number;
  netPayoutDue: number;
  items: {
    orderId: string;
    orderNumber: string;
    subOrderId: string;
    itemSubtotal: number;
    commissionAmount: number;
    sellerPayoutAmount: number;
    deliveredAt?: string;
  }[];
}

export function groupUnpaidDeliveredSubOrdersBySeller(
  orders: Order[],
  sellers: SellerProfile[]
): SellerPayoutGroup[] {
  const sellerMap = new Map(sellers.map((s) => [s.id, s]));
  const groups = new Map<string, SellerPayoutGroup>();

  for (const order of orders) {
    const subs = getOrderSellerSubOrders(order);
    for (const sub of subs) {
      if (sub.shippingStatus !== 'delivered' || sub.payoutStatus === 'paid') continue;

      const sellerProfile = sellerMap.get(sub.sellerId);
      const existing = groups.get(sub.sellerId) || {
        sellerId: sub.sellerId,
        sellerStoreName: sellerProfile?.storeName || sub.sellerStoreName,
        seller: sellerProfile,
        grossSales: 0,
        commissionTotal: 0,
        netPayoutDue: 0,
        items: [],
      };

      existing.grossSales = roundCurrency(existing.grossSales + sub.itemSubtotal);
      existing.commissionTotal = roundCurrency(existing.commissionTotal + sub.commissionAmount);
      existing.netPayoutDue = roundCurrency(existing.netPayoutDue + sub.sellerPayoutAmount);
      existing.items.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        subOrderId: sub.id,
        itemSubtotal: sub.itemSubtotal,
        commissionAmount: sub.commissionAmount,
        sellerPayoutAmount: sub.sellerPayoutAmount,
      });

      groups.set(sub.sellerId, existing);
    }
  }

  return Array.from(groups.values()).sort((a, b) => b.netPayoutDue - a.netPayoutDue);
}

export interface PlatformCommissionSummary {
  totalGrossSales: number;
  totalPlatformRevenue: number;
  totalSellerEarnings: number;
  totalPaidOut: number;
  totalUnpaidBalance: number;
  totalDeliveredUnpaidBalance: number;
  subOrderCount: number;
}

export function calculatePlatformCommissionSummary(orders: Order[]): PlatformCommissionSummary {
  let totalGrossSales = 0;
  let totalPlatformRevenue = 0;
  let totalSellerEarnings = 0;
  let totalPaidOut = 0;
  let totalUnpaidBalance = 0;
  let totalDeliveredUnpaidBalance = 0;
  let subOrderCount = 0;

  for (const order of orders) {
    const subs = getOrderSellerSubOrders(order);
    for (const sub of subs) {
      if (sub.shippingStatus === 'cancelled') continue;
      subOrderCount += 1;
      totalGrossSales += sub.itemSubtotal;
      totalPlatformRevenue += sub.commissionAmount;
      totalSellerEarnings += sub.sellerPayoutAmount;
      if (sub.payoutStatus === 'paid') {
        totalPaidOut += sub.sellerPayoutAmount;
      } else {
        totalUnpaidBalance += sub.sellerPayoutAmount;
        if (sub.shippingStatus === 'delivered') {
          totalDeliveredUnpaidBalance += sub.sellerPayoutAmount;
        }
      }
    }
  }

  return {
    totalGrossSales: roundCurrency(totalGrossSales),
    totalPlatformRevenue: roundCurrency(totalPlatformRevenue),
    totalSellerEarnings: roundCurrency(totalSellerEarnings),
    totalPaidOut: roundCurrency(totalPaidOut),
    totalUnpaidBalance: roundCurrency(totalUnpaidBalance),
    totalDeliveredUnpaidBalance: roundCurrency(totalDeliveredUnpaidBalance),
    subOrderCount,
  };
}

export interface SellerUnpaidBalanceSummary {
  sellerId: string;
  sellerStoreName: string;
  grossSales: number;
  commissionTotal: number;
  deliveredUnpaid: number;
  inProgressUnpaid: number;
  totalUnpaid: number;
  unpaidSubOrderCount: number;
}

export function groupUnpaidSubOrdersBySeller(
  orders: Order[],
  sellers: SellerProfile[]
): SellerUnpaidBalanceSummary[] {
  const sellerMap = new Map(sellers.map((s) => [s.id, s]));
  const map = new Map<string, SellerUnpaidBalanceSummary>();

  for (const order of orders) {
    const subs = getOrderSellerSubOrders(order);
    for (const sub of subs) {
      if (sub.shippingStatus === 'cancelled' || sub.payoutStatus === 'paid') continue;

      const sellerProfile = sellerMap.get(sub.sellerId);
      const existing = map.get(sub.sellerId) || {
        sellerId: sub.sellerId,
        sellerStoreName: sellerProfile?.storeName || sub.sellerStoreName,
        grossSales: 0,
        commissionTotal: 0,
        deliveredUnpaid: 0,
        inProgressUnpaid: 0,
        totalUnpaid: 0,
        unpaidSubOrderCount: 0,
      };

      existing.grossSales = roundCurrency(existing.grossSales + sub.itemSubtotal);
      existing.commissionTotal = roundCurrency(existing.commissionTotal + sub.commissionAmount);
      existing.totalUnpaid = roundCurrency(existing.totalUnpaid + sub.sellerPayoutAmount);
      if (sub.shippingStatus === 'delivered') {
        existing.deliveredUnpaid = roundCurrency(existing.deliveredUnpaid + sub.sellerPayoutAmount);
      } else {
        existing.inProgressUnpaid = roundCurrency(existing.inProgressUnpaid + sub.sellerPayoutAmount);
      }
      existing.unpaidSubOrderCount += 1;

      map.set(sub.sellerId, existing);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalUnpaid - a.totalUnpaid);
}
