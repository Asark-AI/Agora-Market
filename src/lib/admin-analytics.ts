export type AdminAnalyticsPeriod =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | '90d'
  | 'thisMonth'
  | 'previousMonth'
  | 'thisYear'
  | '12m'
  | 'custom';
export type AdminAnalyticsGranularity = 'day' | 'week' | 'month';

export type AdminAnalyticsFilters = {
  period: AdminAnalyticsPeriod;
  startDate?: string;
  endDate?: string;
  sellerId?: string;
  category?: string;
  productId?: string;
  region?: string;
  orderStatus?: string;
  paymentStatus?: string;
  deliveryStatus?: string;
  paymentMethod?: string;
  granularity?: AdminAnalyticsGranularity;
};

export type AdminAnalyticsOrder = {
  key: string;
  sellerId: string;
  data: Record<string, unknown>;
};

export type AdminAnalyticsRecord = { id?: string; data: Record<string, unknown> };
export type AdminAnalyticsProfile = { id: string; data: Record<string, unknown> };

export type AdminAnalyticsMetrics = {
  orderCount: number;
  gmvMinor: number;
  completedOrderCount: number;
  cancelledOrderCount: number;
  averageOrderValueMinor: number;
  activeBuyerCount: number;
  verifiedPaystackMinor: number;
  commissionMinor: number;
  deliveryRevenueMinor: number;
  refundsMinor: number;
  sellerPayoutsMinor: number;
};

export type AdminAnalyticsSnapshot = {
  period: AdminAnalyticsPeriod;
  generatedAt: string;
  window: { currentStart: string; previousStart: string; previousEnd: string; end: string };
  current: AdminAnalyticsMetrics;
  previous: AdminAnalyticsMetrics;
  trend: Array<{
    key: string;
    label: string;
    orders: number;
    gmvMinor: number;
    completedOrders: number;
    verifiedPaystackMinor: number;
    commissionMinor: number;
    deliveryRevenueMinor: number;
    cancelledOrders: number;
    refundsMinor: number;
  }>;
  statuses: Array<{ status: string; count: number }>;
  fulfillmentStatuses: Array<{ status: string; count: number }>;
  paymentMethods: Array<{ method: string; count: number }>;
  paymentHealth: {
    pending: number;
    failed: number;
    mismatch: number;
    reviewRequired: number;
    successful: number;
  };
  topSellers: Array<{ id: string; name: string; orders: number; gmvMinor: number }>;
  topProducts: Array<{ id: string; name: string; units: number; gmvMinor: number }>;
  salesBreakdowns: {
    paymentMethods: Array<{ label: string; orders: number; gmvMinor: number }>;
    sellers: Array<{ id: string; name: string; status: string; orders: number; completedOrders: number; cancelledOrders: number; gmvMinor: number; commissionMinor: number; refundsMinor: number | null }>;
    categories: Array<{ label: string; units: number; gmvMinor: number }>;
    regions: Array<{ label: string; orders: number; gmvMinor: number }>;
    sellerCategories: Array<{ sellerId: string; category: string; gmvMinor: number }>;
    sellerRegions: Array<{ sellerId: string; region: string; orders: number; gmvMinor: number }>;
    peakHours: Array<{ hour: number; orders: number }>;
    cancellationTrend: Array<{ key: string; label: string; orders: number; cancelledOrders: number; refundsMinor: number }>;
  };
  buyerInsights: {
    registeredBuyers: number;
    newBuyers: number;
    repeatBuyers: number;
    singlePurchaseBuyers: number;
    repeatPurchaseRatePercent: number;
    averageOrderFrequency: number;
    averageSpendMinor: number;
    cohorts: Array<{ month: string; buyers: number }>;
    geography: Array<{ region: string; buyers: number }>;
  };
  sellerInsights: {
    approvedSellers: number;
    activeSellers: number;
    newSellers: number;
    sellersWithNoSales: number;
    concentrationPercent: number;
  };
  productInsights: {
    totalListings: number;
    activeListings: number;
    newListings: number;
    activeListingsWithNoSales: number;
    lowPerformingListings: number;
    inStock: number;
    outOfStock: number;
    bestSellingProducts: Array<{ id: string; name: string; units: number; orders: number; gmvMinor: number }>;
    highestOrderVolumeProducts: Array<{ id: string; name: string; units: number; orders: number; gmvMinor: number }>;
    byCategory: Array<{ category: string; listings: number; activeListings: number; inStock: number; outOfStock: number }>;
    listingTrend: Array<{ key: string; label: string; listings: number }>;
  };
  deliveryInsights: {
    total: number;
    completed: number;
    pending: number;
    failed: number;
    cancelled: number;
    returned: number;
    averageCompletionHours: number | null;
    successRate: number;
    cancellationRate: number;
    recordedFeesMinor: number;
    approvedRiders: number;
    onlineRiders: number;
    assignedRiders: number;
    riderUtilizationPercent: number;
    riderRankings: Array<{ id: string; deliveries: number; completed: number; failed: number }>;
    byRegion: Array<{ region: string; deliveries: number; completed: number; failed: number; recordedFeesMinor: number }>;
    feeTrend: Array<{ key: string; label: string; recordedFeesMinor: number }>;
  };
  sellerFunnel: {
    totalApplications: number;
    pendingApplications: number;
    approvedApplications: number;
    approvedSellers: number;
    activeSellers: number;
    suspendedSellers: number;
    totalProducts: number;
    activeProducts: number;
  };
  marketplaceHealth: {
    fulfillmentRatePercent: number;
    cancellationRatePercent: number;
    paymentSuccessRatePercent: number | null;
    refundRatePercent: number | null;
    activeSellerRatePercent: number | null;
    activeBuyerCount: number;
    deliverySuccessRatePercent: number;
    sellerConcentrationPercent: number | null;
    categoryConcentrationPercent: number | null;
    gmvGrowthPercent: number | null;
    operationalBottlenecks: Array<{ label: string; count: number; source: string }>;
  };
  riskAlerts: Array<{
    id: string;
    category: string;
    severity: 'low' | 'medium' | 'high';
    score: number;
    subject: string;
    evidenceCount: number;
    reasons: string[];
  }>;
  filterOptions: {
    sellers: Array<{ id: string; name: string }>;
    categories: string[];
    products: Array<{ id: string; name: string }>;
    regions: string[];
    orderStatuses: string[];
    paymentStatuses: string[];
    deliveryStatuses: string[];
    paymentMethods: string[];
  };
  coverage: { complete: boolean; truncatedSources: string[]; scannedOrders: number };
};

export type AdminAnalyticsInput = {
  period: AdminAnalyticsPeriod;
  now: Date;
  orders: AdminAnalyticsOrder[];
  ledger: AdminAnalyticsRecord[];
  payments: AdminAnalyticsRecord[];
  sellersData?: AdminAnalyticsProfile[];
  productsData?: AdminAnalyticsProfile[];
  usersData?: AdminAnalyticsProfile[];
  deliveries?: AdminAnalyticsProfile[];
  riders?: AdminAnalyticsProfile[];
  sellers: Array<{ id: string; name: string }>;
  sellerFunnel: AdminAnalyticsSnapshot['sellerFunnel'];
  truncatedSources?: string[];
  filters?: AdminAnalyticsFilters;
  dateWindow?: DateWindow;
};

export type DateWindow = { currentStart: Date; previousStart: Date; previousEnd: Date; end: Date };

function subtractPeriod(date: Date, period: AdminAnalyticsPeriod) {
  const result = new Date(date);
  if (period === '12m') result.setUTCMonth(result.getUTCMonth() - 12);
  else if (period === '7d') result.setUTCDate(result.getUTCDate() - 7);
  else result.setUTCDate(result.getUTCDate() - (period === '90d' ? 90 : 30));
  return result;
}

export function getAdminAnalyticsDateWindow(
  period: AdminAnalyticsPeriod,
  now: Date,
  startDate?: string,
  endDate?: string,
): DateWindow {
  if (!['today', 'yesterday', '7d', '30d', '90d', 'thisMonth', 'previousMonth', 'thisYear', '12m', 'custom'].includes(period)) {
    throw new Error('Unsupported analytics period.');
  }
  const end = new Date(now);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (period === 'custom') {
    const start = startDate ? new Date(`${startDate}T00:00:00.000Z`) : null;
    const inclusiveEnd = endDate ? new Date(`${endDate}T00:00:00.000Z`) : null;
    if (!start || !inclusiveEnd || !Number.isFinite(start.getTime()) || !Number.isFinite(inclusiveEnd.getTime()) || start > inclusiveEnd) {
      throw new Error('Custom analytics date range is invalid.');
    }
    if (inclusiveEnd > today) throw new Error('Custom analytics date range cannot include future dates.');
    const rangeEnd = inclusiveEnd.getTime() === today.getTime()
      ? end
      : new Date(inclusiveEnd.getTime() + 86_400_000);
    const duration = rangeEnd.getTime() - start.getTime();
    return { currentStart: start, previousStart: new Date(start.getTime() - duration), previousEnd: start, end: rangeEnd };
  }
  if (period === 'today') return { currentStart: today, previousStart: new Date(today.getTime() - 86_400_000), previousEnd: today, end };
  if (period === 'yesterday') {
    const currentStart = new Date(today.getTime() - 86_400_000);
    return { currentStart, previousStart: new Date(currentStart.getTime() - 86_400_000), previousEnd: currentStart, end: today };
  }
  if (period === 'thisMonth') {
    const currentStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const previousStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const previousEnd = new Date(previousStart.getTime() + end.getTime() - currentStart.getTime());
    return { currentStart, previousStart, previousEnd, end };
  }
  if (period === 'previousMonth') {
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const currentStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    return { currentStart, previousStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)), previousEnd: currentStart, end };
  }
  if (period === 'thisYear') {
    const currentStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const previousStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const previousEnd = new Date(previousStart.getTime() + end.getTime() - currentStart.getTime());
    return { currentStart, previousStart, previousEnd, end };
  }
  const currentStart = subtractPeriod(end, period);
  return { currentStart, previousStart: subtractPeriod(currentStart, period), previousEnd: currentStart, end };
}

export function normalizeAdminAnalyticsFilters(
  period: AdminAnalyticsPeriod,
  raw: Partial<AdminAnalyticsFilters> = {},
): AdminAnalyticsFilters {
  const allowedPeriods: AdminAnalyticsPeriod[] = [
    'today', 'yesterday', '7d', '30d', '90d', 'thisMonth', 'previousMonth', 'thisYear', '12m', 'custom',
  ];
  if (!allowedPeriods.includes(period)) throw new Error('Unsupported analytics period.');
  const result: AdminAnalyticsFilters = { period };
  for (const key of ['sellerId', 'category', 'productId', 'region', 'orderStatus', 'paymentStatus', 'deliveryStatus', 'paymentMethod'] as const) {
    const value = raw[key];
    if (value === undefined || value === '') continue;
    if (typeof value !== 'string' || value.length > 120 || /[\u0000-\u001f]/.test(value)) {
      throw new Error(`Invalid analytics filter: ${key}.`);
    }
    if (raw.granularity !== undefined) {
      if (!['day', 'week', 'month'].includes(raw.granularity)) throw new Error('Invalid analytics chart granularity.');
      result.granularity = raw.granularity;
    }
    result[key] = value;
  }
  if (period === 'custom') {
    for (const key of ['startDate', 'endDate'] as const) {
      const value = raw[key];
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)
        || new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value) {
        throw new Error('Custom analytics date range is invalid.');
      }
      result[key] = value;
    }
    const start = new Date(`${result.startDate}T00:00:00.000Z`);
    const end = new Date(`${result.endDate}T00:00:00.000Z`);
    if (start > end || end.getTime() - start.getTime() > 365 * 86_400_000) {
      throw new Error('Custom analytics date range must be ordered and no longer than 366 days.');
    }
  }
  return result;
}

export function analyticsDate(value: unknown): Date | null {
  try {
    const candidate = value && typeof value === 'object' && 'toDate' in value
      && typeof value.toDate === 'function'
      ? value.toDate()
      : value;
    const date = candidate instanceof Date
      ? new Date(candidate)
      : typeof candidate === 'string' || typeof candidate === 'number'
        ? new Date(candidate)
        : null;
    return date && Number.isFinite(date.getTime()) ? date : null;
  } catch {
    return null;
  }
}

function toMinorUnits(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  const minor = Math.round(value * 100);
  return Number.isSafeInteger(minor) ? minor : 0;
}

function validMinorUnits(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function defaultGranularity(period: AdminAnalyticsPeriod): AdminAnalyticsGranularity {
  if (['12m', 'thisMonth', 'previousMonth', 'thisYear'].includes(period)) return 'month';
  return period === '90d' ? 'week' : 'day';
}

function isWithin(date: Date, start: Date, end: Date) {
  return date >= start && date < end;
}

function isCancelledOrder(data: Record<string, unknown>) {
  const status = String(data.status || '').toLowerCase();
  const fulfillmentStatus = String(data.fulfillmentStatus || '').toLowerCase();
  const paymentStatus = String(data.paymentStatus || '').toLowerCase();
  return ['cancelled', 'canceled', 'rejected', 'refunded'].includes(status)
    || ['cancelled', 'returned'].includes(fulfillmentStatus)
    || ['refunded', 'reversed'].includes(paymentStatus);
}

function isCompletedOrder(data: Record<string, unknown>) {
  const status = String(data.status || '').toLowerCase();
  const fulfillmentStatus = String(data.fulfillmentStatus || '').toLowerCase();
  return ['completed', 'delivered'].includes(status)
    || fulfillmentStatus === 'delivered';
}

function emptyMetrics(): AdminAnalyticsMetrics {
  return {
    orderCount: 0,
    gmvMinor: 0,
    completedOrderCount: 0,
    cancelledOrderCount: 0,
    averageOrderValueMinor: 0,
    activeBuyerCount: 0,
    verifiedPaystackMinor: 0,
    commissionMinor: 0,
    deliveryRevenueMinor: 0,
    refundsMinor: 0,
    sellerPayoutsMinor: 0,
  };
}

function utcBucketDate(date: Date, granularity: AdminAnalyticsGranularity) {
  const bucket = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (granularity === 'month') return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  if (granularity === 'week') {
    const daysSinceMonday = (bucket.getUTCDay() + 6) % 7;
    bucket.setUTCDate(bucket.getUTCDate() - daysSinceMonday);
  }
  return bucket;
}

function dateKey(date: Date, granularity: AdminAnalyticsGranularity) {
  return granularity === 'month' ? date.toISOString().slice(0, 7) : date.toISOString().slice(0, 10);
}

function dateLabel(date: Date, granularity: AdminAnalyticsGranularity) {
  return new Intl.DateTimeFormat('en-GH', {
    month: 'short',
    ...(granularity === 'month' ? { year: '2-digit' as const } : { day: 'numeric' as const }),
    timeZone: 'UTC',
  }).format(date);
}

function emptyBucket(key: string, granularity: AdminAnalyticsGranularity) {
  const bucketDate = granularity === 'month'
    ? new Date(`${key}-01T00:00:00.000Z`)
    : new Date(`${key}T00:00:00.000Z`);
  return {
    key,
    label: dateLabel(bucketDate, granularity),
    orders: 0,
    gmvMinor: 0,
    completedOrders: 0,
    verifiedPaystackMinor: 0,
    commissionMinor: 0,
    deliveryRevenueMinor: 0,
    cancelledOrders: 0,
    refundsMinor: 0,
  };
}

function createTrendBuckets(start: Date, end: Date, granularity: AdminAnalyticsGranularity) {
  const buckets = new Map<string, AdminAnalyticsSnapshot['trend'][number]>();
  const cursor = utcBucketDate(start, granularity);
  while (cursor < end) {
    const key = dateKey(cursor, granularity);
    buckets.set(key, emptyBucket(key, granularity));
    if (granularity === 'month') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + (granularity === 'week' ? 7 : 1));
  }
  return buckets;
}

function inCurrentPeriod(date: Date, window: DateWindow) {
  return isWithin(date, window.currentStart, window.end);
}

export function matchesAdminAnalyticsOrder(order: AdminAnalyticsOrder, filters: AdminAnalyticsFilters) {
  const { data } = order;
  const address = data.deliveryAddress && typeof data.deliveryAddress === 'object'
    ? data.deliveryAddress as Record<string, unknown>
    : {};
  const region = [data.regionId, address.regionId, address.city].find((value) => typeof value === 'string');
  if (filters.sellerId && order.sellerId !== filters.sellerId) return false;
  if (filters.orderStatus && String(data.status || '').toLowerCase() !== filters.orderStatus.toLowerCase()) return false;
  if (filters.paymentStatus && String(data.paymentStatus || '').toLowerCase() !== filters.paymentStatus.toLowerCase()) return false;
  if (filters.deliveryStatus && String(data.fulfillmentStatus || data.status || '').toLowerCase() !== filters.deliveryStatus.toLowerCase()) return false;
  if (filters.paymentMethod && String(data.paymentMethod || '').toLowerCase() !== filters.paymentMethod.toLowerCase()) return false;
  if (filters.region && region !== filters.region) return false;
  if (filters.productId || filters.category) {
    const items = Array.isArray(data.items) ? data.items : [];
    const hasMatch = items.some((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const line = item as Record<string, unknown>;
      if (filters.productId && line.productId !== filters.productId) return false;
      if (filters.category && ![line.categoryName, line.categoryId, line.category].includes(filters.category)) return false;
      return true;
    });
    if (!hasMatch) return false;
  }
  return true;
}

function filterOptions(input: AdminAnalyticsInput, sellerNames: Map<string, string>): AdminAnalyticsSnapshot['filterOptions'] {
  const values = (resolve: (order: AdminAnalyticsOrder) => unknown) => [...new Set(input.orders
    .map(resolve)
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0))].sort();
  const products = new Map<string, string>();
  const categories = new Set<string>();
  for (const order of input.orders) {
    const items = Array.isArray(order.data.items) ? order.data.items : [];
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const line = item as Record<string, unknown>;
      const id = typeof line.productId === 'string' ? line.productId : '';
      if (id) products.set(id, typeof line.productName === 'string' ? line.productName : id);
      const category = [line.categoryName, line.categoryId, line.category].find((value) => typeof value === 'string' && value.trim());
      if (typeof category === 'string') categories.add(category);
    }
  }
  for (const product of input.productsData || []) {
    products.set(product.id, String(product.data.name || product.id));
    const category = [product.data.categoryName, product.data.categoryId, product.data.category]
      .find((value) => typeof value === 'string' && value.trim());
    if (typeof category === 'string') categories.add(category);
  }
  return {
    sellers: input.sellers
      .map(({ id, name }) => ({ id, name: sellerNames.get(id) || name || id }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    categories: [...categories].sort(),
    products: [...products.entries()].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name)),
    regions: values(({ data }) => {
      const address = data.deliveryAddress && typeof data.deliveryAddress === 'object'
        ? data.deliveryAddress as Record<string, unknown>
        : {};
      return [data.regionId, address.regionId, address.city].find((value) => typeof value === 'string');
    }),
    orderStatuses: values(({ data }) => String(data.status || '').toLowerCase()),
    paymentStatuses: values(({ data }) => String(data.paymentStatus || '').toLowerCase()),
    deliveryStatuses: values(({ data }) => String(data.fulfillmentStatus || '').toLowerCase()),
    paymentMethods: values(({ data }) => String(data.paymentMethod || '').toLowerCase()),
  };
}

export const ADMIN_ANALYTICS_RISK_RULES = {
  repeatedCancellations: 3,
  failedPayments: 3,
  sellerRefundTransactions: 3,
  deliveryFailuresPerRider: 3,
  abnormalOrdersPerBuyerPerDay: 10,
  abnormalOrdersPerSellerPerDay: 30,
  minimumPaymentsForAmountBaseline: 5,
  suspiciousAmountMultiplier: 5,
  suspiciousAmountFloorMinor: 100_000,
} as const;

export function buildAdminAnalytics(input: AdminAnalyticsInput): AdminAnalyticsSnapshot {
  const window = input.dateWindow || getAdminAnalyticsDateWindow(input.period, input.now, input.filters?.startDate, input.filters?.endDate);
  const filters = input.filters || { period: input.period };
  const granularity = filters.granularity || defaultGranularity(input.period);
  const orders = input.orders.filter((order) => matchesAdminAnalyticsOrder(order, filters));
  const allowedOrderIds = new Set(orders.flatMap(({ key, data }) => [
    key,
    String(data.id || ''),
    String(data.marketplaceOrderId || ''),
    String(data.paymentId || ''),
  ].filter(Boolean)));
  const hasScopeFilter = Boolean(filters.sellerId || filters.category || filters.productId || filters.region
    || filters.orderStatus || filters.paymentMethod || filters.deliveryStatus);
  const ledger = input.ledger.filter(({ data }) => {
    if (filters.sellerId && data.sellerId !== filters.sellerId) return false;
    if (filters.paymentStatus || filters.paymentMethod || filters.orderStatus || filters.deliveryStatus
      || filters.category || filters.productId || filters.region) {
      return allowedOrderIds.has(String(data.orderId || '')) || allowedOrderIds.has(String(data.paymentId || ''));
    }
    return true;
  });
  const payments = input.payments.filter(({ data }) => {
    if (data.purpose === 'seller_subscription') return !filters.sellerId;
    if (filters.paymentStatus && String(data.status || '').toLowerCase() !== filters.paymentStatus.toLowerCase()) return false;
    if (filters.sellerId && data.sellerId !== filters.sellerId) return false;
    if (hasScopeFilter) {
      return allowedOrderIds.has(String(data.orderId || ''))
        || allowedOrderIds.has(String(data.marketplaceOrderId || ''));
    }
    return true;
  });
  const deliveries = (input.deliveries || []).filter(({ data }) => {
    if (filters.deliveryStatus && String(data.status || '').toLowerCase() !== filters.deliveryStatus.toLowerCase()) return false;
    if (filters.region) {
      const pickup = data.pickup && typeof data.pickup === 'object' ? data.pickup as Record<string, unknown> : {};
      if (![pickup.regionId, pickup.city, data.regionId].includes(filters.region)) return false;
    }
    if (filters.sellerId || filters.category || filters.productId || filters.orderStatus || filters.paymentStatus || filters.paymentMethod) {
      return allowedOrderIds.has(String(data.orderId || ''));
    }
    return true;
  });
  const current = emptyMetrics();
  const previous = emptyMetrics();
  const trendBuckets = createTrendBuckets(window.currentStart, window.end, granularity);
  const statusCounts = new Map<string, number>();
  const fulfillmentCounts = new Map<string, number>();
  const paymentMethodCounts = new Map<string, number>();
  const paymentSales = new Map<string, { orders: number; gmvMinor: number }>();
  const regionSales = new Map<string, { orders: number; gmvMinor: number }>();
  const sellerRegionSales = new Map<string, { sellerId: string; region: string; orders: number; gmvMinor: number }>();
  const peakHours = new Map<number, number>();
  const sellerTotals = new Map<string, { orders: number; completedOrders: number; cancelledOrders: number; gmvMinor: number; commissionMinor: number; refundsMinor: number }>();
  const productTotals = new Map<string, { name: string; units: number; gmvMinor: number }>();
  const productOrderKeys = new Map<string, Set<string>>();
  const categorySales = new Map<string, { units: number; gmvMinor: number }>();
  const sellerCategorySales = new Map<string, { sellerId: string; category: string; gmvMinor: number }>();
  const commissionBySeller = new Map<string, number>();
  const refundsBySeller = new Map<string, number>();
  const refundCountBySeller = new Map<string, number>();
  const activeBuyers = new Set<string>();
  const buyerPurchases = new Map<string, Set<string>>();
  const buyerRegions = new Map<string, Set<string>>();

  for (const order of orders) {
    const data = order.data;
    const date = analyticsDate(data.createdAt) || analyticsDate(data.date);
    if (!date || !isWithin(date, window.previousStart, window.end)) continue;
    const belongsToCurrent = inCurrentPeriod(date, window);
    const metrics = belongsToCurrent ? current : previous;
    const status = String(data.status || 'unknown').trim().toLowerCase() || 'unknown';
    const fulfillmentStatus = String(data.fulfillmentStatus || status).trim().toLowerCase() || 'unknown';
    const paymentMethod = String(data.paymentMethod || 'unknown').trim().toLowerCase() || 'unknown';
    const cancelled = isCancelledOrder(data);
    const completed = !cancelled && isCompletedOrder(data);
    const valueMinor = toMinorUnits(typeof data.total === 'number' ? data.total : data.subtotal);

    metrics.orderCount += 1;
    if (cancelled) metrics.cancelledOrderCount += 1;
    else {
      metrics.gmvMinor += valueMinor;
      if (completed) metrics.completedOrderCount += 1;
    }

    if (!belongsToCurrent) continue;
    statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    fulfillmentCounts.set(fulfillmentStatus, (fulfillmentCounts.get(fulfillmentStatus) || 0) + 1);
    paymentMethodCounts.set(paymentMethod, (paymentMethodCounts.get(paymentMethod) || 0) + 1);
    const bucketKey = dateKey(utcBucketDate(date, granularity), granularity);
    const bucket = trendBuckets.get(bucketKey);
    if (bucket) {
      bucket.orders += 1;
      if (!cancelled) bucket.gmvMinor += valueMinor;
      if (completed) bucket.completedOrders += 1;
      if (cancelled) bucket.cancelledOrders += 1;
    }
    if (!cancelled && typeof data.buyerId === 'string' && data.buyerId.trim()) {
      const purchases = buyerPurchases.get(data.buyerId) || new Set<string>();
      purchases.add(String(data.marketplaceOrderId || data.paymentId || order.key));
      buyerPurchases.set(data.buyerId, purchases);
      peakHours.set(date.getUTCHours(), (peakHours.get(date.getUTCHours()) || 0) + 1);
      const deliveryAddress = data.deliveryAddress && typeof data.deliveryAddress === 'object'
        ? data.deliveryAddress as Record<string, unknown>
        : {};
      const region = [data.regionId, deliveryAddress.regionId, deliveryAddress.city]
        .find((candidate) => typeof candidate === 'string' && candidate.trim());
      if (typeof region === 'string') {
        const regions = buyerRegions.get(data.buyerId) || new Set<string>();
        regions.add(region);
        buyerRegions.set(data.buyerId, regions);
      }
    }
    const salesMethod = paymentSales.get(paymentMethod) || { orders: 0, gmvMinor: 0 };
    salesMethod.orders += 1;
    if (!cancelled) salesMethod.gmvMinor += valueMinor;
    paymentSales.set(paymentMethod, salesMethod);
    const region = [data.regionId, (data.deliveryAddress as Record<string, unknown> | undefined)?.regionId, (data.deliveryAddress as Record<string, unknown> | undefined)?.city]
      .find((candidate) => typeof candidate === 'string' && candidate.trim());
    if (typeof region === 'string') {
      const regionTotal = regionSales.get(region) || { orders: 0, gmvMinor: 0 };
      regionTotal.orders += 1;
      if (!cancelled) regionTotal.gmvMinor += valueMinor;
      regionSales.set(region, regionTotal);
      const sellerId = order.sellerId || 'unknown';
      const sellerRegionKey = `${sellerId}\u0000${region}`;
      const sellerRegion = sellerRegionSales.get(sellerRegionKey) || { sellerId, region, orders: 0, gmvMinor: 0 };
      sellerRegion.orders += 1;
      if (!cancelled) sellerRegion.gmvMinor += valueMinor;
      sellerRegionSales.set(sellerRegionKey, sellerRegion);
    }
    if (!cancelled && typeof data.buyerId === 'string' && data.buyerId.trim()) {
      activeBuyers.add(data.buyerId);
    }

    const sellerId = order.sellerId || 'unknown';
    const sellerTotal = sellerTotals.get(sellerId) || { orders: 0, completedOrders: 0, cancelledOrders: 0, gmvMinor: 0, commissionMinor: 0, refundsMinor: 0 };
    sellerTotal.orders += 1;
    if (cancelled) sellerTotal.cancelledOrders += 1;
    else {
      sellerTotal.gmvMinor += valueMinor;
      if (completed) sellerTotal.completedOrders += 1;
    }
    sellerTotals.set(sellerId, sellerTotal);

    if (!cancelled) {
      if (Array.isArray(data.items)) {
        for (const item of data.items) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const line = item as Record<string, unknown>;
          const productId = typeof line.productId === 'string' ? line.productId : '';
          const name = typeof line.productName === 'string' && line.productName.trim()
            ? line.productName.trim()
            : 'Unspecified product';
          const quantity = typeof line.quantity === 'number' && Number.isSafeInteger(line.quantity) && line.quantity > 0
            ? line.quantity
            : 0;
          const lineValue = toMinorUnits(line.price) * quantity;
          if (!quantity) continue;
          const key = productId || name.toLowerCase();
          const productTotal = productTotals.get(key) || { name, units: 0, gmvMinor: 0 };
          productTotal.units += quantity;
          productTotal.gmvMinor += lineValue;
          productTotals.set(key, productTotal);
          const orderKeys = productOrderKeys.get(key) || new Set<string>();
          orderKeys.add(order.key);
          productOrderKeys.set(key, orderKeys);
          const category = [line.categoryName, line.categoryId, line.category]
            .find((candidate) => typeof candidate === 'string' && candidate.trim());
          if (typeof category === 'string') {
            const categoryTotal = categorySales.get(category) || { units: 0, gmvMinor: 0 };
            categoryTotal.units += quantity;
            categoryTotal.gmvMinor += lineValue;
            categorySales.set(category, categoryTotal);
            const sellerId = order.sellerId || 'unknown';
            const sellerCategoryKey = `${sellerId}\u0000${category}`;
            const sellerCategory = sellerCategorySales.get(sellerCategoryKey) || { sellerId, category, gmvMinor: 0 };
            sellerCategory.gmvMinor += lineValue;
            sellerCategorySales.set(sellerCategoryKey, sellerCategory);
          }
        }
      }
    }
  }

  for (const record of ledger) {
    const data = record.data;
    const date = analyticsDate(data.createdAt);
    if (!date || data.status !== 'POSTED' || data.currency !== 'GHS') continue;
    const type = String(data.type || '');
    const direction = String(data.direction || '');
    const metrics = isWithin(date, window.currentStart, window.end)
      ? current
      : isWithin(date, window.previousStart, window.previousEnd)
        ? previous
        : null;
    if (!metrics) continue;
    const amount = validMinorUnits(data.amountMinor);
    if (type === 'CUSTOMER_PAYMENT' && direction === 'CREDIT') metrics.verifiedPaystackMinor += amount;
    if (type === 'AGORA_COMMISSION' && direction === 'CREDIT') metrics.commissionMinor += amount;
    if (type === 'DELIVERY_FEE' && direction === 'CREDIT') metrics.deliveryRevenueMinor += amount;
    if (['REFUND', 'PARTIAL_REFUND'].includes(type) && direction === 'DEBIT') metrics.refundsMinor += amount;
    if (type === 'SELLER_PAYOUT' && direction === 'DEBIT') metrics.sellerPayoutsMinor += amount;
    if (isWithin(date, window.currentStart, window.end)) {
      const bucket = trendBuckets.get(dateKey(utcBucketDate(date, granularity), granularity));
      if (bucket) {
        if (type === 'AGORA_COMMISSION' && direction === 'CREDIT') bucket.commissionMinor += amount;
        if (type === 'DELIVERY_FEE' && direction === 'CREDIT') bucket.deliveryRevenueMinor += amount;
        if (['REFUND', 'PARTIAL_REFUND'].includes(type) && direction === 'DEBIT') bucket.refundsMinor += amount;
      }
      const sellerId = typeof data.sellerId === 'string' ? data.sellerId : '';
      if (sellerId && type === 'AGORA_COMMISSION' && direction === 'CREDIT') {
        commissionBySeller.set(sellerId, (commissionBySeller.get(sellerId) || 0) + amount);
      }
      if (sellerId && ['REFUND', 'PARTIAL_REFUND'].includes(type) && direction === 'DEBIT') {
        refundsBySeller.set(sellerId, (refundsBySeller.get(sellerId) || 0) + amount);
        refundCountBySeller.set(sellerId, (refundCountBySeller.get(sellerId) || 0) + 1);
      }
    }
  }

  current.activeBuyerCount = activeBuyers.size;
  const previousBuyers = new Set(orders.flatMap((order) => {
    const date = analyticsDate(order.data.createdAt) || analyticsDate(order.data.date);
    const buyerId = order.data.buyerId;
    return date
      && isWithin(date, window.previousStart, window.previousEnd)
      && !isCancelledOrder(order.data)
      && typeof buyerId === 'string'
      && buyerId.trim()
      ? [buyerId]
      : [];
  }));
  previous.activeBuyerCount = previousBuyers.size;

  for (const metrics of [current, previous]) {
    const eligibleOrders = Math.max(0, metrics.orderCount - metrics.cancelledOrderCount);
    metrics.averageOrderValueMinor = eligibleOrders
      ? Math.round(metrics.gmvMinor / eligibleOrders)
      : 0;
  }

  const sellerNames = new Map(input.sellers.map((seller) => [seller.id, seller.name]));
  const topSellers = [...sellerTotals.entries()]
    .map(([id, totals]) => ({
      id,
      name: sellerNames.get(id) || (id === 'unknown' ? 'Unknown seller' : 'Unnamed seller'),
      ...totals,
    }))
    .sort((left, right) => right.gmvMinor - left.gmvMinor)
    .slice(0, 5);
  const topProducts = [...productTotals.entries()]
    .map(([id, totals]) => ({ id, ...totals }))
    .sort((left, right) => right.gmvMinor - left.gmvMinor)
    .slice(0, 5);
  const sellerProfiles = (input.sellersData || []).filter(({ id }) => !filters.sellerId || id === filters.sellerId);
  const productProfiles = (input.productsData || []).filter(({ id, data }) => {
    if (filters.productId && id !== filters.productId) return false;
    if (filters.sellerId && data.sellerId !== filters.sellerId) return false;
    if (filters.category && ![data.categoryId, data.category, data.categoryName].includes(filters.category)) return false;
    return true;
  });
  const buyerProfiles = (input.usersData || []).filter(({ data }) => {
    const roles = data.roles && typeof data.roles === 'object' ? data.roles as Record<string, unknown> : {};
    const capabilities = data.capabilities && typeof data.capabilities === 'object' ? data.capabilities as Record<string, unknown> : {};
    return data.buyer === true || data.role === 'buyer' || roles.buyer === true || capabilities.buyer === true;
  });
  const cohortCounts = new Map<string, number>();
  let newBuyerCount = 0;
  for (const profile of buyerProfiles) {
    const createdAt = analyticsDate(profile.data.createdAt);
    if (!createdAt) continue;
    const month = createdAt.toISOString().slice(0, 7);
    cohortCounts.set(month, (cohortCounts.get(month) || 0) + 1);
    if (inCurrentPeriod(createdAt, window)) newBuyerCount += 1;
  }
  const profileNames = new Map(sellerProfiles.map(({ id, data }) => [
    id,
    String(data.businessName || data.name || 'Unnamed seller'),
  ]));
  const sellersById = new Map(sellerProfiles.map(({ id, data }) => [id, data]));
  const sellerRankings = [...new Set([...sellerProfiles.map(({ id }) => id), ...sellerTotals.keys()])]
    .map((id) => {
      const totals = sellerTotals.get(id);
      const profile = sellersById.get(id);
      return {
        id,
        name: profileNames.get(id) || (id === 'unknown' ? 'Unknown seller' : 'Unnamed seller'),
        status: String(profile?.status || 'unknown'),
        orders: totals?.orders || 0,
        completedOrders: totals?.completedOrders || 0,
        cancelledOrders: totals?.cancelledOrders || 0,
        gmvMinor: totals?.gmvMinor || 0,
        commissionMinor: commissionBySeller.get(id) || 0,
        refundsMinor: refundsBySeller.has(id) ? refundsBySeller.get(id) ?? 0 : null,
      };
    })
    .filter((seller) => !filters.sellerId || seller.id === filters.sellerId)
    .sort((left, right) => right.gmvMinor - left.gmvMinor || left.name.localeCompare(right.name));
  const approvedSellers = filters.sellerId
    ? Number(['active', 'approved'].includes(String(sellersById.get(filters.sellerId)?.status || '').toLowerCase()))
    : input.sellerFunnel.approvedSellers;
  const activeSellers = filters.sellerId
    ? Number(String(sellersById.get(filters.sellerId)?.status || '').toLowerCase() === 'active')
    : input.sellerFunnel.activeSellers;
  const newSellers = sellerProfiles.filter(({ data }) => {
    const createdAt = analyticsDate(data.createdAt);
    return createdAt && inCurrentPeriod(createdAt, window);
  }).length;
  const sellerGmv = sellerRankings.reduce((sum, seller) => sum + seller.gmvMinor, 0);
  const sellerConcentrationPercent = sellerGmv && sellerRankings.length
    ? sellerRankings[0].gmvMinor / sellerGmv * 100
    : 0;
  const categoryListings = new Map<string, { listings: number; activeListings: number; inStock: number; outOfStock: number }>();
  const listingTrend = new Map<string, number>();
  let newListings = 0;
  let activeListingsWithNoSales = 0;
  let activeListings = 0;
  let inStock = 0;
  let outOfStock = 0;
  for (const { id, data } of productProfiles) {
    const active = String(data.status || '').toLowerCase() === 'active';
    const category = String(data.categoryId || data.category || 'Uncategorized');
    const categoryRecord = categoryListings.get(category) || { listings: 0, activeListings: 0, inStock: 0, outOfStock: 0 };
    categoryRecord.listings += 1;
    if (active) {
      activeListings += 1;
      categoryRecord.activeListings += 1;
      if (!productTotals.has(id)) activeListingsWithNoSales += 1;
    }
    if (typeof data.stock === 'number' && Number.isSafeInteger(data.stock) && data.stock >= 0) {
      if (data.stock > 0) {
        inStock += 1;
        categoryRecord.inStock += 1;
      } else {
        outOfStock += 1;
        categoryRecord.outOfStock += 1;
      }
    }
    const createdAt = analyticsDate(data.createdAt);
    if (createdAt && inCurrentPeriod(createdAt, window)) {
      newListings += 1;
      const key = dateKey(utcBucketDate(createdAt, granularity), granularity);
      listingTrend.set(key, (listingTrend.get(key) || 0) + 1);
    }
    categoryListings.set(category, categoryRecord);
  }
  const categoriesBySales = [...categorySales.entries()]
    .map(([label, totals]) => ({ label, ...totals }))
    .sort((left, right) => right.gmvMinor - left.gmvMinor);
  const deliveryStatuses = { total: 0, completed: 0, pending: 0, failed: 0, cancelled: 0, returned: 0, recordedFeesMinor: 0 };
  const deliveryDurations: number[] = [];
  const riderDeliveryCounts = new Map<string, { deliveries: number; completed: number; failed: number }>();
  const regionDeliveryCounts = new Map<string, { deliveries: number; completed: number; failed: number; recordedFeesMinor: number }>();
  const recordedFeeTrend = new Map<string, number>();
  for (const { data } of deliveries) {
    const createdAt = analyticsDate(data.createdAt);
    if (!createdAt || !inCurrentPeriod(createdAt, window)) continue;
    deliveryStatuses.total += 1;
    const status = String(data.status || '').toUpperCase();
    const completed = status === 'DELIVERED';
    const failed = status === 'FAILED';
    const cancelled = status === 'CANCELLED';
    const returned = status === 'RETURNED';
    if (completed) {
      deliveryStatuses.completed += 1;
      const deliveredAt = analyticsDate(data.deliveredAt);
      if (deliveredAt && deliveredAt >= createdAt) deliveryDurations.push(deliveredAt.getTime() - createdAt.getTime());
    } else if (failed) deliveryStatuses.failed += 1;
    else if (cancelled) deliveryStatuses.cancelled += 1;
    else if (returned) deliveryStatuses.returned += 1;
    else deliveryStatuses.pending += 1;
    const feeMinor = toMinorUnits(data.deliveryFee);
    deliveryStatuses.recordedFeesMinor += feeMinor;
    const bucketKey = dateKey(utcBucketDate(createdAt, granularity), granularity);
    recordedFeeTrend.set(bucketKey, (recordedFeeTrend.get(bucketKey) || 0) + feeMinor);
    const riderId = typeof data.riderId === 'string' ? data.riderId : '';
    if (riderId) {
      const rider = riderDeliveryCounts.get(riderId) || { deliveries: 0, completed: 0, failed: 0 };
      rider.deliveries += 1;
      if (completed) rider.completed += 1;
      if (failed) rider.failed += 1;
      riderDeliveryCounts.set(riderId, rider);
    }
    const pickup = data.pickup && typeof data.pickup === 'object' ? data.pickup as Record<string, unknown> : {};
    const region = [pickup.regionId, pickup.city, data.regionId]
      .find((candidate) => typeof candidate === 'string' && candidate.trim());
    if (typeof region === 'string') {
      const totals = regionDeliveryCounts.get(region) || { deliveries: 0, completed: 0, failed: 0, recordedFeesMinor: 0 };
      totals.deliveries += 1;
      if (completed) totals.completed += 1;
      if (failed) totals.failed += 1;
      totals.recordedFeesMinor += feeMinor;
      regionDeliveryCounts.set(region, totals);
    }
  }
  const approvedRiders = (input.riders || []).filter(({ data }) =>
    String(data.status || '').toLowerCase() === 'approved' && String(data.accountStatus || 'active').toLowerCase() === 'active').length;
  const onlineRiders = (input.riders || []).filter(({ data }) =>
    data.isOnline === true && String(data.status || '').toLowerCase() === 'approved'
    && String(data.accountStatus || 'active').toLowerCase() === 'active').length;
  const activeRiderIds = new Set((input.riders || [])
    .filter(({ data }) => String(data.status || '').toLowerCase() === 'approved'
      && String(data.accountStatus || 'active').toLowerCase() === 'active')
    .map(({ id }) => id));
  const assignedRiders = [...riderDeliveryCounts.keys()].filter((id) => activeRiderIds.has(id)).length;
  const buyersWithPurchases = [...buyerPurchases.values()].map((purchases) => purchases.size);
  const buyerInsights = {
    registeredBuyers: buyerProfiles.length,
    newBuyers: newBuyerCount,
    repeatBuyers: buyersWithPurchases.filter((orders) => orders > 1).length,
    singlePurchaseBuyers: buyersWithPurchases.filter((orders) => orders === 1).length,
    repeatPurchaseRatePercent: activeBuyers.size
      ? buyersWithPurchases.filter((orders) => orders > 1).length / activeBuyers.size * 100
      : 0,
    averageOrderFrequency: activeBuyers.size
      ? Number(((current.orderCount - current.cancelledOrderCount) / activeBuyers.size).toFixed(2))
      : 0,
    averageSpendMinor: activeBuyers.size ? Math.round(current.gmvMinor / activeBuyers.size) : 0,
    cohorts: [...cohortCounts.entries()].map(([month, buyers]) => ({ month, buyers })).sort((left, right) => left.month.localeCompare(right.month)),
    geography: [...buyerRegions.entries()].reduce<Array<{ region: string; buyers: number }>>((result, [, regions]) => {
      for (const region of regions) {
        const currentRegion = result.find((item) => item.region === region);
        if (currentRegion) currentRegion.buyers += 1;
        else result.push({ region, buyers: 1 });
      }
      return result;
    }, []).sort((left, right) => right.buyers - left.buyers),
  };
  const resolvedDeliveries = deliveryStatuses.completed + deliveryStatuses.failed + deliveryStatuses.returned;
  const deliverySuccessRate = resolvedDeliveries
    ? deliveryStatuses.completed / resolvedDeliveries * 100
    : 0;
  const deliveryCancellationRate = deliveryStatuses.total
    ? deliveryStatuses.cancelled / deliveryStatuses.total * 100
    : 0;
  const productByCategory = [...categoryListings.entries()]
    .map(([category, totals]) => ({ category, ...totals }))
    .sort((left, right) => right.listings - left.listings);
  const cancellationTrend = [...trendBuckets.values()].map(({ key, label, orders, cancelledOrders, refundsMinor }) => ({
    key,
    label,
    orders,
    cancelledOrders,
    refundsMinor,
  }));
  const productRankings = [...productTotals.entries()].map(([id, totals]) => ({
    id,
    ...totals,
    orders: productOrderKeys.get(id)?.size || 0,
  }));
  const deliveryInsights: AdminAnalyticsSnapshot['deliveryInsights'] = {
    ...deliveryStatuses,
    averageCompletionHours: deliveryDurations.length
      ? deliveryDurations.reduce((sum, duration) => sum + duration, 0) / deliveryDurations.length / 3_600_000
      : null,
    successRate: deliverySuccessRate,
    cancellationRate: deliveryCancellationRate,
    approvedRiders,
    onlineRiders,
    assignedRiders,
    riderUtilizationPercent: approvedRiders ? assignedRiders / approvedRiders * 100 : 0,
    riderRankings: [...riderDeliveryCounts.entries()]
      .map(([id, totals]) => ({ id, ...totals }))
      .sort((left, right) => right.completed - left.completed || right.deliveries - left.deliveries)
      .slice(0, 100),
    byRegion: [...regionDeliveryCounts.entries()]
      .map(([region, totals]) => ({ region, ...totals }))
      .sort((left, right) => right.deliveries - left.deliveries),
    feeTrend: [...trendBuckets.values()].map(({ key, label }) => ({
      key,
      label,
      recordedFeesMinor: recordedFeeTrend.get(key) || 0,
    })),
  };
  const paymentHealth = { pending: 0, failed: 0, mismatch: 0, reviewRequired: 0, successful: 0 };
  for (const record of payments) {
    const data = record.data;
    if (data.purpose === 'seller_subscription') continue;
    const date = analyticsDate(data.createdAt);
    if (!date || !inCurrentPeriod(date, window)) continue;
    const status = String(data.status || '').toUpperCase();
    if (['INITIALIZING', 'PENDING'].includes(status)) paymentHealth.pending += 1;
    if (['FAILED', 'INITIALIZATION_FAILED'].includes(status)) paymentHealth.failed += 1;
    if (status === 'MISMATCH') paymentHealth.mismatch += 1;
    if (status === 'REVIEW_REQUIRED' || data.orderCreationStatus === 'REVIEW_REQUIRED') paymentHealth.reviewRequired += 1;
    if (status === 'SUCCESS') paymentHealth.successful += 1;
  }

  for (const record of ledger) {
    const data = record.data;
    if (data.type !== 'CUSTOMER_PAYMENT' || data.status !== 'POSTED' || data.direction !== 'CREDIT' || data.currency !== 'GHS') continue;
    const date = analyticsDate(data.createdAt);
    if (!date || !inCurrentPeriod(date, window)) continue;
    const bucket = trendBuckets.get(dateKey(utcBucketDate(date, granularity), granularity));
    if (bucket) bucket.verifiedPaystackMinor += validMinorUnits(data.amountMinor);
  }

  const maskSubject = (value: string) => `••••${value.slice(-4)}`;
  const riskAlerts: AdminAnalyticsSnapshot['riskAlerts'] = [];
  const addRiskAlert = (category: string, subject: string, count: number, threshold: number, reason: string) => {
    if (count < threshold) return;
    const severity = count >= threshold * 2 ? 'high' : 'medium';
    riskAlerts.push({
      id: `${category}:${riskAlerts.length}`,
      category,
      severity,
      score: Math.min(100, 40 + (count - threshold + 1) * 10),
      subject: maskSubject(subject),
      evidenceCount: count,
      reasons: [reason],
    });
  };
  const cancelledByBuyer = new Map<string, Set<string>>();
  const ordersByBuyerDay = new Map<string, Set<string>>();
  const ordersBySellerDay = new Map<string, number>();
  for (const order of orders) {
    const buyerId = typeof order.data.buyerId === 'string' ? order.data.buyerId : '';
    const occurredAt = analyticsDate(order.data.createdAt) || analyticsDate(order.data.date);
    if (!buyerId || !occurredAt || !inCurrentPeriod(occurredAt, window)) continue;
    const checkoutId = String(order.data.marketplaceOrderId || order.data.paymentId || order.key);
    if (isCancelledOrder(order.data)) {
      const cancellations = cancelledByBuyer.get(buyerId) || new Set<string>();
      cancellations.add(checkoutId);
      cancelledByBuyer.set(buyerId, cancellations);
    }
    const day = occurredAt.toISOString().slice(0, 10);
    const key = `${buyerId}:${day}`;
    const purchases = ordersByBuyerDay.get(key) || new Set<string>();
    purchases.add(checkoutId);
    ordersByBuyerDay.set(key, purchases);
  }
  for (const order of orders) {
    const sellerId = order.sellerId && order.sellerId !== 'unknown' ? order.sellerId : '';
    const occurredAt = analyticsDate(order.data.createdAt) || analyticsDate(order.data.date);
    if (!sellerId || !occurredAt || !inCurrentPeriod(occurredAt, window)) continue;
    const key = `${sellerId}:${occurredAt.toISOString().slice(0, 10)}`;
    ordersBySellerDay.set(key, (ordersBySellerDay.get(key) || 0) + 1);
  }
  for (const [buyerId, checkouts] of cancelledByBuyer) {
    const count = checkouts.size;
    addRiskAlert('Repeated cancellations', buyerId, count, ADMIN_ANALYTICS_RISK_RULES.repeatedCancellations,
      `${count} cancelled or excluded orders for this buyer in the selected window; review context before drawing conclusions.`);
  }
  for (const [key, checkouts] of ordersByBuyerDay) {
    const count = checkouts.size;
    if (count >= ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerBuyerPerDay) {
      const buyerId = key.slice(0, key.lastIndexOf(':'));
      addRiskAlert('High order frequency', buyerId, count, ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerBuyerPerDay,
        `${count} order records were created for this buyer on ${key.slice(-10)}.`);
    }
  }
  for (const [key, count] of ordersBySellerDay) {
    if (count >= ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerSellerPerDay) {
      const sellerId = key.slice(0, key.lastIndexOf(':'));
      addRiskAlert('Unusual seller order volume', sellerId, count, ADMIN_ANALYTICS_RISK_RULES.abnormalOrdersPerSellerPerDay,
        `${count} seller order records were created for this seller on ${key.slice(-10)}.`);
    }
  }
  const failedPaymentsByBuyer = new Map<string, number>();
  const transactionsByProviderId = new Map<string, number>();
  const currentWindowPayments = payments.filter(({ data }) => {
    const date = analyticsDate(data.createdAt);
    return date && inCurrentPeriod(date, window);
  });
  const paymentAmounts = currentWindowPayments
    .filter(({ data }) => data.purpose !== 'seller_subscription')
    .map(({ data }) => validMinorUnits(data.amountMinor))
    .filter((amount) => amount > 0)
    .sort((left, right) => left - right);
  for (const { data } of currentWindowPayments) {
    if (data.purpose === 'seller_subscription') continue;
    const buyerId = typeof data.buyerId === 'string' ? data.buyerId : '';
    const status = String(data.status || '').toUpperCase();
    if (buyerId && ['FAILED', 'INITIALIZATION_FAILED'].includes(status)) {
      failedPaymentsByBuyer.set(buyerId, (failedPaymentsByBuyer.get(buyerId) || 0) + 1);
    }
    const providerTransactionId = typeof data.providerTransactionId === 'string' ? data.providerTransactionId : '';
    if (providerTransactionId && status === 'SUCCESS') {
      transactionsByProviderId.set(providerTransactionId, (transactionsByProviderId.get(providerTransactionId) || 0) + 1);
    }
  }
  for (const [buyerId, count] of failedPaymentsByBuyer) {
    addRiskAlert('Repeated failed payments', buyerId, count, ADMIN_ANALYTICS_RISK_RULES.failedPayments,
      `${count} failed or initialization-failed payment attempts are recorded in the selected window.`);
  }
  for (const [transactionId, count] of transactionsByProviderId) {
    if (count > 1) {
      addRiskAlert('Duplicate transaction identifier', transactionId, count, 2,
        `Provider transaction identifier appears on ${count} successful payment records; verify against Paystack before taking action.`);
    }
  }
  for (const [sellerId, count] of refundCountBySeller) {
    addRiskAlert('Repeated seller refunds', sellerId, count, ADMIN_ANALYTICS_RISK_RULES.sellerRefundTransactions,
      `${count} posted refund ledger debits are attributed to this seller in the selected window.`);
  }
  for (const rider of deliveryInsights.riderRankings) {
    addRiskAlert('Repeated delivery failures', rider.id, rider.failed, ADMIN_ANALYTICS_RISK_RULES.deliveryFailuresPerRider,
      `${rider.failed} failed delivery records are assigned to this rider in the selected window.`);
  }
  const amountBaseline = paymentAmounts.length >= ADMIN_ANALYTICS_RISK_RULES.minimumPaymentsForAmountBaseline
    ? paymentAmounts[Math.floor(paymentAmounts.length / 2)]
    : null;
  if (amountBaseline !== null) {
    const amountThreshold = Math.max(
      ADMIN_ANALYTICS_RISK_RULES.suspiciousAmountFloorMinor,
      amountBaseline * ADMIN_ANALYTICS_RISK_RULES.suspiciousAmountMultiplier,
    );
    for (const { id, data } of currentWindowPayments) {
      const amountMinor = validMinorUnits(data.amountMinor);
      if (data.purpose === 'seller_subscription' || amountMinor < amountThreshold) continue;
      addRiskAlert('Unusually large payment intent', id || 'payment', 1, 1,
        `Recorded amount ${amountMinor} minor units exceeds the rule threshold ${Math.round(amountThreshold)} minor units (5× median or GHS 1,000, whichever is higher). Verify order and provider records.`);
    }
  }
  const inconsistentPayments = currentWindowPayments.filter(({ data }) =>
    ['MISMATCH', 'REVIEW_REQUIRED'].includes(String(data.status || '').toUpperCase())
    || data.orderCreationStatus === 'REVIEW_REQUIRED').length;
  if (inconsistentPayments) {
    riskAlerts.push({
      id: 'payment-order-inconsistency',
      category: 'Payment/order inconsistency',
      severity: inconsistentPayments >= 3 ? 'high' : 'medium',
      score: Math.min(100, 50 + inconsistentPayments * 10),
      subject: 'Payment records',
      evidenceCount: inconsistentPayments,
      reasons: [`${inconsistentPayments} payment records have mismatch or manual-review status.`],
    });
  }
  riskAlerts.sort((left, right) => right.score - left.score || right.evidenceCount - left.evidenceCount);

  const activeSellerIds = new Set(orders.filter(({ data }) => {
    const date = analyticsDate(data.createdAt) || analyticsDate(data.date);
    return date && inCurrentPeriod(date, window) && !isCancelledOrder(data);
  }).map(({ sellerId }) => sellerId).filter((sellerId) => sellerId && sellerId !== 'unknown'));
  const currentWindowOrders = orders.filter(({ data }) => {
    const date = analyticsDate(data.createdAt) || analyticsDate(data.date);
    return date && inCurrentPeriod(date, window);
  });
  const refundOrders = currentWindowOrders.filter(({ data }) =>
    ['refunded', 'partially_refunded', 'partial_refund'].includes(String(data.paymentStatus || '').toLowerCase()));
  const ordersWithPaymentStatus = currentWindowOrders.filter(({ data }) => typeof data.paymentStatus === 'string' && data.paymentStatus.trim());
  const currentEligibleOrders = Math.max(0, current.orderCount - current.cancelledOrderCount);
  const refundRate = ordersWithPaymentStatus.length
    ? refundOrders.length / ordersWithPaymentStatus.length * 100
    : null;
  const totalCategoryGmv = categoriesBySales.reduce((sum, item) => sum + item.gmvMinor, 0);
  const topCategoryGmv = categoriesBySales[0]?.gmvMinor || 0;
  const activeSellerCount = [...activeSellerIds].filter((sellerId) =>
    ['active', 'approved'].includes(String(sellersById.get(sellerId)?.status || '').toLowerCase())).length;
  const healthApprovedSellerCount = filters.sellerId
    ? Number(['active', 'approved'].includes(String(sellersById.get(filters.sellerId)?.status || '').toLowerCase()))
    : approvedSellers;
  const pendingOrderCount = [...fulfillmentCounts.entries()]
    .filter(([status]) => !['cancelled', 'canceled', 'rejected', 'refunded', 'completed', 'delivered', 'returned'].includes(status))
    .reduce((sum, [, count]) => sum + count, 0);
  const operationalBottlenecks = [
    { label: 'Orders awaiting fulfillment', count: pendingOrderCount, source: 'Non-terminal order statuses' },
    { label: 'Payments pending', count: paymentHealth.pending, source: 'Payment intents with INITIALIZING or PENDING status' },
    { label: 'Payment exceptions', count: paymentHealth.failed + paymentHealth.mismatch + paymentHealth.reviewRequired, source: 'Failed, mismatch, or manual-review payment intents' },
    { label: 'Deliveries pending', count: deliveryInsights.pending, source: 'Delivery records without a terminal delivery result' },
    { label: 'Failed deliveries', count: deliveryInsights.failed, source: 'Delivery records explicitly marked FAILED' },
    { label: 'Seller applications awaiting review', count: input.sellerFunnel.pendingApplications, source: 'Current seller application queue' },
  ].filter(({ count }) => count > 0).sort((left, right) => right.count - left.count);
  const marketplaceHealth: AdminAnalyticsSnapshot['marketplaceHealth'] = {
    fulfillmentRatePercent: currentEligibleOrders ? current.completedOrderCount / currentEligibleOrders * 100 : 0,
    cancellationRatePercent: current.orderCount ? current.cancelledOrderCount / current.orderCount * 100 : 0,
    paymentSuccessRatePercent: paymentHealth.successful + paymentHealth.failed
      ? paymentHealth.successful / (paymentHealth.successful + paymentHealth.failed) * 100
      : null,
    refundRatePercent: refundRate,
    activeSellerRatePercent: healthApprovedSellerCount
      ? activeSellerCount / healthApprovedSellerCount * 100
      : null,
    activeBuyerCount: current.activeBuyerCount,
    deliverySuccessRatePercent: deliveryInsights.successRate,
    sellerConcentrationPercent: sellerGmv ? sellerConcentrationPercent : null,
    categoryConcentrationPercent: totalCategoryGmv ? topCategoryGmv / totalCategoryGmv * 100 : null,
    gmvGrowthPercent: previous.gmvMinor ? (current.gmvMinor - previous.gmvMinor) / previous.gmvMinor * 100 : null,
    operationalBottlenecks,
  };
  return {
    period: input.period,
    generatedAt: input.now.toISOString(),
    window: {
      currentStart: window.currentStart.toISOString(),
      previousStart: window.previousStart.toISOString(),
      previousEnd: window.previousEnd.toISOString(),
      end: window.end.toISOString(),
    },
    current,
    previous,
    trend: [...trendBuckets.values()],
    statuses: [...statusCounts.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((left, right) => right.count - left.count),
    fulfillmentStatuses: [...fulfillmentCounts.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((left, right) => right.count - left.count),
    paymentMethods: [...paymentMethodCounts.entries()]
      .map(([method, count]) => ({ method, count }))
      .sort((left, right) => right.count - left.count),
    paymentHealth,
    topSellers,
    topProducts,
    salesBreakdowns: {
      paymentMethods: [...paymentSales.entries()]
        .map(([label, totals]) => ({ label, ...totals }))
        .sort((left, right) => right.gmvMinor - left.gmvMinor),
      sellers: sellerRankings.slice(0, 100),
      categories: categoriesBySales,
      regions: [...regionSales.entries()]
        .map(([label, totals]) => ({ label, ...totals }))
        .sort((left, right) => right.gmvMinor - left.gmvMinor),
      sellerCategories: [...sellerCategorySales.values()].sort((left, right) => right.gmvMinor - left.gmvMinor),
      sellerRegions: [...sellerRegionSales.values()].sort((left, right) => right.gmvMinor - left.gmvMinor),
      peakHours: [...peakHours.entries()]
        .map(([hour, orders]) => ({ hour, orders }))
        .sort((left, right) => right.orders - left.orders),
      cancellationTrend,
    },
    buyerInsights,
    sellerInsights: {
      approvedSellers,
      activeSellers,
      newSellers,
      sellersWithNoSales: sellerRankings.filter((seller) => seller.orders === 0).length,
      concentrationPercent: sellerConcentrationPercent,
    },
    productInsights: {
      totalListings: productProfiles.length,
      activeListings: input.sellerFunnel.activeProducts,
      newListings,
      activeListingsWithNoSales,
      lowPerformingListings: activeListingsWithNoSales,
      inStock,
      outOfStock,
      bestSellingProducts: [...productRankings]
        .sort((left, right) => right.units - left.units || right.gmvMinor - left.gmvMinor)
        .slice(0, 100),
      highestOrderVolumeProducts: [...productRankings]
        .sort((left, right) => right.orders - left.orders || right.gmvMinor - left.gmvMinor)
        .slice(0, 100),
      byCategory: productByCategory,
      listingTrend: [...trendBuckets.values()].map(({ key, label }) => ({ key, label, listings: listingTrend.get(key) || 0 })),
    },
    deliveryInsights,
    sellerFunnel: input.sellerFunnel,
    marketplaceHealth,
    riskAlerts: riskAlerts.slice(0, 100),
    filterOptions: filterOptions(input, sellerNames),
    coverage: {
      complete: (input.truncatedSources || []).length === 0,
      truncatedSources: [...new Set(input.truncatedSources || [])],
      scannedOrders: input.orders.length,
    },
  };
}