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
    const rawSubtotal = sellerItems.reduce((sum, i) => {
      const lineSub = i.itemSubtotal != null ? i.itemSubtotal : i.price * i.quantity;
      return sum + Math.max(0, lineSub);
    }, 0);
    const breakdown = calculateCommissionBreakdown(rawSubtotal, commissionRate);
    subOrders.push({
      id: `sub-${sellerId}`,
      sellerId,
      sellerStoreName: sellerItems[0]?.sellerStoreName || 'Seller Store',
      items: sellerItems,
      itemSubtotal: breakdown.itemSubtotal,
      commissionRate: breakdown.commissionRate,
      commissionAmount: breakdown.commissionAmount,
      sellerPayoutAmount: breakdown.sellerPayoutAmount,
      shippingStatus: initialShippingStatus,
      payoutStatus: 'unpaid',
    });
  }
  return subOrders;
}

/**
 * Returns persisted seller sub-orders for an order, or derives them deterministically
 * from order.items for historical orders placed before sub-order snapshots existed.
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
