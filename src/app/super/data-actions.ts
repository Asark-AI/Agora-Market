'use server';

import type { Query, QuerySnapshot } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { requireSuperAdmin } from '@/lib/server/admin-auth';
import { loadAdminAnalytics, loadAdminAnalyticsOrderRows } from '@/lib/server/admin-analytics';
import { normalizeAdminAnalyticsFilters, type AdminAnalyticsFilters, type AdminAnalyticsPeriod } from '@/lib/admin-analytics';

export type AdminView = 'overview' | 'users' | 'sellers' | 'products' | 'applications' | 'reports' | 'solutions';
export type AdminDataRecord = Record<string, unknown> & { id: string };
export type { AdminAnalyticsPeriod } from '@/lib/admin-analytics';

const MAX_PAGE_SIZE = 100;

function safePageSize(value: number | undefined) {
  if (!Number.isInteger(value) || !value || value < 1) return 25;
  return Math.min(value, MAX_PAGE_SIZE);
}

function serialize(value: unknown): unknown {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialize(item)]));
  return value;
}

function serializeDocs(snapshot: QuerySnapshot) {
  return snapshot.docs.map((document) => ({ id: document.id, ...(serialize(document.data()) as Record<string, unknown>) })) as AdminDataRecord[];
}

function isAdminProfile(record: AdminDataRecord) {
  const role = typeof record.role === 'string' ? record.role.toLowerCase() : '';
  const roles = record.roles && typeof record.roles === 'object' ? record.roles as Record<string, unknown> : {};
  return role === 'admin' || role === 'superadmin' || role === 'super_admin' || record.superAdmin === true || roles.admin === true;
}

function applySearch(query: Query, field: string, search: string) {
  if (!search) return query;
  return query.orderBy(field).startAt(search).endAt(`${search}\uf8ff`);
}

async function readAdminOverviewMetrics(adminUid: string) {
  const db = getAdminDb();
  const [users, adminProfiles, currentAdminProfile, sellers, products, applications, reports, solutions] = await Promise.all([
    db.collection('users').count().get(),
    db.collection('users').where('role', '==', 'Admin').count().get(),
    db.collection('users').doc(adminUid).get(),
    db.collection('sellers').count().get(),
    db.collectionGroup('products').count().get(),
    db.collection('sellerApplications').count().get(),
    db.collection('reports').count().get(),
    db.collection('solutions').count().get(),
  ]);
  const [activeSellers, pendingApplications, openReports] = await Promise.all([
    db.collection('sellers').where('status', '==', 'active').count().get(),
    db.collection('sellerApplications').where('status', 'in', ['pending', 'under-review']).count().get(),
    db.collection('reports').where('status', 'in', ['open', 'pending', 'under-review']).count().get(),
  ]);
  return {
    users: Math.max(0, users.data().count - adminProfiles.data().count - (currentAdminProfile.exists && !isAdminProfile({ id: currentAdminProfile.id, ...(currentAdminProfile.data() || {}) }) ? 1 : 0)),
    sellers: sellers.data().count,
    products: products.data().count,
    applications: applications.data().count,
    reports: reports.data().count,
    solutions: solutions.data().count,
    activeSellers: activeSellers.data().count,
    pendingApplications: pendingApplications.data().count,
    openReports: openReports.data().count,
  };
}

export async function getAdminData(view: AdminView = 'overview', search = '', pageSize = 25) {
  const adminIdentity = await requireSuperAdmin();
  const db = getAdminDb();
  const limit = safePageSize(pageSize);
  const normalizedSearch = search.trim().slice(0, 80);

  if (view === 'products') {
    let query = db.collectionGroup('products').limit(limit);
    if (normalizedSearch) query = applySearch(query, 'name', normalizedSearch).limit(limit);
    const snapshot = await query.get();
    return { records: snapshot.docs.map((document) => ({ id: document.id, sellerId: document.ref.parent.parent?.id || '', ...(serialize(document.data()) as Record<string, unknown>) })) as AdminDataRecord[], hasMore: snapshot.size === limit };
  }

  if (view === 'solutions') {
    let query: Query = db.collection('solutions');
    if (normalizedSearch) {
      query = query.orderBy('name').startAt(normalizedSearch).endAt(`${normalizedSearch}\uf8ff`);
    } else {
      query = query.orderBy('updatedAt', 'desc');
    }
    const snapshot = await query.limit(limit).get();
    return { records: serializeDocs(snapshot), hasMore: snapshot.size === limit };
  }

  if (view === 'users') {
    let userQuery: Query = db.collection('users');
    if (normalizedSearch) userQuery = applySearch(userQuery, 'email', normalizedSearch);
    const records: AdminDataRecord[] = [];
    let cursor;
    let hasMorePages = true;
    while (records.length <= limit && hasMorePages) {
      let pageQuery = userQuery.limit(100);
      if (cursor) pageQuery = pageQuery.startAfter(cursor);
      const page = await pageQuery.get();
      if (page.empty) break;
      records.push(...serializeDocs(page).filter((record) => record.id !== adminIdentity.uid && !isAdminProfile(record)));
      cursor = page.docs[page.docs.length - 1];
      hasMorePages = page.size === 100;
    }
    return { records: records.slice(0, limit), hasMore: records.length > limit || hasMorePages };
  }

  const collectionName = view === 'sellers' ? 'sellers' : view === 'applications' ? 'sellerApplications' : 'reports';
  let query = db.collection(collectionName).limit(limit);
  if (normalizedSearch) query = applySearch(query, 'name', normalizedSearch).limit(limit);
  const snapshot = await query.get();
  return { records: serializeDocs(snapshot), hasMore: snapshot.size === limit };
}

export async function getAdminOverview() {
  const adminIdentity = await requireSuperAdmin();
  return readAdminOverviewMetrics(adminIdentity.uid);
}

export async function getAdminDashboardOverviewData() {
  const adminIdentity = await requireSuperAdmin();
  const db = getAdminDb();
  const [metrics, sellers, applications, users, products, reports, solutions] = await Promise.all([
    readAdminOverviewMetrics(adminIdentity.uid),
    db.collection('sellers').limit(6).get(),
    db.collection('sellerApplications').limit(6).get(),
    db.collection('users').limit(24).get(),
    db.collectionGroup('products').limit(6).get(),
    db.collection('reports').limit(6).get(),
    db.collection('solutions').limit(6).get(),
  ]);

  return {
    users: serializeDocs(users).filter((record) => record.id !== adminIdentity.uid && !isAdminProfile(record)).slice(0, 6),
    sellers: serializeDocs(sellers),
    products: products.docs.map((document) => ({
      id: document.id,
      sellerId: document.ref.parent.parent?.id || '',
      ...(serialize(document.data()) as Record<string, unknown>),
    })) as AdminDataRecord[],
    applications: serializeDocs(applications),
    reports: serializeDocs(reports),
    solutions: serializeDocs(solutions),
    metrics,
  };
}

export async function getAdminActivity() {
  await requireSuperAdmin();
  const snapshot = await getAdminDb()
    .collection('adminAuditLogs')
    .orderBy('timestamp', 'desc')
    .limit(100)
    .get();
  return serializeDocs(snapshot);
}

export async function getAdminAnalytics(
  period: AdminAnalyticsPeriod = '30d',
  filters: Partial<AdminAnalyticsFilters> = {},
) {
  await requireSuperAdmin();
  const normalized = normalizeAdminAnalyticsFilters(period, filters);
  return loadAdminAnalytics(period, normalized);
}

export async function getAdminAnalyticsOrderRows(
  period: AdminAnalyticsPeriod = '30d',
  filters: Partial<AdminAnalyticsFilters> = {},
) {
  await requireSuperAdmin();
  const normalized = normalizeAdminAnalyticsFilters(period, filters);
  return loadAdminAnalyticsOrderRows(period, normalized);
}
