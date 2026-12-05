import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProductSearchPrefixes,
  isPublicProductSearchVisible,
  paginateProductSearch,
  parseProductSearchPageSize,
  parseProductSearchQuery,
  parseProductSearchSort,
  productSearchIndexToken,
  productCategorySuggestions,
  productMatchesCategory,
  rankProductSearchMatch,
  sanitizeSearchAnalyticsQuery,
} from '../src/lib/product-search.ts';
import { productSearchClickSchema, productSearchCursorSchema } from '../src/lib/search-validation.ts';
import { getRateLimitRetryAfterSeconds } from '../src/lib/rate-limit-policy.ts';

test('builds bounded prefix tokens from product, seller, category, specifications and barcode', () => {
  const prefixes = buildProductSearchPrefixes({
    name: 'Wireless Speaker',
    categoryId: 'electronics-tv-audio',
    description: 'Portable sound for outdoor use',
    specifications: [{ name: 'Color', value: 'Midnight Blue' }],
    barcode: 'ZX-2048',
  }, 'Agora Audio', 'Electronics Audio & Video');

  assert.ok(prefixes.includes('wi'));
  assert.ok(prefixes.includes('wireless'));
  assert.ok(prefixes.includes('sp'));
  assert.ok(prefixes.includes('agora'));
  assert.ok(prefixes.includes('elect'));
  assert.ok(prefixes.includes('blue'));
  assert.ok(prefixes.includes('zx'));
  assert.ok(prefixes.length <= 400);
  assert.equal(productSearchIndexToken('wireless speaker'), 'wireless');
  assert.equal(productSearchIndexToken('abcdefghijklmnopqrstuvwxyzabcdefgh product'), 'abcdefghijklmnopqrstuvwx');
});

test('ranks exact and product-name matches above seller, category and description matches', () => {
  const product = {
    name: 'Wireless Speaker',
    categoryId: 'electronics-tv-audio',
    description: 'Portable sound for outdoor use',
  };

  const exact = rankProductSearchMatch(product, 'wireless speaker');
  const name = rankProductSearchMatch(product, 'wireless');
  const description = rankProductSearchMatch(product, 'portable sound');
  const seller = rankProductSearchMatch(product, 'agora audio', 'Agora Audio');

  assert.equal(exact, 1_000);
  assert.ok(name > seller);
  assert.ok(seller > description);
  assert.equal(rankProductSearchMatch(product, 'unrelated'), 0);
});

test('requires every search term to match relevant indexed text', () => {
  assert.equal(rankProductSearchMatch({ name: 'Wireless Speaker' }, 'wireless camera'), 0);
  assert.ok(rankProductSearchMatch({ name: 'Wireless Speaker' }, 'wireless speak') > 0);
});

test('validates and normalizes query length and token count', () => {
  assert.deepEqual(parseProductSearchQuery('  Wireless   Speaker!  '), {
    normalized: 'wireless speaker',
    tokens: ['wireless', 'speaker'],
  });
  assert.match(parseProductSearchQuery('x').error, /at least 2/i);
  assert.deepEqual(parseProductSearchQuery('a phone'), { normalized: 'phone', tokens: ['phone'] });
  assert.match(parseProductSearchQuery('a i').error, /include a search word/i);
  assert.match(parseProductSearchQuery('one two three four five six seven').error, /6 words/i);
  assert.match(parseProductSearchQuery('a'.repeat(81)).error, /80 characters/i);
});

test('suggests existing product categories and removes email/phone-shaped data from analytics queries', () => {
  const categories = [
    { id: 'mobile-phones', name: 'Mobile Phones', parent: 'Mobile Phones & Tablets', type: 'product' },
    { id: 'services', name: 'Services', type: 'service' },
  ];
  assert.ok(productCategorySuggestions('phone', categories).some((category) => category.id === 'mobile-phones'));
  assert.equal(sanitizeSearchAnalyticsQuery('Wireless speaker buyer@example.com +233 24 123 4567'), 'wireless speaker');
});

test('matches both existing product categories and the broad marketplace groups', () => {
  const categories = [
    { id: 'phones', name: 'Mobile Phones', parent: 'Mobile Phones & Tablets', type: 'product' },
    { id: 'audio', name: 'Speakers', parent: 'Electronics, TV & Audio', type: 'product' },
  ];

  assert.equal(productMatchesCategory('phones', 'phones', categories), true);
  assert.equal(productMatchesCategory('phones', 'mobile', categories), true);
  assert.equal(productMatchesCategory('audio', 'electronics', categories), true);
  assert.equal(productMatchesCategory('phones', 'electronics', categories), false);
  assert.equal(productMatchesCategory('phones', 'services', categories), false);
});

test('only exposes active products from active sellers', () => {
  assert.equal(isPublicProductSearchVisible('active', 'active'), true);
  assert.equal(isPublicProductSearchVisible('pending', 'active'), false);
  assert.equal(isPublicProductSearchVisible('suspended', 'active'), false);
  assert.equal(isPublicProductSearchVisible('active', 'suspended'), false);
  assert.equal(isPublicProductSearchVisible('active', undefined), false);
});

test('paginates ranked results without skipping or duplicating entries', () => {
  const rankedIds = ['a', 'b', 'c', 'd', 'e'];
  const firstPage = paginateProductSearch(rankedIds, 0, 2);
  const secondPage = paginateProductSearch(rankedIds, firstPage.nextOffset || 0, 2);
  const finalPage = paginateProductSearch(rankedIds, secondPage.nextOffset || 0, 2);

  assert.deepEqual(firstPage, { items: ['a', 'b'], nextOffset: 2 });
  assert.deepEqual(secondPage, { items: ['c', 'd'], nextOffset: 4 });
  assert.deepEqual(finalPage, { items: ['e'], nextOffset: null });
});

test('validates API page size and sort parameters', () => {
  assert.deepEqual(parseProductSearchPageSize(null, 24, 36), { pageSize: 24 });
  assert.deepEqual(parseProductSearchPageSize('36', 24, 36), { pageSize: 36 });
  assert.match(parseProductSearchPageSize('37', 24, 36).error, /between 1 and 36/);
  assert.match(parseProductSearchPageSize('1.5', 24, 36).error, /between 1 and 36/);
  assert.deepEqual(parseProductSearchSort(null), { sort: 'relevance' });
  assert.deepEqual(parseProductSearchSort('price-low'), { sort: 'price-low' });
  assert.match(parseProductSearchSort('untrusted-sort').error, /valid sort/i);
});

test('validates click analytics payloads and bounded search cursors', () => {
  assert.equal(productSearchClickSchema.safeParse({
    event: 'click',
    query: 'wireless speaker',
    sellerId: 'seller-1',
    productId: 'product-1',
  }).success, true);
  assert.equal(productSearchClickSchema.safeParse({
    event: 'click',
    query: 'wireless speaker',
    sellerId: '../private',
    productId: 'product-1',
  }).success, false);
  assert.equal(productSearchCursorSchema.safeParse({
    offset: 300,
    queryKey: 'a'.repeat(64),
  }).success, true);
  assert.equal(productSearchCursorSchema.safeParse({
    offset: 301,
    queryKey: 'a'.repeat(64),
  }).success, false);
});

test('enforces rate-limit thresholds and reports a positive retry delay', () => {
  const bucket = { limit: 3, windowStart: 10_000, windowMs: 60_000, now: 25_100 };
  assert.equal(getRateLimitRetryAfterSeconds({ ...bucket, count: 2 }), null);
  assert.equal(getRateLimitRetryAfterSeconds({ ...bucket, count: 3 }), 45);
  assert.equal(getRateLimitRetryAfterSeconds({ ...bucket, count: 5, now: 70_000 }), 1);
});
