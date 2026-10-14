import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifySuperAdminSession } from '@/lib/server/admin-auth';
import { writeAuditLogInTransaction } from '@/lib/server/admin-audit';
import { assertSameAppOrigin, getRiderRequirements, RiderRequestError, validateRequirements } from '@/lib/server/rider-management';

export async function GET() {
  try {
    if (!await verifySuperAdminSession()) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 401 });
    return NextResponse.json({ requirements: await getRiderRequirements() }, {
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Super Admin')) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 403 });
    console.error('Unable to load rider verification settings:', error);
    return NextResponse.json({ error: 'Unable to load verification settings.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    assertSameAppOrigin(request);
    const admin = await verifySuperAdminSession();
    if (!admin) return NextResponse.json({ error: 'Super Admin access is required.' }, { status: 401 });
    const body = await request.json() as { requirements?: unknown };
    const requirements = validateRequirements(body.requirements);
    const db = getAdminDb();
    await db.runTransaction(async (transaction) => {
      transaction.set(db.collection('systemSettings').doc('riderVerification'), {
        requirements,
        updatedAt: new Date(),
        updatedBy: admin.uid,
      }, { merge: true });
      writeAuditLogInTransaction(transaction, {
        admin,
        action: 'RIDER_REQUIREMENTS_UPDATED',
        targetType: 'rider-verification-config',
        targetId: 'riderVerification',
        reason: 'Super Admin updated configurable rider document requirements.',
        success: true,
        metadata: { requirementCount: requirements.length, mandatoryCount: requirements.filter((item) => item.enabled && item.required).length },
      });
    });
    return NextResponse.json({ requirements });
  } catch (error) {
    if (error instanceof RiderRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Unable to update rider verification settings:', error);
    return NextResponse.json({ error: 'Unable to update verification settings.' }, { status: 500 });
  }
}
