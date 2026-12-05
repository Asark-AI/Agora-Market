import { FirebaseError } from 'firebase/app';
import {
  getMultiFactorResolver,
  signInWithEmailAndPassword,
  TotpMultiFactorGenerator,
  type Auth,
  type MultiFactorError,
  type MultiFactorResolver,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { hasTotpSecondFactor } from '@/lib/admin-mfa';

export type AdminSignInResult =
  | { status: 'signed-in'; user: User }
  | { status: 'totp-required'; resolver: MultiFactorResolver };

function isMultiFactorRequired(error: unknown): error is MultiFactorError {
  return error instanceof FirebaseError && error.code === 'auth/multi-factor-auth-required';
}

export async function beginAdminSignIn(
  auth: Auth,
  email: string,
  password: string,
): Promise<AdminSignInResult> {
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return { status: 'signed-in', user: credential.user };
  } catch (error) {
    if (!isMultiFactorRequired(error)) throw error;
    return {
      status: 'totp-required',
      resolver: getMultiFactorResolver(auth, error),
    };
  }
}

export async function completeTotpSignIn(
  resolver: MultiFactorResolver,
  code: string,
): Promise<UserCredential> {
  const normalizedCode = code.trim();
  if (!/^\d{6}$/.test(normalizedCode)) {
    throw new Error('Enter the six-digit code from your authenticator app.');
  }

  const hint = resolver.hints.find(
    (factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID,
  );
  if (!hint) {
    throw new Error('No authenticator app is enrolled on this account. Contact Agora support.');
  }

  const assertion = TotpMultiFactorGenerator.assertionForSignIn(hint.uid, normalizedCode);
  return resolver.resolveSignIn(assertion);
}

export async function createAdminSession(user: User) {
  const { claims } = await user.getIdTokenResult(true);
  if (
    claims.role !== 'super_admin'
    || claims.email_verified !== true
    || !hasTotpSecondFactor(claims)
  ) {
    throw new Error('A verified Super Admin sign-in with an authenticator code is required.');
  }

  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/auth/session', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('Admin sign-in could not be verified. Try again or contact Agora support.');
  }
}
