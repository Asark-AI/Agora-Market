import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { randomUUID } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { enforceActorRateLimit, RateLimitError } from '@/lib/server/rate-limit';
import {
  getRiderRequirements,
  publicRiderProfile,
  parseRiderRequirements,
  requireRiderIdentity,
  RIDER_DOCUMENT_CONTENT_TYPES,
  RIDER_DOCUMENT_MAX_BYTES,
  RiderRequestError,
  validateRiderDocumentBytes,
  riderStatus,
  type RiderDocument,
} from '@/lib/server/rider-management';

const safePath = (uid: string, path: unknown): path is string =>
  typeof path === 'string' && new RegExp(`^rider-private/${uid}/[a-f0-9-]{36}$`).test(path);

export async function POST(request: Request) {
  let identity: DecodedIdToken;
  try {
    identity = await requireRiderIdentity(request);
  } catch (error) {
    const status = error instanceof RiderRequestError ? error.status : 401;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Authentication is required.' }, { status });
  }
  try {
    await enforceActorRateLimit({ scope: 'rider-document-registration', actorId: identity.uid, limit: 12, windowMs: 60 * 60 * 1000 });
  } catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429 });
    console.error('Unable to enforce rider document upload rate limit:', error);
    return NextResponse.json({ error: 'Unable to prepare document upload.' }, { status: 500 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Upload a valid document using the application form.' }, { status: 400 });
  }
  const uid = identity.uid;
  const upload = form.get('file');
  const requirementId = form.get('requirementId');
  if (!(upload instanceof File) || typeof requirementId !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(requirementId)) {
    return NextResponse.json({ error: 'Choose a file and a valid document category.' }, { status: 400 });
  }
  if (upload.size < 1 || upload.size > RIDER_DOCUMENT_MAX_BYTES || !RIDER_DOCUMENT_CONTENT_TYPES.includes(upload.type as typeof RIDER_DOCUMENT_CONTENT_TYPES[number])) {
    return NextResponse.json({ error: 'Upload a PDF, JPEG, PNG, or WebP file up to 4 MB.' }, { status: 400 });
  }
  const safeName = upload.name.replace(/[\\/\r\n\0]/g, '').trim().slice(0, 120);
  if (!safeName) return NextResponse.json({ error: 'The original file name is invalid.' }, { status: 400 });
  const profileRef = getAdminDb().collection('riderProfiles').doc(uid);
  let initialProfile: DocumentSnapshot;
  try {
    const requirements = await getRiderRequirements();
    if (requirementId !== 'supporting_document' && !requirements.some((item) => item.id === requirementId && item.enabled)) {
      return NextResponse.json({ error: 'This document requirement is no longer available.' }, { status: 409 });
    }
    initialProfile = await profileRef.get();
  } catch (error) {
    console.error('Unable to validate rider document upload:', error);
    return NextResponse.json({ error: 'Unable to validate this document at the moment.' }, { status: 500 });
  }
  if (!initialProfile.exists || !['pending', 'changes_requested', 'rejected'].includes(riderStatus(initialProfile.data()))) {
    return NextResponse.json({ error: 'Documents can only be submitted for an active application or requested correction.' }, { status: 409 });
  }
  const bytes = Buffer.from(await upload.arrayBuffer());
  if (!validateRiderDocumentBytes(upload.type, bytes)) {
    return NextResponse.json({ error: 'The file contents do not match the allowed document type.' }, { status: 400 });
  }
  const documentId = randomUUID();
  const storagePath = `rider-private/${uid}/${documentId}`;
  const file = getStorage().bucket().file(storagePath);
  let stored = false;
  try {
    await file.save(bytes, { resumable: false, metadata: { contentType: upload.type } });
    stored = true;
    const document: RiderDocument = {
      id: documentId,
      requirementId,
      originalName: safeName,
      contentType: upload.type as RiderDocument['contentType'],
      size: bytes.byteLength,
      status: 'pending',
      submittedAt: new Date(),
      storagePath,
    };
    await getAdminDb().runTransaction(async (transaction) => {
      const [current, config] = await Promise.all([
        transaction.get(profileRef),
        transaction.get(getAdminDb().collection('systemSettings').doc('riderVerification')),
      ]);
      const currentRequirements = parseRiderRequirements(config.data()?.requirements);
      if (requirementId !== 'supporting_document' && !currentRequirements.some((item) => item.id === requirementId && item.enabled)) {
        throw new RiderRequestError('This document requirement changed while the upload was processing.', 409);
      }
      if (!current.exists || !['pending', 'changes_requested', 'rejected'].includes(riderStatus(current.data()))) {
        throw new RiderRequestError('The application changed while the document was being submitted.', 409);
      }
      const documents = Array.isArray(current.data()?.documents) ? current.data()?.documents as RiderDocument[] : [];
      if (documents.some((entry) => entry.requirementId === requirementId && ['pending', 'accepted'].includes(entry.status))) {
        throw new RiderRequestError('A document for this requirement is already submitted. Ask an administrator to request a replacement.', 409);
      }
      transaction.update(profileRef, {
        documents: [...documents, document],
        documentVerificationStatus: 'under_review',
        updatedAt: new Date(),
        reviewHistory: FieldValue.arrayUnion({
          action: documents.some((entry) => entry.requirementId === requirementId) ? 'document_replaced' : 'document_submitted',
          reason: 'Applicant submitted a document for administrative review.',
          at: document.submittedAt,
        }),
      });
    });
    const saved = await profileRef.get();
    return NextResponse.json({ profile: publicRiderProfile(saved.data()) }, { status: 201 });
  } catch (error) {
    try {
      if (stored) await file.delete({ ignoreNotFound: true });
    } catch (cleanupError) {
      console.error('Unable to remove unregistered rider document:', cleanupError);
    }
    if (error instanceof RiderRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Unable to register rider document:', error);
    return NextResponse.json({ error: 'Unable to register this document. Please try again.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const identity = await requireRiderIdentity(request);
    const body = await request.json() as { documentId?: unknown };
    const documentId = typeof body.documentId === 'string' ? body.documentId : '';
    if (!/^[a-f0-9-]{36}$/.test(documentId)) throw new RiderRequestError('Invalid document ID.');
    const db = getAdminDb();
    const profileRef = db.collection('riderProfiles').doc(identity.uid);
    let targetPath = '';
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(profileRef);
      const data = snapshot.data();
      if (!snapshot.exists || !['pending', 'changes_requested', 'rejected'].includes(riderStatus(data))) {
        throw new RiderRequestError('Documents cannot be changed in the current application state.', 409);
      }
      const documents = Array.isArray(data?.documents) ? data.documents as RiderDocument[] : [];
      const target = documents.find((document) => document.id === documentId);
      if (!target || target.status === 'accepted') throw new RiderRequestError('This document cannot be removed.', 409);
      targetPath = target.storagePath;
      transaction.update(profileRef, {
        documents: documents.filter((document) => document.id !== documentId),
        documentVerificationStatus: documents.some((document) => document.id !== documentId) ? 'under_review' : 'unconfigured',
        updatedAt: new Date(),
        reviewHistory: FieldValue.arrayUnion({ action: 'document_removed', reason: 'Applicant replaced a document.', at: new Date() }),
      });
    });
    if (safePath(identity.uid, targetPath)) await getStorage().bucket().file(targetPath).delete({ ignoreNotFound: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof RiderRequestError ? error.status : 500;
    if (!(error instanceof RiderRequestError)) console.error('Unable to remove rider document:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to remove document.' }, { status });
  }
}
