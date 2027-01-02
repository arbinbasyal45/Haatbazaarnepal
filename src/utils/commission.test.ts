import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_COMMISSION_RATE,
  buildOrderItemsWithCommission,
  buildSellerSubOrders,
  calculateCommissionBreakdown,
  calculateSellerEarningsSummary,
  getSellerSubOrderEntries,
  groupUnpaidDeliveredSubOrdersBySeller,
} from './commission';
import type { Order, Product, SellerProfile } from '../types';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'p1',
    sellerId: 'seller-a',
    sellerStoreName: 'Everest Crafts',
    title: 'Dhaka Topi',
    slug: 'dhaka-topi',
    description: 'Handwoven',
    categoryId: 'c1',
    categoryName: 'Crafts',
    brand: 'Local',
    price: 1000,
    images: ['https://example.com/a.jpg'],
    stock: 10,
    condition: 'New',
    specifications: [],
    locationCity: 'Kathmandu',
    locationProvince: 'Bagmati Province',
    isAvailable: true,
    approvalStatus: 'approved',
    rating: 5,
    reviewCount: 0,
    viewsCount: 0,
    salesCount: 0,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

test('calculateCommissionBreakdown applies exact 10% platform commission', () => {
  assert.equal(PLATFORM_COMMISSION_RATE, 0.1);
  const res = calculateCommissionBreakdown(1500);
  assert.equal(res.itemSubtotal, 1500);
  assert.equal(res.commissionRate, 0.1);
  assert.equal(res.commissionAmount, 150);
  assert.equal(res.sellerPayoutAmount, 1350);

  const odd = calculateCommissionBreakdown(99.99);
  assert.equal(odd.commissionAmount, 10);
  assert.equal(odd.sellerPayoutAmount, 89.99);
});

test('buildOrderItemsWithCommission and buildSellerSubOrders split multi-vendor carts accurately', () => {
  const items = buildOrderItemsWithCommission([
    {
      productId: 'p1',
      product: makeProduct({ id: 'p1', sellerId: 'seller-a', sellerStoreName: 'Store A' }),
      selectedPrice: 1000,
      quantity: 2,
    },
    {
      productId: 'p2',
      product: makeProduct({ id: 'p2', sellerId: 'seller-b', sellerStoreName: 'Store B' }),
      selectedPrice: 500,
      quantity: 1,
    },
  ]);

  assert.equal(items[0].itemSubtotal, 2000);
  assert.equal(items[0].commissionRate, 0.1);
  assert.equal(items[0].commissionAmount, 200);
  assert.equal(items[0].sellerPayoutAmount, 1800);

  const subs = buildSellerSubOrders(items, 'pending_confirmation');
  assert.equal(subs.length, 2);
  assert.equal(subs[0].sellerId, 'seller-a');
  assert.equal(subs[0].itemSubtotal, 2000);
  assert.equal(subs[0].commissionAmount, 200);
  assert.equal(subs[0].sellerPayoutAmount, 1800);
  assert.equal(subs[0].shippingStatus, 'pending_confirmation');
  assert.equal(subs[0].payoutStatus, 'unpaid');

  assert.equal(subs[1].sellerId, 'seller-b');
  assert.equal(subs[1].sellerPayoutAmount, 450);
});

test('seller earnings summary and admin payout grouping only include delivered unpaid sub-orders', () => {
  const items = buildOrderItemsWithCommission([
    {
      productId: 'p1',
      product: makeProduct({ id: 'p1', sellerId: 'seller-a', sellerStoreName: 'Store A' }),
      selectedPrice: 1000,
      quantity: 1,
    },
    {
      productId: 'p2',
      product: makeProduct({ id: 'p2', sellerId: 'seller-b', sellerStoreName: 'Store B' }),
      selectedPrice: 2000,
      quantity: 1,
    },
  ]);
  const subs = buildSellerSubOrders(items, 'delivered');
  subs[1].payoutStatus = 'paid';

  const order: Order = {
    id: 'ord-1',
    orderNumber: 'HB-2027-001',
    userId: 'u1',
    customerName: 'Asha',
    customerEmail: 'asha@example.com',
    customerPhone: '9800000000',
    shippingAddress: {
      id: 'a1',
      fullName: 'Asha',
      phone: '9800000000',
      street: 'New Road',
      city: 'Kathmandu',
      province: 'Bagmati Province',
    },
    items,
    subtotal: 3000,
    deliveryFee: 100,
    discountAmount: 0,
    totalAmount: 3100,
    paymentMethod: 'cod',
    paymentStatus: 'cod_pending',
    paymentDetails: {
      gateway: 'cod',
      sellerSubOrders: subs,
    },
    orderStatus: 'delivered',
    statusHistory: [],
    sellerIds: ['seller-a', 'seller-b'],
    createdAt: '',
    updatedAt: '',
  };

  const sellerAEntries = getSellerSubOrderEntries([order], 'seller-a');
  const summaryA = calculateSellerEarningsSummary(sellerAEntries);
  assert.equal(summaryA.grossSales, 1000);
  assert.equal(summaryA.platformFee, 100);
  assert.equal(summaryA.netEarnings, 900);
  assert.equal(summaryA.pendingPayoutAmount, 900);
  assert.equal(summaryA.deliveredUnpaidCount, 1);

  const sellers: SellerProfile[] = [
    {
      id: 'seller-a',
      userId: 'ua',
      storeName: 'Store A',
      storeSlug: 'store-a',
      description: '',
      phone: '9811111111',
      email: 'a@example.com',
      panNumber: '123',
      locationCity: 'Kathmandu',
      locationProvince: 'Bagmati Province',
      bankDetails: {
        bankName: 'Nabil',
        accountName: 'Owner A',
        accountNumber: '111',
        branch: 'Kathmandu',
      },
      status: 'approved',
      rating: 5,
      ratingCount: 0,
      totalSales: 0,
      revenue: 0,
      commissionRate: 10,
      createdAt: '',
    },
  ];

  const payoutGroups = groupUnpaidDeliveredSubOrdersBySeller([order], sellers);
  assert.equal(payoutGroups.length, 1);
  assert.equal(payoutGroups[0].sellerId, 'seller-a');
  assert.equal(payoutGroups[0].netPayoutDue, 900);
  assert.equal(payoutGroups[0].commissionTotal, 100);
});
