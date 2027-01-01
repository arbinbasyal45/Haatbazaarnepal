import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  DEFAULT_EVERGREEN_BANNER,
  isSafeUrl,
  mapProductRow,
  mapProfileRow,
  slugify,
} from './marketplace';

test('evergreen hero banner has no festival copy', () => {
  assert.doesNotMatch(DEFAULT_EVERGREEN_BANNER.title, /dashain|tihar|festival/i);
  assert.doesNotMatch(DEFAULT_EVERGREEN_BANNER.badge || '', /festival/i);
});

test('calculateCartTotals handles empty cart cleanly', () => {
  const res = calculateCartTotals([], 100, 4000, null);
  assert.deepEqual(res, {
    itemCount: 0,
    subtotal: 0,
    deliveryFee: 0,
    discountTotal: 0,
    grandTotal: 0,
  });
});

test('calculateCartTotals applies delivery fee and percentage coupon cap', () => {
  const res = calculateCartTotals(
    [{ selectedPrice: 1500, quantity: 2 }],
    100,
    4000,
    {
      id: 'c1',
      code: 'SAVE10',
      discountType: 'percentage',
      discountValue: 10,
      minPurchaseAmount: 2000,
      maxDiscountAmount: 250,
      expiryDate: '2028-01-01',
      isActive: true,
      usageCount: 0,
    }
  );
  assert.equal(res.itemCount, 2);
  assert.equal(res.subtotal, 3000);
  assert.equal(res.deliveryFee, 100);
  assert.equal(res.discountTotal, 250);
  assert.equal(res.grandTotal, 2850);
});

test('calculateCartTotals waives delivery fee at threshold', () => {
  const res = calculateCartTotals([{ selectedPrice: 2000, quantity: 2 }], 100, 4000, null);
  assert.equal(res.deliveryFee, 0);
  assert.equal(res.grandTotal, 4000);
});

test('isSafeUrl blocks javascript and data schemes', () => {
  assert.equal(isSafeUrl('https://example.com/a.png'), true);
  assert.equal(isSafeUrl('/search'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('mapProfileRow defaults unknown role to customer', () => {
  const profile = mapProfileRow({
    id: 'u1',
    email: 'test@example.com',
    full_name: 'Test User',
    role: 'superhacker',
    status: 'active',
  });
  assert.equal(profile.role, 'customer');
});

test('mapProductRow sanitizes unsafe image URLs', () => {
  const product = mapProductRow({
    id: 'p1',
    seller_id: 's1',
    title: 'Sample',
    images: ['https://cdn.example.com/ok.jpg', 'javascript:evil()'],
    price: 500,
    stock: 3,
    approval_status: 'approved',
  });
  assert.deepEqual(product.images, ['https://cdn.example.com/ok.jpg']);
});

test('slugify formats category and store slugs cleanly', () => {
  assert.equal(slugify('Computers & Laptops!'), 'computers-laptops');
});
