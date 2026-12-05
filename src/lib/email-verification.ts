export type EmailVerificationErrorCode =
  | 'invalid_code'
  | 'expired_code'
  | 'rate_limited'
  | 'network_error'
  | 'server_error'
  | 'email_otp_not_configured'
  | 'session_error';

export function normalizeEmailOtpInput(value: string) {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function hasCompletedMarketplaceEmailOtp(
  claims: Record<string, unknown>,
  signInProvider?: string | null,
) {
  const firebase = claims.firebase;
  const identities = firebase && typeof firebase === 'object' && 'identities' in firebase
    ? firebase.identities
    : undefined;
  const hasGoogleIdentity = signInProvider === 'google.com'
    || Boolean(
      identities
      && typeof identities === 'object'
      && Object.prototype.hasOwnProperty.call(identities, 'google.com'),
    );
  const otpVerified = claims.agora_email_otp_verified === true;

  return (!hasGoogleIdentity || otpVerified)
    && (claims.agora_email_otp_required !== true || otpVerified);
}

export function secondsUntil(timestamp: number | null, now = Date.now()) {
  if (timestamp === null || !Number.isFinite(timestamp)) return 0;
  return Math.max(0, Math.ceil((timestamp - now) / 1000));
}

export function createResentOtpState(
  result: { expiresAt?: number; resendAfter?: number },
  now = Date.now(),
) {
  return {
    code: '',
    expiresAt: typeof result.expiresAt === 'number' && Number.isFinite(result.expiresAt)
      ? result.expiresAt
      : null,
    resendAfter: typeof result.resendAfter === 'number' && Number.isFinite(result.resendAfter)
      ? result.resendAfter
      : now + 60_000,
  };
}

export function getEmailVerificationErrorMessage(
  code: string | undefined,
  status?: number,
): string {
  switch (code) {
    case 'invalid_code':
      return 'That code is incorrect. Check it and try again.';
    case 'expired_code':
      return 'That code has expired. Request a new code to continue.';
    case 'rate_limited':
      return 'Too many attempts. Wait for the cooldown to finish before trying again.';
    case 'network_error':
      return 'We could not reach Agora. Check your connection, then check your verification status before retrying.';
    case 'session_error':
      return 'Your email is verified, but your secure session could not be started. Retry session setup without entering the code again.';
    case 'server_error':
      return 'Agora could not complete this request right now. Your code was not reported as incorrect; check your status or try again later.';
    case 'email_otp_not_configured':
      return 'Email verification is not configured right now. Contact Agora Support; verification links are not available.';
    default:
      if (status === 400) return 'The verification code could not be accepted.';
      if (status === 410) return 'That code has expired. Request a new code to continue.';
      if (status === 429) return 'Too many attempts. Wait for the cooldown to finish before trying again.';
      if (status !== undefined && status >= 500) {
        return 'Agora could not complete this request right now. Your code was not reported as incorrect; check your status or try again later.';
      }
      return 'We could not complete verification. Check your status before trying again.';
  }
}

export function acquireSubmissionLock(lock: { current: boolean }) {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

export async function restoreVerifiedSession<T extends { verified: boolean }>(
  readStatus: () => Promise<T>,
  initializeSession: () => Promise<void>,
) {
  const status = await readStatus();
  if (status.verified) await initializeSession();
  return status;
}

export async function retrySessionInitialization(
  initialize: () => Promise<void>,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) => new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  }),
) {
  const backoff = [350, 900];
  let lastError: unknown;

  for (let attempt = 0; attempt < backoff.length + 1; attempt += 1) {
    try {
      await initialize();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < backoff.length) await wait(backoff[attempt]);
    }
  }

  throw lastError;
}
