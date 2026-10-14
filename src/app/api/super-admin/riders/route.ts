import { FieldPath } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifySuperAdminSession } from '@/lib/server/admin-auth';
import { publicRiderProfile } from '@/lib/server/rider-management';

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 50;

function decodeCursor(value: string | null) {
  if (!value) return null;
  try {
    const id = Buffer.from(value, 'base64url').toString('utf8');
    return /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function searchable(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 40);
}

export async function GET(request: Request) {
  try {
    const admin = await verifySuperAdminSession();
    if (!admin) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 401 });
    const url = new URL(request.url);
    const requestedSize = Number(url.searchParams.get('limit'));
    const pageSize = Number.isInteger(requestedSize) && requestedSize > 0
      ? Math.min(requestedSize, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;
    const cursorId = decodeCursor(url.searchParams.get('cursor'));
    if (url.searchParams.has('cursor') && !cursorId) return NextResponse.json({ error: 'Invalid page cursor.' }, { status: 400 });
    const search = searchable(url.searchParams.get('search') || '');
    if (url.searchParams.get('search') && !search) return NextResponse.json({ error: 'Search must include a letter or number.' }, { status: 400 });
    const applicationStatus = url.searchParams.get('applicationStatus') || '';
    const verificationStatus = url.searchParams.get('verificationStatus') || '';
    const accountStatus = url.searchParams.get('accountStatus') || '';
    const validStatuses = ['pending', 'under_review', 'changes_requested', 'approved', 'rejected', 'suspended'];
    const validVerificationStatuses = ['unconfigured', 'under_review', 'incomplete', 'verified'];
    const validAccountStatuses = ['pending', 'active', 'inactive', 'suspended'];
    if (applicationStatus && !validStatuses.includes(applicationStatus)) return NextResponse.json({ error: 'Invalid application status filter.' }, { status: 400 });
    if (verificationStatus && !validVerificationStatuses.includes(verificationStatus)) return NextResponse.json({ error: 'Invalid document status filter.' }, { status: 400 });
    if (accountStatus && !validAccountStatuses.includes(accountStatus)) return NextResponse.json({ error: 'Invalid rider account status filter.' }, { status: 400 });

    const db = getAdminDb();
    const base = db.collection('riderProfiles')
      .orderBy('submittedAt', 'desc')
      .orderBy(FieldPath.documentId(), 'desc');
    const cursorSnapshot = cursorId ? await db.collection('riderProfiles').doc(cursorId).get() : null;
    if (cursorId && !cursorSnapshot?.exists) return NextResponse.json({ error: 'Page cursor is no longer available. Refresh the directory.' }, { status: 400 });

    const query = search ? base.where('searchPrefixes', 'array-contains', search) : base;

    const rows: Array<{ id: string; profile: NonNullable<ReturnType<typeof publicRiderProfile>>; data: FirebaseFirestore.DocumentData; ref: FirebaseFirestore.DocumentReference }> = [];
    let scanCursor = cursorSnapshot;
    let hasMore = false;
    let scanned = 0;
    const fetchCount = Math.min(100, Math.max(pageSize + 1, 50));
    while (rows.length <= pageSize && scanned < 500) {
      let batchQuery = query.limit(fetchCount);
      if (scanCursor) batchQuery = batchQuery.startAfter(scanCursor);
      const batch = await batchQuery.get();
      if (batch.empty) break;
      for (const document of batch.docs) {
        scanCursor = document;
        scanned += 1;
        const data = document.data();
        const profile = publicRiderProfile(data);
        if (!profile) continue;
        if (applicationStatus && profile.status !== applicationStatus) continue;
        if (verificationStatus && profile.documentVerificationStatus !== verificationStatus) continue;
        if (accountStatus && profile.accountStatus !== accountStatus) continue;
        rows.push({ id: document.id, profile, data, ref: document.ref });
        if (rows.length > pageSize) {
          hasMore = true;
          break;
        }
      }
      if (hasMore || batch.size < fetchCount) break;
    }
    if (!hasMore && scanned >= 500) hasMore = true;

    const visibleRows = rows.slice(0, pageSize);
    const nextRecordId = rows.length > pageSize ? visibleRows[visibleRows.length - 1]?.id : hasMore ? scanCursor?.id : null;
    const nextCursor = hasMore && nextRecordId
      ? Buffer.from(nextRecordId).toString('base64url')
      : null;
    const [total, pending, corrections, approved, rejected, suspended] = await Promise.all([
      db.collection('riderProfiles').count().get(),
      db.collection('riderProfiles').where('status', 'in', ['pending', 'under_review']).count().get(),
      db.collection('riderProfiles').where('status', '==', 'changes_requested').count().get(),
      db.collection('riderProfiles').where('status', '==', 'approved').count().get(),
      db.collection('riderProfiles').where('status', '==', 'rejected').count().get(),
      db.collection('riderProfiles').where('accountStatus', '==', 'suspended').count().get(),
    ]);
    return NextResponse.json({
      records: visibleRows.map(({ id, profile }) => ({ id, ...profile })),
      nextCursor,
      counts: {
        total: total.data().count,
        pending: pending.data().count,
        changesRequested: corrections.data().count,
        approved: approved.data().count,
        rejected: rejected.data().count,
        suspended: suspended.data().count,
      },
    }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Super Admin')) {
      return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 403 });
    }
    console.error('Unable to load Super Admin rider directory:', error);
    return NextResponse.json({ error: 'Unable to load rider directory.' }, { status: 500 });
  }
}
