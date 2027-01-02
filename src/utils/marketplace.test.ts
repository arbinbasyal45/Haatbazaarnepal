import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUserFromSession,
  calculateCartTotals,
  clampQuantityToStock,
  DEFAULT_EVERGREEN_BANNER,
  extractMissingColumnName,
  getAuthDisplayName,
  getRemainingStock,
  getStockLimitMessage,
  isMissingTableError,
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

test('getAuthDisplayName prioritizes full_name, then name, then email prefix, then Customer', () => {
  assert.equal(
    getAuthDisplayName({
      id: 'u1',
      email: 'alice@example.com',
      user_metadata: { full_name: 'Alice Rai', name: 'A. Rai' },
    }),
    'Alice Rai'
  );
  assert.equal(
    getAuthDisplayName({
      id: 'u2',
      email: 'bob@example.com',
      user_metadata: { full_name: '   ', name: 'Bob Gurung' },
    }),
    'Bob Gurung'
  );
  assert.equal(
    getAuthDisplayName({
      id: 'u3',
      email: 'charlie@example.com',
      user_metadata: { full_name: '', name: '   ' },
    }),
    'charlie'
  );
  assert.equal(
    getAuthDisplayName({
      id: 'u4',
      email: null,
      user_metadata: {},
    }),
    'Customer'
  );
});

test('buildUserFromSession defaults role to customer even if user_metadata claims admin and sanitizes avatarUrl', () => {
  const user = buildUserFromSession({
    id: 'auth-123',
    email: 'shopper@example.com',
    email_confirmed_at: '2027-01-01T00:00:00Z',
    user_metadata: {
      full_name: 'Sita Tamang',
      role: 'admin',
      avatar_url: 'javascript:alert(1)',
    },
  });
  assert.equal(user.id, 'auth-123');
  assert.equal(user.email, 'shopper@example.com');
  assert.equal(user.fullName, 'Sita Tamang');
  assert.equal(user.role, 'customer');
  assert.equal(user.avatarUrl, '');
  assert.equal(user.emailVerified, true);
});

test('isMissingTableError detects PGRST205, 42P01, and missing-table messages only', () => {
  assert.equal(
    isMissingTableError({
      code: 'PGRST205',
      message: "Could not find the table 'public.categories' in the schema cache",
    }),
    true
  );
  assert.equal(
    isMissingTableError({
      code: '42P01',
      message: 'relation "public.products" does not exist',
    }),
    true
  );
  assert.equal(
    isMissingTableError({
      message: "Could not find the table 'public.categories' in the schema cache",
    }),
    true
  );
  assert.equal(isMissingTableError({ code: 'PGRST301', message: 'JWT invalid' }), false);
  assert.equal(isMissingTableError(null), false);
});

test('stock helpers compute remaining stock, clamp quantities, and format messages', () => {
  assert.equal(getRemainingStock(5, 2), 3);
  assert.equal(getRemainingStock(5, 7), 0);
  assert.equal(getRemainingStock(0, 0), 0);

  assert.equal(clampQuantityToStock(10, 4), 4);
  assert.equal(clampQuantityToStock(-2, 4), 0);
  assert.equal(clampQuantityToStock(2.9, 4), 2);

  assert.equal(
    getStockLimitMessage(3, 3),
    'Only 3 left in stock (you already have 3 in your cart).'
  );
  assert.equal(getStockLimitMessage(3, 0), 'Only 3 left in stock.');
  assert.equal(getStockLimitMessage(0, 0), 'This product is currently out of stock.');
});

test('extractMissingColumnName parses PGRST204 missing column errors safely', () => {
  assert.equal(
    extractMissingColumnName(
      {
        code: 'PGRST204',
        message: "Could not find the 'coupon_code' column of 'orders' in the schema cache",
      },
      'orders'
    ),
    'coupon_code'
  );
  assert.equal(
    extractMissingColumnName(
      {
        code: 'PGRST204',
        message: "Could not find the 'coupon_code' column of 'products' in the schema cache",
      },
      'orders'
    ),
    null
  );
  assert.equal(extractMissingColumnName({ code: '23505', message: 'duplicate key' }, 'orders'), null);
});




