import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { hasSuperAdminRole, SESSION_COOKIE } from '@/lib/server/admin-auth';
import type { DecodedIdToken } from 'firebase-admin/auth';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization');
  const idToken = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!idToken) {
    return NextResponse.json({ error: 'Authentication token is required.', code: 'authentication_required' }, { status: 401 });
  }

  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await getAdminAuth().verifyIdToken(idToken, true);
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error
      ? String(error.code)
      : '';
    const invalidTokenCodes = new Set([
      'auth/argument-error',
      'auth/id-token-expired',
      'auth/id-token-revoked',
      'auth/invalid-id-token',
      'auth/user-disabled',
      'auth/user-not-found',
    ]);
    if (invalidTokenCodes.has(code)) {
      return NextResponse.json({ error: 'Authentication token is invalid or expired.', code: 'authentication_required' }, { status: 401 });
    }
    console.error('Secure session token validation failed.', {
      name: error instanceof Error ? error.name : 'UnknownError',
      code: code || undefined,
    });
    return NextResponse.json({ error: 'Agora could not validate the session right now.', code: 'session_unavailable' }, { status: 503 });
  }

  if (hasSuperAdminRole(decodedToken) || decodedToken.superAdmin === true) {
    return NextResponse.json({ error: 'Super Admin accounts must use the separate admin sign-in.', code: 'not_allowed' }, { status: 403 });
  }
  if (decodedToken.email_verified !== true) {
    let seller;
    try {
      seller = await getAdminDb().collection('sellers')
        .where('userId', '==', decodedToken.uid)
        .limit(1)
        .get();
    } catch (error) {
      console.error('Secure session seller verification failed.', {
        name: error instanceof Error ? error.name : 'UnknownError',
      });
      return NextResponse.json({ error: 'Agora could not validate the session right now.', code: 'session_unavailable' }, { status: 503 });
    }
    if (seller.empty) {
      return NextResponse.json({ error: 'Verify your email before creating a secure session.', code: 'email_not_verified' }, { status: 403 });
    }
  }

  try {
    const sessionCookie = await getAdminAuth().createSessionCookie(idToken, { expiresIn: 5 * 24 * 60 * 60 * 1000 });
    const response = NextResponse.json({ ok: true, uid: decodedToken.uid });
    response.cookies.set(SESSION_COOKIE, sessionCookie, { ...cookieOptions, maxAge: 5 * 24 * 60 * 60 });
    return response;
  } catch (error) {
    console.error('Secure session cookie creation failed.', {
      name: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json({ error: 'Agora could not create the secure session right now.', code: 'session_unavailable' }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}
