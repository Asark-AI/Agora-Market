import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLivePresenceSnapshot,
  getTrackedMarketplacePage,
  MARKETPLACE_PRESENCE_ACTIVE_MS,
} from '../src/lib/marketplace-presence.ts';

test('only broad marketplace route categories are recorded', () => {
  assert.equal(getTrackedMarketplacePage('/'), 'home');
  assert.equal(getTrackedMarketplacePage('/products/secret-product?email=private@example.com'), 'products');
  assert.equal(getTrackedMarketplacePage('/checkout?address=private'), 'checkout');
  assert.equal(getTrackedMarketplacePage('/super/app/dashboard'), null);
  assert.equal(getTrackedMarketplacePage('/admin/sign-in'), null);
  assert.equal(getTrackedMarketplacePage('/api/orders/private-id'), null);
});

test('live snapshots include fresh valid records and omit stale or malformed sessions', () => {
  const now = 1_800_000_000_000;
  const snapshot = buildLivePresenceSnapshot({
    activeBuyer: {
      startedAt: now - 60_000,
      lastSeen: now - 1_000,
      pageViewedAt: now - 5_000,
      page: 'products',
    },
    activeSeller: {
      startedAt: now - 30_000,
      lastSeen: now - 10_000,
      pageViewedAt: now - 2_000,
      page: 'seller',
      email: 'must-not-be-returned@example.com',
    },
    stale: {
      startedAt: now - MARKETPLACE_PRESENCE_ACTIVE_MS * 3,
      lastSeen: now - MARKETPLACE_PRESENCE_ACTIVE_MS - 1,
      pageViewedAt: now - MARKETPLACE_PRESENCE_ACTIVE_MS - 1,
      page: 'home',
    },
    future: {
      startedAt: now,
      lastSeen: now + 10_000,
      pageViewedAt: now,
      page: 'home',
    },
    invalidPage: {
      startedAt: now,
      lastSeen: now,
      pageViewedAt: now,
      page: 'order-details',
    },
  }, now);

  assert.equal(snapshot.sessions.length, 2);
  assert.equal(snapshot.sessions[0].page, 'seller');
  assert.deepEqual(Object.keys(snapshot.sessions[0]).sort(), ['lastSeen', 'page', 'pageViewedAt']);
  assert.equal(snapshot.truncated, false);
});

test('live snapshots expose truncation when the safe result cap is reached', () => {
  const now = Date.now();
  const records = Object.fromEntries(Array.from({ length: 3 }, (_, index) => [
    `user-${index}`,
    {
      startedAt: now,
      lastSeen: now,
      pageViewedAt: now,
      page: 'home',
    },
  ]));

  const snapshot = buildLivePresenceSnapshot(records, now, 2);
  assert.equal(snapshot.sessions.length, 2);
  assert.equal(snapshot.truncated, true);
});
