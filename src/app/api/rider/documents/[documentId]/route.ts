import { getStorage } from 'firebase-admin/storage';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  requireRiderIdentity,
  RIDER_DOCUMENT_CONTENT_TYPES,
  RIDER_DOCUMENT_MAX_BYTES,
  RiderRequestError,
  type RiderDocument,
} from '@/lib/server/rider-management';

type Params = { params: Promise<{ documentId: string }> };

export async function GET(request: Request, context: Params) {
  let uid: string;
  try {
    uid = (await requireRiderIdentity(request)).uid;
  } catch (error) {
    const status = error instanceof RiderRequestError ? error.status : 401;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Authentication is required.' }, { status });
  }

  const { documentId } = await context.params;
  if (!/^[a-f0-9-]{36}$/.test(documentId)) {
    return NextResponse.json({ error: 'Invalid rider document reference.' }, { status: 400 });
  }

  try {
    const snapshot = await getAdminDb().collection('riderProfiles').doc(uid).get();
    const documents = Array.isArray(snapshot.data()?.documents) ? snapshot.data()?.documents as RiderDocument[] : [];
    const document = documents.find((entry) => entry.id === documentId);
    if (!document || document.storagePath !== `rider-private/${uid}/${documentId}`) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const file = getStorage().bucket().file(document.storagePath);
    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size);
    if (!RIDER_DOCUMENT_CONTENT_TYPES.includes(document.contentType) || metadata.contentType !== document.contentType
      || !Number.isSafeInteger(size) || size < 1 || size > RIDER_DOCUMENT_MAX_BYTES) {
      return NextResponse.json({ error: 'Document is unavailable for secure download.' }, { status: 415 });
    }

    const [bytes] = await file.download();
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': document.contentType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `attachment; filename="${documentId}"`,
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    console.error('Unable to securely stream rider-owned document:', error);
    return NextResponse.json({ error: 'Unable to load this document.' }, { status: 500 });
  }
}
