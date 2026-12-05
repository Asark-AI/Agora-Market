import 'server-only';

import { getAdminAuth } from '@/lib/firebase-admin';
import { RateLimitError } from '@/lib/server/rate-limit';
import type { DecodedIdToken } from 'firebase-admin/auth';

export class EmailOtpRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = 'server_error',
    readonly retryAfterSeconds?: number,
    readonly requiresOtp = false,
  ) {
    super(message);
    this.name = 'EmailOtpRequestError';
  }
}

export async function requireEmailOtpIdentity(
  request: Request,
  options: { allowVerified?: boolean } = {},
): Promise<DecodedIdToken & { email: string }> {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    throw new EmailOtpRequestError('Authentication is required.', 401, 'authentication_required');
  }

  let identity: DecodedIdToken;
  try {
    identity = await getAdminAuth().verifyIdToken(authorization.slice(7), true);
  } catch {
    throw new EmailOtpRequestError('Authentication is required.', 401, 'authentication_required');
  }

  if (identity.role === 'super_admin' || identity.superAdmin === true) {
    throw new EmailOtpRequestError('This account cannot use marketplace email verification.', 403, 'not_allowed');
  }
  const pendingOtp = identity.agora_email_otp_required === true
    && identity.agora_email_otp_verified !== true;
  if (!options.allowVerified && identity.email_verified === true && !pendingOtp) {
    throw new EmailOtpRequestError('This email address is already verified.', 409, 'already_verified');
  }
  if (typeof identity.email !== 'string' || !identity.email) {
    throw new EmailOtpRequestError('This account does not have an email address to verify.', 400, 'email_missing');
  }

  return { ...identity, email: identity.email };
}

export function emailOtpErrorResponse(error: unknown) {
  if (error instanceof RateLimitError) {
    return Response.json(
      { error: error.message, code: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(error.retryAfterSeconds) } },
    );
  }
  if (error instanceof EmailOtpRequestError) {
    const headers = error.retryAfterSeconds
      ? { 'Retry-After': String(error.retryAfterSeconds) }
      : undefined;
    return Response.json(
      {
        error: error.message,
        code: error.code,
        ...(error.requiresOtp ? { requiresOtp: true } : {}),
      },
      { status: error.status, ...(headers ? { headers } : {}) },
    );
  }
  console.error('Email verification request failed.', {
    name: error instanceof Error ? error.name : 'UnknownError',
  });
  return Response.json(
    { error: 'Unable to complete email verification. Please try again.', code: 'server_error' },
    { status: 500 },
  );
}
