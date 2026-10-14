import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { missingMandatoryRiderRequirements } from '@/lib/rider-application';
import { verifySuperAdminSession } from '@/lib/server/admin-auth';
import { writeAuditLogInTransaction } from '@/lib/server/admin-audit';
import {
  assertSameAppOrigin,
  getRiderRequirements,
  parseRiderRequirements,
  publicRiderProfile,
  RiderRequestError,
  riderStatus,
  type RiderDocument,
} from '@/lib/server/rider-management';

type Params = { params: Promise<{ uid: string }> };

function checkedReason(value: unknown) {
  if (typeof value !== 'string' || value.trim().length < 5 || value.trim().length > 500) {
    throw new RiderRequestError('A reason between 5 and 500 characters is required.');
  }
  return value.trim();
}

export async function GET(_request: Request, context: Params) {
  try {
    if (!await verifySuperAdminSession()) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 401 });
    const { uid } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new RiderRequestError('Invalid rider ID.');
    const snapshot = await getAdminDb().collection('riderProfiles').doc(uid).get();
    if (!snapshot.exists) return NextResponse.json({ error: 'Rider application not found.' }, { status: 404 });
    const data = snapshot.data();
    const profile = publicRiderProfile(data);
    return NextResponse.json({ rider: {
      id: uid,
      ...profile,
      reviewHistory: Array.isArray(data?.reviewHistory) ? data.reviewHistory.map((entry: Record<string, unknown>) => ({
        action: entry.action,
        reason: entry.reason,
        adminUid: entry.adminUid || null,
        at: entry.at && typeof (entry.at as { toDate?: unknown }).toDate === 'function'
          ? (entry.at as { toDate: () => Date }).toDate().toISOString()
          : entry.at || null,
      })) : [],
    }, requirements: await getRiderRequirements() }, {
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  } catch (error) {
    const status = error instanceof RiderRequestError ? error.status : 500;
    if (status === 500) console.error('Unable to load rider detail:', error);
    return NextResponse.json({ error: status === 500 ? 'Unable to load rider detail.' : error instanceof Error ? error.message : 'Unauthorized.' }, { status });
  }
}

export async function POST(request: Request, context: Params) {
  try {
    assertSameAppOrigin(request);
    const admin = await verifySuperAdminSession();
    if (!admin) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 401 });
    const { uid } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new RiderRequestError('Invalid rider ID.');
    const body = await request.json() as { action?: unknown; reason?: unknown; documentId?: unknown; decision?: unknown };
    const action = typeof body.action === 'string' ? body.action : '';
    const reason = checkedReason(body.reason);
    const db = getAdminDb();
    const profileRef = db.collection('riderProfiles').doc(uid);
    const now = new Date();

    await db.runTransaction(async (transaction) => {
      const configSnapshot = await transaction.get(db.collection('systemSettings').doc('riderVerification'));
      const requirements = parseRiderRequirements(configSnapshot.data()?.requirements);
      const snapshot = await transaction.get(profileRef);
      const data = snapshot.data();
      if (!snapshot.exists || !data) throw new RiderRequestError('Rider application not found.', 404);
      const status = riderStatus(data);
      const documents = (Array.isArray(data.documents) ? data.documents : []) as RiderDocument[];
      let nextStatus = status;
      let nextAccountStatus = typeof data.accountStatus === 'string' ? data.accountStatus : status === 'approved' ? 'active' : status === 'suspended' ? 'suspended' : 'pending';
      let nextVerificationStatus = typeof data.documentVerificationStatus === 'string' ? data.documentVerificationStatus : 'unconfigured';
      let nextDocuments = documents;
      const history = Array.isArray(data.reviewHistory) ? data.reviewHistory : [];
      const updates: Record<string, unknown> = { updatedAt: now };
      let auditAction: 'RIDER_DOCUMENT_REVIEWED' | 'RIDER_CORRECTIONS_REQUESTED' | 'RIDER_APPLICATION_APPROVED' | 'RIDER_APPLICATION_REJECTED' | 'RIDER_ACCOUNT_SUSPENDED' | 'RIDER_ACCOUNT_REACTIVATED';

      if (action === 'review_document') {
        const documentId = typeof body.documentId === 'string' ? body.documentId : '';
        const decision = body.decision;
        if (!/^[a-f0-9-]{36}$/.test(documentId) || !['accepted', 'rejected', 'replacement_required'].includes(String(decision))) {
          throw new RiderRequestError('Choose a valid document and review outcome.');
        }
        if (!['pending', 'changes_requested', 'rejected', 'under_review'].includes(status)) {
          throw new RiderRequestError('Documents cannot be reviewed in the current application state.', 409);
        }
        if (decision !== 'accepted' && reason.length < 5) throw new RiderRequestError('A reason is required when a document is not accepted.');
        const target = documents.find((document) => document.id === documentId);
        if (!target || target.status === 'accepted') throw new RiderRequestError('This document cannot be reviewed.', 409);
        nextDocuments = documents.map((document) => document.id === documentId
          ? { ...document, status: decision as RiderDocument['status'], reviewReason: decision === 'accepted' ? undefined : reason, reviewedAt: now }
          : document);
        if (decision !== 'accepted') {
          nextStatus = 'changes_requested';
          updates.status = nextStatus;
          updates.correctionReason = reason;
        }
        const outstanding = missingMandatoryRiderRequirements(requirements, nextDocuments).length > 0;
        nextVerificationStatus = requirements.some((item) => item.enabled && item.required)
          ? outstanding ? 'incomplete' : 'verified'
          : nextDocuments.some((document) => document.status === 'pending') ? 'under_review' : 'unconfigured';
        updates.documents = nextDocuments;
        updates.documentVerificationStatus = nextVerificationStatus;
        auditAction = 'RIDER_DOCUMENT_REVIEWED';
      } else if (action === 'request_corrections') {
        if (!['pending', 'under_review', 'changes_requested'].includes(status)) throw new RiderRequestError('Corrections cannot be requested in the current application state.', 409);
        nextStatus = 'changes_requested';
        updates.status = nextStatus;
        updates.correctionReason = reason;
        updates.rejectionReason = FieldValue.delete();
        auditAction = 'RIDER_CORRECTIONS_REQUESTED';
      } else if (action === 'approve') {
        if (!['pending', 'under_review', 'changes_requested'].includes(status)) throw new RiderRequestError('Only an application awaiting review can be approved.', 409);
        if (!data.name || !data.phone || !data.vehicleType || !data.vehicleRegistration) {
          throw new RiderRequestError('Required rider application information is incomplete.', 409);
        }
        const missing = missingMandatoryRiderRequirements(requirements, documents);
        if (missing.length) throw new RiderRequestError(`Approval is blocked: ${missing.map((item) => item.label).join(', ')} must be reviewed and accepted.`, 409);
        nextStatus = 'approved';
        nextAccountStatus = 'active';
        nextVerificationStatus = requirements.some((item) => item.enabled && item.required) ? 'verified' : 'unconfigured';
        updates.status = nextStatus;
        updates.accountStatus = nextAccountStatus;
        updates.documentVerificationStatus = nextVerificationStatus;
        updates.isOnline = false;
        updates.correctionReason = FieldValue.delete();
        updates.rejectionReason = FieldValue.delete();
        auditAction = 'RIDER_APPLICATION_APPROVED';
      } else if (action === 'reject') {
        if (!['pending', 'under_review', 'changes_requested'].includes(status)) throw new RiderRequestError('Only an application awaiting review can be rejected.', 409);
        nextStatus = 'rejected';
        nextAccountStatus = 'inactive';
        updates.status = nextStatus;
        updates.accountStatus = nextAccountStatus;
        updates.rejectionReason = reason;
        updates.isOnline = false;
        auditAction = 'RIDER_APPLICATION_REJECTED';
      } else if (action === 'suspend') {
        if (status !== 'approved' || nextAccountStatus === 'suspended') throw new RiderRequestError('Only an active approved rider can be suspended.', 409);
        nextAccountStatus = 'suspended';
        updates.accountStatus = nextAccountStatus;
        updates.isOnline = false;
        auditAction = 'RIDER_ACCOUNT_SUSPENDED';
      } else if (action === 'reactivate') {
        if (!((status === 'approved' && nextAccountStatus === 'suspended') || status === 'suspended')) throw new RiderRequestError('Only a suspended approved rider can be reactivated.', 409);
        const missing = missingMandatoryRiderRequirements(requirements, documents);
        if (missing.length) throw new RiderRequestError(`Reactivation is blocked: ${missing.map((item) => item.label).join(', ')} must be reviewed again.`, 409);
        nextAccountStatus = 'active';
        nextStatus = 'approved';
        updates.status = nextStatus;
        updates.accountStatus = nextAccountStatus;
        auditAction = 'RIDER_ACCOUNT_REACTIVATED';
      } else {
        throw new RiderRequestError('Unknown rider review action.');
      }

      updates.reviewHistory = [...history, { action, reason, adminUid: admin.uid, at: now }].slice(-100);
      transaction.update(profileRef, updates);
      writeAuditLogInTransaction(transaction, {
        admin,
        action: auditAction,
        targetType: 'rider',
        targetId: uid,
        reason,
        success: true,
        metadata: {
          previousStatus: status,
          newStatus: nextStatus,
          previousAccountStatus: data.accountStatus || 'pending',
          newAccountStatus: nextAccountStatus,
          ...(action === 'review_document' ? { documentId: body.documentId, decision: body.decision } : {}),
        },
      });
    });

    const updated = await profileRef.get();
    return NextResponse.json({ rider: { id: uid, ...publicRiderProfile(updated.data()) } });
  } catch (error) {
    const status = error instanceof RiderRequestError ? error.status : 500;
    if (status === 500) console.error('Unable to apply rider review action:', error);
    return NextResponse.json({ error: status === 500 ? 'Unable to apply rider review action.' : error instanceof Error ? error.message : 'Unauthorized.' }, { status });
  }
}
