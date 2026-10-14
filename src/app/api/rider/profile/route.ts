import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { canResubmitRiderApplication } from '@/lib/rider-application';
import { requireApprovedRider } from '@/lib/server/authorization';
import { enforceActorRateLimit, RateLimitError } from '@/lib/server/rate-limit';
import {
  getRiderRequirements,
  normalizeRiderName,
  publicRiderProfile,
  requireRiderIdentity,
  RiderRequestError,
  riderSearchPrefixes,
  riderStatus,
  validateRiderApplication,
} from '@/lib/server/rider-management';
import type { DecodedIdToken } from 'firebase-admin/auth';

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof RiderRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429 });
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const identity = await requireRiderIdentity(request);
    const [snapshot, requirements] = await Promise.all([
      getAdminDb().collection('riderProfiles').doc(identity.uid).get(),
      getRiderRequirements(),
    ]);
    return NextResponse.json({ profile: publicRiderProfile(snapshot.data()), requirements });
  } catch (error) {
    return errorResponse(error, 'Unable to load rider application.');
  }
}

export async function POST(request: Request) {
  try {
    const identity = await requireRiderIdentity(request);
    await enforceActorRateLimit({ scope: 'rider-application', actorId: identity.uid, limit: 5, windowMs: 15 * 60 * 1000 });
    const body = await request.json() as Record<string, unknown>;
    if (body.declarationAccepted !== true) throw new RiderRequestError('Confirm the application declaration before submitting.');
    const application = validateRiderApplication(body);
    const uid = identity.uid;
    const profileRef = getAdminDb().collection('riderProfiles').doc(uid);
    const name = normalizeRiderName(application.name);
    const now = new Date();

    await getAdminDb().runTransaction(async (transaction) => {
      const existing = await transaction.get(profileRef);
      const previous = existing.data();
      const status = riderStatus(previous);
      if (existing.exists && !canResubmitRiderApplication(status)) {
        throw new RiderRequestError('An application already exists. Its current status is shown below.', 409);
      }
      if (previous?.accountStatus === 'suspended') {
        throw new RiderRequestError('A suspended rider account cannot submit a new application.', 409);
      }
      const existingDocuments = Array.isArray(previous?.documents) ? previous.documents : [];
      const retained = existingDocuments.filter((document: Record<string, unknown>) =>
        ['accepted', 'pending'].includes(String(document.status)) && typeof document.storagePath === 'string'
      );
      transaction.set(profileRef, {
        userId: uid,
        riderType: previous?.riderType || 'AGORA',
        status: 'pending',
        documentVerificationStatus: retained.length ? 'under_review' : 'unconfigured',
        accountStatus: 'pending',
        isOnline: false,
        ...application,
        name,
        searchPrefixes: riderSearchPrefixes(name, application.phone, application.vehicleRegistration, uid),
        declarationAcceptedAt: now,
        declarationVersion: 'rider-application-v1',
        documents: retained,
        correctionReason: FieldValue.delete(),
        rejectionReason: FieldValue.delete(),
        submittedAt: existing.exists ? previous?.submittedAt || now : now,
        updatedAt: now,
        reviewHistory: FieldValue.arrayUnion({
          action: existing.exists ? 'resubmitted' : 'submitted',
          reason: existing.exists ? 'Applicant resubmitted requested corrections.' : 'Application submitted.',
          at: now,
        }),
      }, { merge: true });
    });

    const saved = await profileRef.get();
    return NextResponse.json({ profile: publicRiderProfile(saved.data()) }, { status: 201 });
  } catch (error) {
    return errorResponse(error, 'Unable to submit rider application.');
  }
}

export async function PATCH(request: Request) {
  try {
    const identity: DecodedIdToken = await requireRiderIdentity(request);
    const rider = await requireApprovedRider(identity);
    const body = await request.json() as { isOnline?: unknown };
    if (typeof body.isOnline !== 'boolean') {
      return NextResponse.json({ error: 'Availability must be true or false.' }, { status: 400 });
    }

    await getAdminDb().runTransaction(async (transaction) => {
      const current = await transaction.get(rider.ref);
      if (current.data()?.status !== 'approved' || current.data()?.accountStatus === 'suspended' || current.data()?.accountStatus === 'inactive') {
        throw new RiderRequestError('This rider account is not active.', 403);
      }
      transaction.update(rider.ref, { isOnline: body.isOnline, updatedAt: new Date() });
    });
    const updated = await rider.ref.get();
    return NextResponse.json({ profile: publicRiderProfile(updated.data()) });
  } catch (error) {
    return errorResponse(error, 'Unable to update rider availability.');
  }
}
