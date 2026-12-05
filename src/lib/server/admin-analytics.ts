import 'server-only';

import { FieldPath, Timestamp, type DocumentData, type Query, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  buildAdminAnalytics,
  analyticsDate,
  getAdminAnalyticsDateWindow,
  matchesAdminAnalyticsOrder,
  type AdminAnalyticsFilters,
  type AdminAnalyticsOrder,
  type AdminAnalyticsPeriod,
  type AdminAnalyticsRecord,
  type AdminAnalyticsSnapshot,
} from '@/lib/admin-analytics';

const PAGE_SIZE = 500;
const MAX_DOCUMENTS_PER_QUERY = 5000;

type DateQueryResult = { documents: QueryDocumentSnapshot[]; truncated: boolean };

async function readDateQuery(query: Query<DocumentData>): Promise<DateQueryResult> {
  const documents: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | undefined;

  while (documents.length < MAX_DOCUMENTS_PER_QUERY) {
    const remaining = MAX_DOCUMENTS_PER_QUERY - documents.length;
    let pageQuery = query.limit(Math.min(PAGE_SIZE, remaining));
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    if (page.empty) return { documents, truncated: false };
    documents.push(...page.docs);
    cursor = page.docs[page.docs.length - 1];
    if (page.size < Math.min(PAGE_SIZE, remaining)) return { documents, truncated: false };
  }

  const extra = await query.startAfter(cursor).limit(1).get();
  return { documents, truncated: !extra.empty };
}

async function readDateRange(
  baseQuery: Query<DocumentData>,
  fields: readonly string[],
  start: Date,
  end: Date,
): Promise<{ documents: QueryDocumentSnapshot[]; truncated: boolean }> {
  const variants = fields.flatMap((field) => [
    baseQuery.where(field, '>=', Timestamp.fromDate(start))
      .where(field, '<', Timestamp.fromDate(end))
      .orderBy(field, 'asc'),
    baseQuery.where(field, '>=', start.toISOString())
      .where(field, '<', end.toISOString())
      .orderBy(field, 'asc'),
  ]);
  const results = await Promise.all(variants.map(readDateQuery));
  const documents = new Map<string, QueryDocumentSnapshot>();
  for (const result of results) {
    for (const document of result.documents) documents.set(document.ref.path, document);
  }
  return {
    documents: [...documents.values()],
    truncated: results.some((result) => result.truncated),
  };
}

async function readCollectionBounded(query: Query<DocumentData>): Promise<DateQueryResult> {
  const documents: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | undefined;
  const orderedQuery = query.orderBy(FieldPath.documentId(), 'asc');
  while (documents.length < MAX_DOCUMENTS_PER_QUERY) {
    const remaining = MAX_DOCUMENTS_PER_QUERY - documents.length;
    let pageQuery = orderedQuery.limit(Math.min(PAGE_SIZE, remaining));
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    if (page.empty) return { documents, truncated: false };
    documents.push(...page.docs);
    cursor = page.docs[page.docs.length - 1];
    if (page.size < Math.min(PAGE_SIZE, remaining)) return { documents, truncated: false };
  }
  const extra = await orderedQuery.startAfter(cursor).limit(1).get();
  return { documents, truncated: !extra.empty };
}

async function readBuyerProfiles(): Promise<DateQueryResult> {
  const db = getAdminDb();
  const variants = [
    db.collection('users').where('buyer', '==', true).select('buyer', 'role', 'roles', 'capabilities', 'createdAt'),
    db.collection('users').where('role', '==', 'buyer').select('buyer', 'role', 'roles', 'capabilities', 'createdAt'),
    db.collection('users').where('roles.buyer', '==', true).select('buyer', 'role', 'roles', 'capabilities', 'createdAt'),
    db.collection('users').where('capabilities.buyer', '==', true).select('buyer', 'role', 'roles', 'capabilities', 'createdAt'),
  ];
  const results = await Promise.all(variants.map(readCollectionBounded));
  const documents = new Map<string, QueryDocumentSnapshot>();
  for (const result of results) {
    for (const document of result.documents) documents.set(document.ref.path, document);
  }
  return {
    documents: [...documents.values()],
    truncated: results.some((result) => result.truncated),
  };
}

function serializedProfiles(documents: QueryDocumentSnapshot[]): Array<{ id: string; data: Record<string, unknown> }> {
  return documents.map((document) => ({ id: document.id, data: document.data() }));
}

function serializedRecords(documents: QueryDocumentSnapshot[]): AdminAnalyticsRecord[] {
  return documents.map((document) => ({ id: document.id, data: document.data() }));
}

async function readSellerFunnel(activeProducts: number): Promise<AdminAnalyticsSnapshot['sellerFunnel']> {
  const db = getAdminDb();
  const [
    totalApplications,
    pendingApplications,
    approvedApplications,
    approvedSellers,
    activeSellers,
    suspendedSellers,
    totalProducts,
  ] = await Promise.all([
    db.collection('sellerApplications').count().get(),
    db.collection('sellerApplications').where('status', 'in', ['pending', 'under-review', 'under_review']).count().get(),
    db.collection('sellerApplications').where('status', '==', 'approved').count().get(),
    db.collection('sellers').where('status', 'in', ['approved', 'active']).count().get(),
    db.collection('sellers').where('status', '==', 'active').count().get(),
    db.collection('sellers').where('status', '==', 'suspended').count().get(),
    db.collectionGroup('products').count().get(),
  ]);

  return {
    totalApplications: totalApplications.data().count,
    pendingApplications: pendingApplications.data().count,
    approvedApplications: approvedApplications.data().count,
    approvedSellers: approvedSellers.data().count,
    activeSellers: activeSellers.data().count,
    suspendedSellers: suspendedSellers.data().count,
    totalProducts: totalProducts.data().count,
    activeProducts,
  };
}

export async function loadAdminAnalytics(
  period: AdminAnalyticsPeriod,
  filters: AdminAnalyticsFilters = { period },
): Promise<AdminAnalyticsSnapshot> {
  const db = getAdminDb();
  const now = new Date();
  const dateWindow = getAdminAnalyticsDateWindow(period, now, filters.startDate, filters.endDate);
  const start = dateWindow.previousStart;
  const productsResultPromise = readCollectionBounded(
    db.collectionGroup('products').select('name', 'status', 'categoryId', 'category', 'stock', 'createdAt'),
  );
  const sellerFunnelPromise = productsResultPromise.then((productsResult) =>
    readSellerFunnel(productsResult.documents.filter((document) => document.get('status') === 'active').length));

  const [ordersResult, ledgerResult, paymentsResult, sellersResult, productsResult, usersResult, deliveriesResult, ridersResult, sellerFunnel] = await Promise.all([
    readDateRange(db.collectionGroup('orders'), ['createdAt', 'date'], start, now),
    readDateRange(db.collection('financialTransactions'), ['createdAt'], start, now),
    readDateRange(db.collection('payments'), ['createdAt'], start, now),
    readCollectionBounded(db.collection('sellers').select('name', 'businessName', 'status', 'approvalStatus', 'createdAt', 'regionId', 'productCategoryIds')),
    productsResultPromise,
    readBuyerProfiles(),
    readDateRange(db.collection('deliveries'), ['createdAt'], start, now),
    readCollectionBounded(db.collection('riderProfiles').select('status', 'accountStatus', 'isOnline')),
    sellerFunnelPromise,
  ]);

  const orders: AdminAnalyticsOrder[] = ordersResult.documents.map((document) => {
    const data = document.data();
    return {
      key: document.ref.path,
      sellerId: document.ref.parent.parent?.id || String(data.sellerId || ''),
      data,
    };
  });
  const truncatedSources = [
    ...(ordersResult.truncated ? ['orders'] : []),
    ...(ledgerResult.truncated ? ['financial transactions'] : []),
    ...(paymentsResult.truncated ? ['payment attempts'] : []),
    ...(sellersResult.truncated ? ['seller profiles'] : []),
    ...(productsResult.truncated ? ['product listings'] : []),
    ...(usersResult.truncated ? ['user profiles'] : []),
    ...(deliveriesResult.truncated ? ['deliveries'] : []),
    ...(ridersResult.truncated ? ['rider profiles'] : []),
  ];
  const sellers = serializedProfiles(sellersResult.documents).map(({ id, data }) => ({
    id,
    name: String(data.businessName || data.name || 'Unnamed seller'),
  }));
  const input = {
    period,
    now,
    orders,
    ledger: serializedRecords(ledgerResult.documents),
    payments: serializedRecords(paymentsResult.documents),
    sellersData: serializedProfiles(sellersResult.documents),
    productsData: productsResult.documents.map((document) => ({
      id: document.id,
      data: { ...document.data(), sellerId: document.ref.parent.parent?.id || '' },
    })),
    usersData: serializedProfiles(usersResult.documents),
    deliveries: serializedProfiles(deliveriesResult.documents),
    riders: serializedProfiles(ridersResult.documents),
    sellers,
    sellerFunnel,
    truncatedSources,
    filters,
    dateWindow,
  };
  return buildAdminAnalytics(input);
}

export async function loadAdminAnalyticsOrderRows(
  period: AdminAnalyticsPeriod,
  filters: AdminAnalyticsFilters = { period },
  pageSize = 100,
) {
  const now = new Date();
  const window = getAdminAnalyticsDateWindow(period, now, filters.startDate, filters.endDate);
  const result = await readDateRange(
    getAdminDb().collectionGroup('orders'),
    ['createdAt', 'date'],
    window.currentStart,
    window.end,
  );
  const rows = result.documents.map((document) => {
    const data = document.data();
    const sellerId = document.ref.parent.parent?.id || String(data.sellerId || '');
    const occurredAt = analyticsDate(data.createdAt) || analyticsDate(data.date);
    const total = typeof data.total === 'number' ? data.total : data.subtotal;
    return {
      id: document.id,
      data,
      key: document.ref.path,
      sellerId,
      marketplaceOrderId: typeof data.marketplaceOrderId === 'string' ? data.marketplaceOrderId : document.id,
      occurredAt: occurredAt?.toISOString() || null,
      status: String(data.status || 'unknown'),
      fulfillmentStatus: String(data.fulfillmentStatus || 'unknown'),
      paymentMethod: String(data.paymentMethod || 'unknown'),
      paymentStatus: String(data.paymentStatus || 'unknown'),
      totalMinor: typeof total === 'number' && Number.isFinite(total) && total >= 0 && Number.isSafeInteger(Math.round(total * 100))
        ? Math.round(total * 100)
        : null,
      itemCount: Array.isArray(data.items) ? data.items.length : 0,
    };
  }).filter((row) => matchesAdminAnalyticsOrder({ key: row.key, sellerId: row.sellerId, data: row.data }, filters))
    .sort((left, right) => (right.occurredAt || '').localeCompare(left.occurredAt || ''));
  const safeRows = rows.slice(0, Math.min(5000, Math.max(1, Math.floor(pageSize))))
    .map((row) => ({
      id: row.id,
      marketplaceOrderId: row.marketplaceOrderId,
      sellerId: row.sellerId,
      occurredAt: row.occurredAt,
      status: row.status,
      fulfillmentStatus: row.fulfillmentStatus,
      paymentMethod: row.paymentMethod,
      paymentStatus: row.paymentStatus,
      totalMinor: row.totalMinor,
      itemCount: row.itemCount,
    }));
  return {
    rows: safeRows,
    truncated: result.truncated,
    scanned: rows.length,
    period,
  };
}
