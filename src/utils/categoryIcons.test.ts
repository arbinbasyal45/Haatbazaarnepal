import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUsableProductImageUrl,
  isLegacyPlaceholderImageUrl,
  resolveCategoryIconKey,
} from './categoryIcons';

test('resolveCategoryIconKey maps every requested marketplace category and sub-category accurately', () => {
  const cases: Array<[{ name: string; slug?: string; iconName?: string }, string]> = [
    [{ name: 'Fashion & Clothing', slug: 'fashion-clothing' }, 'shirt'],
    [{ name: 'Clothing', slug: 'clothing', iconName: 'Headphones' }, 'shirt'],
    [{ name: "Men's Clothing", slug: 'mens-clothing' }, 'shirt'],
    [{ name: 'Electronics', slug: 'electronics' }, 'cpu'],
    [{ name: 'Mobile Phones', slug: 'mobile-phones' }, 'smartphone'],
    [{ name: 'Mobile Phones & Accessories', slug: 'mobile-accessories' }, 'smartphone'],
    [{ name: 'Computers & Laptops', slug: 'computers-laptops' }, 'laptop'],
    [{ name: 'Shoes & Footwear', slug: 'shoes-footwear' }, 'footprints'],
    [{ name: 'Beauty & Personal Care', slug: 'beauty-personal-care' }, 'sparkles'],
    [{ name: 'Home & Kitchen', slug: 'home-kitchen' }, 'utensils'],
    [{ name: 'Furniture', slug: 'furniture' }, 'sofa'],
    [{ name: 'Sports & Fitness', slug: 'sports-fitness' }, 'dumbbell'],
    [{ name: 'Books & Education', slug: 'books-education' }, 'book'],
    [{ name: 'Toys & Games', slug: 'toys-games' }, 'gamepad'],
    [{ name: 'Vehicles & Accessories', slug: 'vehicles-accessories' }, 'car'],
    [{ name: 'Grocery & Organic Food', slug: 'grocery-organic-food' }, 'shopping-basket'],
    [{ name: 'Other Products & Crafts', slug: 'other-products-crafts' }, 'palette'],
    [{ name: 'Traditional Musical Instruments', slug: 'traditional-musical-instruments' }, 'music'],
    [{ name: 'Audio & Headphones', slug: 'audio-headphones' }, 'headphones'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(
      resolveCategoryIconKey(input),
      expected,
      `Expected "${input.name}" to map to "${expected}"`
    );
  }
});

test('resolveCategoryIconKey prevents substring false positives and ignores stale headphone fallback', () => {
  // "car" must not match "Personal Care"
  assert.equal(resolveCategoryIconKey({ name: 'Personal Care' }), 'sparkles');
  // "art" must not match "Smartphones"
  assert.equal(resolveCategoryIconKey({ name: 'Smartphones' }), 'smartphone');
  // "cat" must not match "Education"
  assert.equal(resolveCategoryIconKey({ name: 'Education' }), 'book');
  // Unknown category with stale DB iconName="Headphones" falls back safely to neutral "package"
  assert.equal(
    resolveCategoryIconKey({ name: 'Specialty Items', iconName: 'Headphones' }),
    'package'
  );
  // Unknown category with default DB iconName="Boxes" falls back safely to neutral "package"
  assert.equal(
    resolveCategoryIconKey({ name: 'Custom Collection', iconName: 'Boxes' }),
    'package'
  );
});

test('image guardrails block empty, unsafe, and legacy placeholder stock URLs', () => {
  const oldCategoryHeadphoneUrl =
    'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=400&q=80';
  const oldProductStockUrl =
    'https://images.unsplash.com/photo-1560343090-f0409e92791a?auto=format&fit=crop&w=600&q=80';
  const validUploadUrl =
    'https://example.supabase.co/storage/v1/object/public/product-images/shirt.webp';

  assert.equal(isLegacyPlaceholderImageUrl(oldCategoryHeadphoneUrl), true);
  assert.equal(isLegacyPlaceholderImageUrl(oldProductStockUrl), true);
  assert.equal(isLegacyPlaceholderImageUrl(validUploadUrl), false);

  assert.equal(getUsableProductImageUrl([]), null);
  assert.equal(getUsableProductImageUrl(['']), null);
  assert.equal(getUsableProductImageUrl(['javascript:alert(1)']), null);
  assert.equal(getUsableProductImageUrl([oldCategoryHeadphoneUrl]), null);
  assert.equal(getUsableProductImageUrl([oldProductStockUrl]), null);
  assert.equal(getUsableProductImageUrl([validUploadUrl]), validUploadUrl);
});
