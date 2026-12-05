import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyticsDate,
  buildAdminAnalytics,
  getAdminAnalyticsDateWindow,
  normalizeAdminAnalyticsFilters,
  type AdminAnalyticsInput,
} from '../src/lib/admin-analytics.ts';

const now = new Date('2026-11-02T15:00:00.000Z');

function analyticsInput(overrides: Partial<AdminAnalyticsInput> = {}): AdminAnalyticsInput {
  return {
    period: '30d',
    now,
    orders: [],
    ledger: [],
    payments: [],
    sellers: [],
    sellerFunnel: {
      totalApplications: 0,
      pendingApplications: 0,
      approvedApplications: 0,
      approvedSellers: 0,
      activeSellers: 0,
      suspendedSellers: 0,
      totalProducts: 0,
      activeProducts: 0,
    },
    ...overrides,
  };
}

test('date windows compare equal rolling periods without overlapping', () => {
  const window = getAdminAnalyticsDateWindow('30d', now);
  assert.equal(window.currentStart.toISOString(), '2026-10-03T15:00:00.000Z');
  assert.equal(window.previousStart.toISOString(), '2026-09-03T15:00:00.000Z');
  assert.equal(window.end.toISOString(), now.toISOString());
});

test('calendar and custom date ranges use UTC boundaries and valid comparison windows', () => {
  const today = getAdminAnalyticsDateWindow('today', now);
  assert.equal(today.currentStart.toISOString(), '2026-11-02T00:00:00.000Z');
  assert.equal(today.previousEnd.toISOString(), today.currentStart.toISOString());
  const yesterday = getAdminAnalyticsDateWindow('yesterday', now);
  assert.equal(yesterday.currentStart.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(yesterday.end.toISOString(), '2026-11-02T00:00:00.000Z');
  const month = getAdminAnalyticsDateWindow('thisMonth', now);
  assert.equal(month.currentStart.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(month.previousStart.toISOString(), '2026-10-01T00:00:00.000Z');
  assert.equal(month.previousEnd.toISOString(), '2026-10-02T15:00:00.000Z');
  const year = getAdminAnalyticsDateWindow('thisYear', now);
  assert.equal(year.previousEnd.toISOString(), '2025-11-02T15:00:00.000Z');
  const custom = getAdminAnalyticsDateWindow('custom', now, '2026-10-10', '2026-10-12');
  assert.equal(custom.currentStart.toISOString(), '2026-10-10T00:00:00.000Z');
  assert.equal(custom.end.toISOString(), '2026-10-13T00:00:00.000Z');
  assert.equal(custom.previousEnd.toISOString(), custom.currentStart.toISOString());
  assert.throws(() => getAdminAnalyticsDateWindow('custom', now, '2026-11-01', '2026-11-03'), /future dates/i);
});

test('analyticsDate accepts Firestore timestamps and rejects malformed dates', () => {
  assert.equal(analyticsDate({ toDate: () => new Date('2026-10-15T00:00:00.000Z') } )?.toISOString(), '2026-10-15T00:00:00.000Z');
  assert.equal(analyticsDate('not-a-date'), null);
});

test('builds current and previous marketplace metrics without claiming GMV is revenue', () => {
  const snapshot = buildAdminAnalytics(analyticsInput({
    orders: [
      {
        key: 'sellers/seller-1/orders/order-current',
        sellerId: 'seller-1',
        data: {
          createdAt: '2026-10-15T12:00:00.000Z',
          status: 'delivered',
          total: 25.5,
          buyerId: 'buyer-1',
          paymentMethod: 'paystack',
          items: [{ productId: 'p-1', productName: 'Wireless Speaker', quantity: 2, price: 12.75 }],
        },
      },
      {
        key: 'sellers/seller-1/orders/order-cancelled',
        sellerId: 'seller-1',
        data: { date: '2026-10-16T12:00:00.000Z', status: 'cancelled', total: 50, paymentMethod: 'cash' },
      },
      {
        key: 'sellers/seller-2/orders/order-previous',
        sellerId: 'seller-2',
        data: { createdAt: { toDate: () => new Date('2026-09-15T12:00:00.000Z') }, status: 'pending', total: 10, buyerId: 'buyer-previous' },
      },
    ],
    ledger: [
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'CUSTOMER_PAYMENT', direction: 'CREDIT', status: 'POSTED', amountMinor: 2550, currency: 'GHS' } },
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'AGORA_COMMISSION', direction: 'CREDIT', status: 'POSTED', amountMinor: 125, currency: 'GHS' } },
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'REFUND', direction: 'DEBIT', status: 'POSTED', amountMinor: 25, currency: 'GHS' } },
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'SELLER_PAYOUT', direction: 'DEBIT', status: 'POSTED', amountMinor: 2000, currency: 'GHS' } },
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'AGORA_COMMISSION', direction: 'CREDIT', status: 'PENDING', amountMinor: 900, currency: 'GHS' } },
      { data: { createdAt: '2026-10-15T12:00:00.000Z', type: 'SELLER_SUBSCRIPTION_PAYMENT', direction: 'CREDIT', status: 'POSTED', amountMinor: 5000, currency: 'GHS' } },
    ],
    payments: [
      { data: { createdAt: '2026-10-16T00:00:00.000Z', status: 'PENDING', purpose: 'order' } },
      { data: { createdAt: '2026-10-16T00:00:00.000Z', status: 'MISMATCH', purpose: 'order' } },
      { data: { createdAt: '2026-10-16T00:00:00.000Z', status: 'FAILED', purpose: 'seller_subscription' } },
    ],
    sellers: [{ id: 'seller-1', name: 'Agora Seller' }],
    truncatedSources: ['orders'],
  }));

  assert.equal(snapshot.current.orderCount, 2);
  assert.equal(snapshot.current.gmvMinor, 2550);
  assert.equal(snapshot.current.completedOrderCount, 1);
  assert.equal(snapshot.current.cancelledOrderCount, 1);
  assert.equal(snapshot.current.averageOrderValueMinor, 2550);
  assert.equal(snapshot.current.activeBuyerCount, 1);
  assert.equal(snapshot.current.verifiedPaystackMinor, 2550);
  assert.equal(snapshot.current.commissionMinor, 125);
  assert.equal(snapshot.current.refundsMinor, 25);
  assert.equal(snapshot.current.sellerPayoutsMinor, 2000);
  assert.equal(snapshot.previous.orderCount, 1);
  assert.equal(snapshot.previous.gmvMinor, 1000);
  assert.equal(snapshot.previous.activeBuyerCount, 1);
  assert.equal(snapshot.trend.find((point) => point.key === '2026-10-15')?.commissionMinor, 125);
  assert.equal(snapshot.topSellers[0].name, 'Agora Seller');
  assert.deepEqual(snapshot.topProducts[0], {
    id: 'p-1',
    name: 'Wireless Speaker',
    units: 2,
    gmvMinor: 2550,
  });
  assert.deepEqual(snapshot.paymentHealth, {
    pending: 1,
    failed: 0,
    mismatch: 1,
    reviewRequired: 0,
    successful: 0,
  });
  assert.equal(snapshot.coverage.complete, false);
  assert.deepEqual(snapshot.coverage.truncatedSources, ['orders']);
});

test('excludes cancelled, refunded, and invalid money values from GMV', () => {
  const snapshot = buildAdminAnalytics(analyticsInput({
    orders: [
      { key: 'cancelled', sellerId: 'seller', data: { date: '2026-10-04T00:00:00.000Z', status: 'rejected', total: 30 } },
      { key: 'refunded', sellerId: 'seller', data: { date: '2026-10-05T00:00:00.000Z', status: 'delivered', paymentStatus: 'REFUNDED', total: 20 } },
      { key: 'invalid', sellerId: 'seller', data: { date: '2026-10-06T00:00:00.000Z', status: 'pending', total: Number.NaN } },
    ],
  }));

  assert.equal(snapshot.current.orderCount, 3);
  assert.equal(snapshot.current.cancelledOrderCount, 2);
  assert.equal(snapshot.current.gmvMinor, 0);
  assert.equal(snapshot.current.averageOrderValueMinor, 0);
});

test('does not count shipped orders as completed or delivered', () => {
  const snapshot = buildAdminAnalytics(analyticsInput({
    orders: [
      { key: 'shipped', sellerId: 'seller', data: { date: '2026-10-12T00:00:00.000Z', status: 'shipped', total: 45 } },
      { key: 'delivered', sellerId: 'seller', data: { date: '2026-10-13T00:00:00.000Z', status: 'pending', fulfillmentStatus: 'DELIVERED', total: 20 } },
    ],
  }));

  assert.equal(snapshot.current.gmvMinor, 6500);
  assert.equal(snapshot.current.completedOrderCount, 1);
});

test('builds buyer, seller, product, payment, and delivery intelligence from stored records', () => {
  const snapshot = buildAdminAnalytics(analyticsInput({
    orders: [
      { key: 'sellers/seller-1/orders/order-a', sellerId: 'seller-1', data: { date: '2026-10-10T09:00:00.000Z', status: 'delivered', total: 40, buyerId: 'buyer-1', marketplaceOrderId: 'checkout-a', paymentMethod: 'paystack', regionId: 'greater-accra', items: [{ productId: 'product-1', productName: 'Lamp', quantity: 2, price: 20, categoryId: 'lighting' }] } },
      { key: 'sellers/seller-2/orders/order-a', sellerId: 'seller-2', data: { date: '2026-10-10T09:00:00.000Z', status: 'delivered', total: 15, buyerId: 'buyer-1', marketplaceOrderId: 'checkout-a', paymentMethod: 'paystack' } },
      { key: 'sellers/seller-1/orders/order-b', sellerId: 'seller-1', data: { date: '2026-10-11T12:00:00.000Z', status: 'pending', total: 20, buyerId: 'buyer-1', marketplaceOrderId: 'checkout-b', paymentMethod: 'cash' } },
      { key: 'sellers/seller-1/orders/order-cancelled', sellerId: 'seller-1', data: { date: '2026-10-11T13:00:00.000Z', status: 'cancelled', total: 20, buyerId: 'buyer-1', marketplaceOrderId: 'checkout-cancelled', paymentMethod: 'cash' } },
      { key: 'sellers/seller-1/orders/order-c', sellerId: 'seller-1', data: { date: '2026-10-12T14:00:00.000Z', status: 'pending', total: 10, buyerId: 'buyer-2', marketplaceOrderId: 'checkout-d', paymentMethod: 'cash', deliveryAddress: { city: 'Kumasi' } } },
    ],
    ledger: [
      { data: { createdAt: '2026-10-10T09:00:00.000Z', type: 'AGORA_COMMISSION', direction: 'CREDIT', status: 'POSTED', amountMinor: 100, currency: 'GHS', sellerId: 'seller-1' } },
      { data: { createdAt: '2026-10-11T12:00:00.000Z', type: 'PARTIAL_REFUND', direction: 'DEBIT', status: 'POSTED', amountMinor: 200, currency: 'GHS', sellerId: 'seller-1' } },
      { data: { createdAt: '2026-10-10T09:00:00.000Z', type: 'DELIVERY_FEE', direction: 'CREDIT', status: 'POSTED', amountMinor: 500, currency: 'GHS' } },
    ],
    sellersData: [
      { id: 'seller-1', data: { name: 'Seller One', status: 'active', createdAt: '2026-10-05T00:00:00.000Z' } },
      { id: 'seller-2', data: { name: 'Seller Two', status: 'approved' } },
      { id: 'seller-3', data: { name: 'Seller Three', status: 'suspended' } },
    ],
    productsData: [
      { id: 'product-1', data: { name: 'Lamp', status: 'active', categoryId: 'lighting', stock: 5, createdAt: '2026-10-06T00:00:00.000Z' } },
      { id: 'product-2', data: { name: 'Table', status: 'active', categoryId: 'furniture', stock: 0 } },
    ],
    usersData: [
      { id: 'buyer-1', data: { roles: { buyer: true }, createdAt: '2026-10-01T00:00:00.000Z' } },
      { id: 'buyer-2', data: { capabilities: { buyer: true }, createdAt: '2026-10-20T00:00:00.000Z' } },
      { id: 'staff-1', data: { roles: { admin: true }, createdAt: '2026-10-01T00:00:00.000Z' } },
    ],
    deliveries: [
      { id: 'delivery-1', data: { createdAt: '2026-10-10T09:00:00.000Z', deliveredAt: '2026-10-10T11:00:00.000Z', status: 'DELIVERED', riderId: 'rider-123456', deliveryFee: 5, pickup: { regionId: 'greater-accra' } } },
      { id: 'delivery-2', data: { createdAt: '2026-10-12T09:00:00.000Z', status: 'FAILED', riderId: 'rider-123456', deliveryFee: 3 } },
    ],
    riders: [
      { id: 'rider-123456', data: { status: 'approved', accountStatus: 'active', isOnline: true } },
      { id: 'rider-654321', data: { status: 'approved', accountStatus: 'active', isOnline: false } },
    ],
    sellerFunnel: {
      totalApplications: 0,
      pendingApplications: 0,
      approvedApplications: 0,
      approvedSellers: 2,
      activeSellers: 1,
      suspendedSellers: 1,
      totalProducts: 2,
      activeProducts: 2,
    },
  }));

  assert.equal(snapshot.buyerInsights.registeredBuyers, 2);
  assert.equal(snapshot.buyerInsights.newBuyers, 1);
  assert.equal(snapshot.buyerInsights.repeatBuyers, 1);
  assert.equal(snapshot.buyerInsights.singlePurchaseBuyers, 1);
  assert.equal(snapshot.buyerInsights.repeatPurchaseRatePercent, 50);
  assert.equal(snapshot.buyerInsights.geography.find((item) => item.region === 'greater-accra')?.buyers, 1);
  assert.equal(snapshot.current.activeBuyerCount, 2);
  assert.equal(snapshot.salesBreakdowns.paymentMethods.find((item) => item.label === 'paystack')?.gmvMinor, 5500);
  assert.equal(snapshot.salesBreakdowns.regions.find((item) => item.label === 'greater-accra')?.orders, 1);
  assert.equal(snapshot.salesBreakdowns.categories[0].label, 'lighting');
  assert.equal(snapshot.salesBreakdowns.peakHours[0].hour, 9);
  assert.equal(snapshot.salesBreakdowns.sellers.find((seller) => seller.id === 'seller-1')?.commissionMinor, 100);
  assert.equal(snapshot.salesBreakdowns.sellers.find((seller) => seller.id === 'seller-1')?.refundsMinor, 200);
  assert.equal(snapshot.sellerInsights.approvedSellers, 2);
  assert.equal(snapshot.sellerInsights.sellersWithNoSales, 1);
  assert.equal(snapshot.productInsights.activeListingsWithNoSales, 1);
  assert.equal(snapshot.productInsights.inStock, 1);
  assert.equal(snapshot.productInsights.outOfStock, 1);
  assert.equal(snapshot.deliveryInsights.total, 2);
  assert.equal(snapshot.deliveryInsights.completed, 1);
  assert.equal(snapshot.deliveryInsights.failed, 1);
  assert.equal(snapshot.deliveryInsights.averageCompletionHours, 2);
  assert.equal(snapshot.deliveryInsights.recordedFeesMinor, 800);
  assert.equal(snapshot.deliveryInsights.onlineRiders, 1);
  assert.equal(snapshot.deliveryInsights.assignedRiders, 1);
  assert.equal(snapshot.deliveryInsights.riderUtilizationPercent, 50);
  assert.equal(snapshot.current.deliveryRevenueMinor, 500);
  assert.equal(snapshot.deliveryInsights.feeTrend.find((item) => item.key === '2026-10-10')?.recordedFeesMinor, 500);
});

test('creates appropriately sized UTC trend buckets for all supported periods', () => {
  const daily = buildAdminAnalytics(analyticsInput());
  const weekly = buildAdminAnalytics(analyticsInput({ period: '90d' }));
  const monthly = buildAdminAnalytics(analyticsInput({ period: '12m' }));

  assert.equal(daily.trend.length, 31);
  assert.equal(weekly.trend.length, 14);
  assert.equal(monthly.trend.length, 13);
  assert.equal(weekly.trend[0].key, '2026-08-03');
  assert.equal(monthly.trend[0].key, '2025-11');
});

test('calculates marketplace business health and emits explainable review-only risk alerts', () => {
  const date = '2026-10-20T12:00:00.000Z';
  const cancelledOrders = Array.from({ length: 3 }, (_, index) => ({
    key: `cancel-${index}`,
    sellerId: 'seller-risk',
    data: { createdAt: date, status: 'cancelled', total: 25, buyerId: 'buyer-1111' },
  }));
  const orders = [
    ...cancelledOrders,
    { key: 'delivered-1', sellerId: 'seller-risk', data: { createdAt: date, status: 'delivered', paymentStatus: 'SUCCESS', total: 20, buyerId: 'buyer-1111', items: [{ productId: 'p-1', quantity: 1, price: 20, categoryId: 'lighting' }] } },
  ];
  const payments = [
    ...Array.from({ length: 3 }, (_, index) => ({ id: `failed-${index}`, data: { createdAt: date, buyerId: 'buyer-1111', status: 'FAILED', amountMinor: 5000 } })),
    { id: 'success-a', data: { createdAt: date, buyerId: 'buyer-2222', status: 'SUCCESS', amountMinor: 5000, providerTransactionId: 'provider-tx-abcdef' } },
    { id: 'success-b', data: { createdAt: date, buyerId: 'buyer-2222', status: 'SUCCESS', amountMinor: 5000, providerTransactionId: 'provider-tx-abcdef' } },
    { id: 'success-c', data: { createdAt: date, buyerId: 'buyer-2222', status: 'SUCCESS', amountMinor: 5000 } },
    { id: 'large-payment', data: { createdAt: date, buyerId: 'buyer-2222', status: 'SUCCESS', amountMinor: 200_000 } },
  ];
  const snapshot = buildAdminAnalytics(analyticsInput({
    orders,
    payments,
    ledger: Array.from({ length: 3 }, (_, index) => ({
      id: `refund-${index}`,
      data: { createdAt: date, type: 'REFUND', direction: 'DEBIT', status: 'POSTED', amountMinor: 100, currency: 'GHS', sellerId: 'seller-risk' },
    })),
    deliveries: Array.from({ length: 3 }, (_, index) => ({
      id: `delivery-${index}`,
      data: { createdAt: date, status: 'FAILED', riderId: 'rider-9999' },
    })),
    sellers: [{ id: 'seller-risk', name: 'Risk seller' }],
    sellersData: [{ id: 'seller-risk', data: { status: 'active' } }],
    sellerFunnel: {
      totalApplications: 0,
      pendingApplications: 0,
      approvedApplications: 0,
      approvedSellers: 1,
      activeSellers: 1,
      suspendedSellers: 0,
      totalProducts: 0,
      activeProducts: 0,
    },
  }));

  assert.equal(snapshot.marketplaceHealth.fulfillmentRatePercent, 100);
  assert.equal(snapshot.marketplaceHealth.cancellationRatePercent, 75);
  assert.equal(snapshot.marketplaceHealth.paymentSuccessRatePercent, 4 / 7 * 100);
  assert.equal(snapshot.marketplaceHealth.refundRatePercent, 0);
  assert.equal(snapshot.marketplaceHealth.activeSellerRatePercent, 100);
  assert.equal(snapshot.marketplaceHealth.categoryConcentrationPercent, 100);
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Repeated cancellations' && alert.evidenceCount === 3));
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Repeated failed payments'));
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Repeated seller refunds'));
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Repeated delivery failures'));
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Duplicate transaction identifier'));
  assert.ok(snapshot.riskAlerts.some((alert) => alert.category === 'Unusually large payment intent'));
  assert.ok(!JSON.stringify(snapshot.riskAlerts).includes('buyer-1111'));
});

test('global seller, category, product, and status filters affect aggregates and trend granularity', () => {
  const snapshot = buildAdminAnalytics(analyticsInput({
    filters: {
      period: '30d',
      sellerId: 'seller-2',
      category: 'lighting',
      productId: 'product-2',
      orderStatus: 'delivered',
      granularity: 'month',
    },
    orders: [
      { key: 'seller-1/order-1', sellerId: 'seller-1', data: { createdAt: '2026-10-15T00:00:00.000Z', status: 'delivered', total: 50, items: [{ productId: 'product-1', categoryId: 'lighting', quantity: 1, price: 50 }] } },
      { key: 'seller-2/order-2', sellerId: 'seller-2', data: { createdAt: '2026-10-16T00:00:00.000Z', status: 'delivered', total: 25, items: [{ productId: 'product-2', categoryId: 'lighting', quantity: 1, price: 25 }] } },
      { key: 'seller-2/order-3', sellerId: 'seller-2', data: { createdAt: '2026-10-17T00:00:00.000Z', status: 'pending', total: 100, items: [{ productId: 'product-2', categoryId: 'lighting', quantity: 1, price: 100 }] } },
    ],
    sellers: [{ id: 'seller-1', name: 'Seller one' }, { id: 'seller-2', name: 'Seller two' }],
    sellersData: [{ id: 'seller-1', data: { status: 'active' } }, { id: 'seller-2', data: { status: 'active' } }],
  }));

  assert.equal(snapshot.current.orderCount, 1);
  assert.equal(snapshot.current.gmvMinor, 2500);
  assert.deepEqual(snapshot.salesBreakdowns.sellers.map((seller) => seller.id), ['seller-2']);
  assert.equal(snapshot.salesBreakdowns.categories[0].gmvMinor, 2500);
  assert.equal(snapshot.trend.length, 2);
  assert.equal(snapshot.trend[0].key, '2026-10');
  assert.equal(snapshot.productInsights.totalListings, 0);
  assert.equal(snapshot.coverage.scannedOrders, 3);
});