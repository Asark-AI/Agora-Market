'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LiquidLoader } from '@/components/liquid-loader';
import { AuthShell } from '@/components/auth-shell';
import { auth } from '@/lib/firebase';
import { useAuth, useAuthStore } from '@/hooks/use-auth';
import {
  acquireSubmissionLock,
  createResentOtpState,
  getEmailVerificationErrorMessage,
  normalizeEmailOtpInput,
  restoreVerifiedSession,
  retrySessionInitialization,
  secondsUntil,
} from '@/lib/email-verification';

type VerificationAction = 'checking' | 'verifying' | 'session' | 'resending' | null;
type VerificationStatus = {
  verified: boolean;
  expiresAt: number | null;
  resendAfter: number | null;
  codeStatus?: 'pending' | 'expired' | 'locked' | null;
};
type RequestFailure = Error & {
  code: string;
  status: number;
  retryAfterSeconds: number | null;
};

async function getRequestFailure(response: Response): Promise<RequestFailure> {
  const body: unknown = await response.json().catch(() => ({}));
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const retryHeader = Number(response.headers.get('Retry-After'));
  const failure = new Error(
    typeof data.error === 'string' ? data.error : 'The request could not be completed.',
  ) as RequestFailure;
  failure.code = typeof data.code === 'string' ? data.code : '';
  failure.status = response.status;
  failure.retryAfterSeconds = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : null;
  return failure;
}

function isNetworkFailure(error: unknown) {
  if (error instanceof TypeError) return true;
  return typeof error === 'object' && error !== null && 'code' in error
    && (error.code === 'auth/network-request-failed' || error.code === 'unavailable');
}

export default function VerifySignupEmailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { firebaseUser, seller, refreshAuthProfile } = useAuth();
  const email = searchParams.get('email') || firebaseUser?.email || auth?.currentUser?.email || '';
  const sendStatus = searchParams.get('send');
  const [verificationMethod, setVerificationMethod] = useState<'code' | 'link'>(searchParams.get('method') === 'link' ? 'link' : 'code');
  const [action, setAction] = useState<VerificationAction>(null);
  const [checkError, setCheckError] = useState('');
  const [errorCode, setErrorCode] = useState<string>();
  const [statusMessage, setStatusMessage] = useState('');
  const [code, setCode] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationOutcomeUnknown, setVerificationOutcomeUnknown] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [resendAfter, setResendAfter] = useState<number | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const verificationLock = useRef(false);
  const resendLock = useRef(false);
  const statusLock = useRef(false);
  const sessionLock = useRef(false);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  const expirySeconds = useMemo(() => secondsUntil(expiresAt, clock), [expiresAt, clock]);
  const cooldownSeconds = useMemo(() => secondsUntil(resendAfter, clock), [resendAfter, clock]);

  useEffect(() => {
    if (!email) router.replace('/sign-up');
  }, [email, router]);

  useEffect(() => {
    const updateClock = () => setClock(Date.now());
    const timer = window.setInterval(updateClock, 1000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  const establishMarketplaceSession = useCallback(async (
    currentUser: NonNullable<typeof firebaseUser>,
    emailConfirmed = true,
  ) => {
    if (sessionLock.current) return;
    sessionLock.current = true;
    setAction('session');
    setCheckError('');
    setErrorCode(undefined);
    setStatusMessage(emailConfirmed
      ? 'Email verified. Starting your secure Agora session.'
      : 'Starting your secure Agora session.');

    try {
      await retrySessionInitialization(async () => {
        await currentUser.reload();
        await currentUser.getIdToken(true);
        const tokenResult = await currentUser.getIdTokenResult();
        if (tokenResult.claims.role === 'super_admin' || tokenResult.claims.superAdmin === true) {
          if (auth) await signOut(auth);
          await fetch('/api/auth/session', { method: 'DELETE' });
          router.replace('/admin/sign-in');
          return;
        }

        const idToken = await currentUser.getIdToken();
        const response = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!response.ok) throw await getRequestFailure(response);
        const sessionResult = await response.json().catch(() => null) as { ok?: boolean } | null;
        if (sessionResult?.ok !== true) throw new Error('Secure session initialization was not confirmed.');

        await refreshAuthProfile(currentUser);
        const currentSeller = useAuthStore.getState().seller;
        router.replace(currentSeller
          ? ['approved', 'active'].includes(currentSeller.status) ? '/dashboard' : '/seller/application-status'
          : '/');
      });
    } catch (error) {
      console.error('Verified email session initialization failed.', {
        name: error instanceof Error ? error.name : 'UnknownError',
      });
      setErrorCode('session_error');
      setCheckError(emailConfirmed
        ? getEmailVerificationErrorMessage('session_error')
        : 'Your secure session could not be started. Retry session setup without signing in again.');
      setStatusMessage(emailConfirmed
        ? 'Your email is verified. Secure session setup needs another try.'
        : 'Secure session setup needs another try.');
    } finally {
      sessionLock.current = false;
      setAction(null);
    }
  }, [refreshAuthProfile, router]);

  const fetchVerificationStatus = useCallback(async (currentUser: NonNullable<typeof firebaseUser>) => {
    const idToken = await currentUser.getIdToken();
    const response = await fetch('/api/auth/email-otp/verify', {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!response.ok) throw await getRequestFailure(response);
    return await response.json() as VerificationStatus;
  }, []);

  const checkVerification = useCallback(async (showPendingMessage = true) => {
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser || !acquireSubmissionLock(statusLock)) return;

    if (showPendingMessage) setAction('checking');
    setCheckError('');
    setErrorCode(undefined);
    try {
      const status = await restoreVerifiedSession(
        () => fetchVerificationStatus(currentUser),
        async () => {
          setEmailVerified(true);
          await establishMarketplaceSession(currentUser);
        },
      );
      setVerificationOutcomeUnknown(false);
      setExpiresAt(status.expiresAt);
      setResendAfter(status.resendAfter);
      if (status.codeStatus === 'expired') {
        setErrorCode('expired_code');
        setCheckError(getEmailVerificationErrorMessage('expired_code'));
      } else if (status.codeStatus === 'locked') {
        setErrorCode('rate_limited');
        setCheckError(getEmailVerificationErrorMessage('rate_limited'));
      }

      if (!status.verified && showPendingMessage) {
        setStatusMessage(verificationMethod === 'link'
          ? 'Your email is not verified yet. Open the verification link, then check again.'
          : 'Your email is not verified yet. Enter the six-digit code to continue.');
      }
    } catch (error) {
      setErrorCode(isNetworkFailure(error) ? 'network_error' : 'server_error');
      setCheckError(getEmailVerificationErrorMessage(
        isNetworkFailure(error) ? 'network_error' : 'server_error',
      ));
    } finally {
      statusLock.current = false;
      if (showPendingMessage) setAction(null);
    }
  }, [establishMarketplaceSession, fetchVerificationStatus, firebaseUser, verificationMethod]);

  useEffect(() => {
    if (!firebaseUser && !auth?.currentUser) return;
    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') void checkVerification(false);
    };
    void checkVerification(false);
    const interval = window.setInterval(checkWhenVisible, 15_000);
    document.addEventListener('visibilitychange', checkWhenVisible);
    window.addEventListener('focus', checkWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', checkWhenVisible);
      window.removeEventListener('focus', checkWhenVisible);
    };
  }, [checkVerification, firebaseUser]);

  const markEmailVerified = useCallback(async (currentUser: NonNullable<typeof firebaseUser>) => {
    setEmailVerified(true);
    setExpiresAt(null);
    setStatusMessage('Agora confirmed your email. Starting your secure session.');
    await establishMarketplaceSession(currentUser);
  }, [establishMarketplaceSession]);

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submittedCode = normalizeEmailOtpInput(code);
    if (action || verificationLock.current || resendLock.current || submittedCode.length !== 6 || (expirySeconds === 0 && expiresAt !== null)) return;
    if (!acquireSubmissionLock(verificationLock)) return;
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser) {
      setErrorCode('authentication_required');
      setCheckError('Your sign-up session has expired. Sign in and request a new verification code.');
      verificationLock.current = false;
      return;
    }

    setAction('verifying');
    setCheckError('');
    setErrorCode(undefined);
    setStatusMessage('Checking your verification code.');
    try {
      const idToken = await currentUser.getIdToken();
      let response: Response;
      try {
        response = await fetch('/api/auth/email-otp/verify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: submittedCode }),
        });
      } catch {
        setVerificationOutcomeUnknown(true);
        const currentStatus = await restoreVerifiedSession(
          () => fetchVerificationStatus(currentUser),
          async () => {
            setEmailVerified(true);
            await establishMarketplaceSession(currentUser);
          },
        );
        setVerificationOutcomeUnknown(false);
        setExpiresAt(currentStatus.expiresAt);
        setResendAfter(currentStatus.resendAfter);
        if (currentStatus.verified) {
          setExpiresAt(null);
          return;
        }
        setErrorCode('network_error');
        setCheckError(getEmailVerificationErrorMessage('network_error'));
        return;
      }

      if (response.ok) {
        const result = await response.json().catch(() => ({})) as { verified?: boolean };
        if (!result.verified) {
          setVerificationOutcomeUnknown(true);
          const currentStatus = await restoreVerifiedSession(
            () => fetchVerificationStatus(currentUser),
            async () => {
              setEmailVerified(true);
              await establishMarketplaceSession(currentUser);
            },
          );
          setVerificationOutcomeUnknown(false);
          setExpiresAt(currentStatus.expiresAt);
          setResendAfter(currentStatus.resendAfter);
          if (currentStatus.verified) {
            setExpiresAt(null);
            return;
          }
          setErrorCode('server_error');
          setCheckError(getEmailVerificationErrorMessage('server_error'));
          return;
        }
        setVerificationOutcomeUnknown(false);
        await markEmailVerified(currentUser);
        return;
      }

      const failure = await getRequestFailure(response);
      if (failure.code === 'already_verified' || failure.status >= 500) {
        setVerificationOutcomeUnknown(true);
        const currentStatus = await restoreVerifiedSession(
          () => fetchVerificationStatus(currentUser),
          async () => {
            setEmailVerified(true);
            await establishMarketplaceSession(currentUser);
          },
        );
        setVerificationOutcomeUnknown(false);
        setExpiresAt(currentStatus.expiresAt);
        setResendAfter(currentStatus.resendAfter);
        if (currentStatus.verified) {
          setExpiresAt(null);
          return;
        }
      }

      setVerificationOutcomeUnknown(false);
      if (failure.code === 'rate_limited' && failure.retryAfterSeconds) {
        setResendAfter(Date.now() + failure.retryAfterSeconds * 1000);
      }
      setErrorCode(failure.code || (failure.status >= 500 ? 'server_error' : 'invalid_code'));
      setCheckError(getEmailVerificationErrorMessage(
        failure.code || (failure.status >= 500 ? 'server_error' : 'invalid_code'),
        failure.status,
      ));
      setStatusMessage('Verification did not complete. Use the recovery action shown below.');
    } catch (error) {
      const isNetwork = isNetworkFailure(error);
      setErrorCode(isNetwork ? 'network_error' : 'server_error');
      setCheckError(getEmailVerificationErrorMessage(isNetwork ? 'network_error' : 'server_error'));
    } finally {
      verificationLock.current = false;
      setAction(null);
    }
  };

  const retrySession = async () => {
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser || action || (!emailVerified && !seller)) return;
    await establishMarketplaceSession(currentUser, emailVerified);
  };

  const continueToSellerDashboard = async () => {
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser || action) return;
    await establishMarketplaceSession(currentUser, false);
  };

  const resend = async () => {
    if (cooldownSeconds > 0 || action || emailVerified || verificationOutcomeUnknown || verificationLock.current || resendLock.current) return;
    if (!acquireSubmissionLock(resendLock)) return;
    const currentUser = auth?.currentUser ?? firebaseUser;
    if (!currentUser) {
      setErrorCode('authentication_required');
      setCheckError('Your sign-up session has expired. Sign in and request a new verification code.');
      resendLock.current = false;
      return;
    }

    setAction('resending');
    setCheckError('');
    setErrorCode(undefined);
    const reconcileSendOutcome = async () => {
      setVerificationOutcomeUnknown(true);
      const currentStatus = await fetchVerificationStatus(currentUser);
      setExpiresAt(currentStatus.expiresAt);
      setResendAfter(currentStatus.resendAfter);
      if (currentStatus.verified) {
        setEmailVerified(true);
        setVerificationOutcomeUnknown(false);
        await establishMarketplaceSession(currentUser);
        return true;
      }
      if (currentStatus.codeStatus === 'pending') {
        setCode('');
        setStatusMessage('A new code may have been sent. Check your inbox before requesting another one.');
      }
      setVerificationOutcomeUnknown(false);
      return false;
    };
    try {
      if (verificationMethod === 'link') {
        await sendEmailVerification(currentUser);
        setResendAfter(Date.now() + 60_000);
        setCode('');
        setStatusMessage('A new verification link was sent. Check your inbox.');
        return;
      }

      const idToken = await currentUser.getIdToken();
      let response: Response;
      try {
        response = await fetch('/api/auth/email-otp/send', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        });
      } catch {
        const status = await reconcileSendOutcome();
        if (status) return;
        setErrorCode('network_error');
        setCheckError(getEmailVerificationErrorMessage('network_error'));
        return;
      }

      if (response.status === 502 || response.status === 503) {
        await sendEmailVerification(currentUser);
        setVerificationMethod('link');
        setExpiresAt(null);
        setResendAfter(Date.now() + 60_000);
        setCode('');
        setStatusMessage('A Firebase verification link was sent. Check your inbox.');
        return;
      }
      if (response.status >= 500) {
        const status = await reconcileSendOutcome();
        if (status) return;
      }
      if (!response.ok) {
        const failure = await getRequestFailure(response);
        if (failure.code === 'rate_limited' && failure.retryAfterSeconds) {
          setResendAfter(Date.now() + failure.retryAfterSeconds * 1000);
        }
        setErrorCode(failure.code || (failure.status >= 500 ? 'server_error' : 'rate_limited'));
        setCheckError(getEmailVerificationErrorMessage(
          failure.code || (failure.status >= 500 ? 'server_error' : 'rate_limited'),
          failure.status,
        ));
        return;
      }

      let result: { expiresAt?: number; resendAfter?: number };
      try {
        result = await response.json() as { expiresAt?: number; resendAfter?: number };
      } catch {
        const status = await reconcileSendOutcome();
        if (status) return;
        setErrorCode('server_error');
        setCheckError(getEmailVerificationErrorMessage('server_error'));
        return;
      }
      const resentState = createResentOtpState(result);
      setVerificationMethod('code');
      setCode(resentState.code);
      setExpiresAt(resentState.expiresAt);
      setResendAfter(resentState.resendAfter);
      setStatusMessage('A new verification code was sent. Your previous code no longer works.');
    } catch (error) {
      const isNetwork = isNetworkFailure(error);
      setErrorCode(isNetwork ? 'network_error' : 'server_error');
      setCheckError(isNetwork
        ? getEmailVerificationErrorMessage('network_error')
        : 'We could not send a verification email. Check your connection and try again.');
    } finally {
      resendLock.current = false;
      setAction(null);
    }
  };

  const updateCodeFromInput = (index: number, rawValue: string) => {
    const digits = normalizeEmailOtpInput(rawValue);
    if (digits.length > 1) {
      setCode(digits);
      digitRefs.current[Math.min(digits.length, 5)]?.focus();
      return;
    }
    setCode((previous) => {
      const next = previous.padEnd(6, ' ').split('');
      next[index] = digits || ' ';
      return next.join('').trimEnd();
    });
    if (digits && index < 5) digitRefs.current[index + 1]?.focus();
  };

  const pasteCode = (event: ClipboardEvent<HTMLInputElement>) => {
    const digits = normalizeEmailOtpInput(event.clipboardData.getData('text'));
    if (!digits) return;
    event.preventDefault();
    setCode(digits);
    digitRefs.current[Math.min(digits.length, 5)]?.focus();
  };

  const handleDigitKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      digitRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      digitRefs.current[index + 1]?.focus();
    } else if (event.key === 'Backspace' && !code[index] && index > 0) {
      event.preventDefault();
      const previousIndex = index - 1;
      setCode((previous) => previous.slice(0, previousIndex));
      digitRefs.current[previousIndex]?.focus();
    }
  };

  return (
    <AuthShell
      eyebrow="Almost there"
      title="Verify your email"
      description={verificationMethod === 'link'
        ? `Open the Firebase verification link sent to ${email || 'your email'}.`
        : sendStatus === 'failed'
          ? `Your account exists, but no verification email was sent${email ? ` to ${email}` : ''}. Request a new code below.`
          : `Enter the six-digit code sent to your email${email ? ` (${email})` : ''}.`}
      alternateHref="/sign-in"
      alternateLabel="Sign in"
      alternatePrompt="Already verified?"
    >
      <div className="space-y-5">
        <div className="agora-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-4 flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary sm:size-14">
            <Mail className="size-5 sm:size-6" />
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            {emailVerified
              ? 'Agora has confirmed your email address.'
              : verificationMethod === 'link'
                ? <>A Firebase verification link was requested for <span className="font-semibold text-foreground">{email || 'your email address'}</span>.</>
                : <>We sent a six-digit verification code to <span className="font-semibold text-foreground">{email || 'your email address'}</span>.</>}
          </p>
          {!emailVerified && verificationMethod === 'code' && (
            <p className="mt-3 text-xs leading-5 text-muted-foreground" aria-label="Code expiry">
              {expiresAt === null
                ? 'Codes expire 10 minutes after they are sent.'
                : expirySeconds > 0
                  ? `Code expires in ${Math.floor(expirySeconds / 60)}:${String(expirySeconds % 60).padStart(2, '0')}.`
                  : 'This code has expired. Request a new code to continue.'}
            </p>
          )}
        </div>

        {seller && !firebaseUser?.emailVerified && !emailVerified && (
          <Button type="button" className="h-12 w-full rounded-xl text-sm font-semibold" onClick={() => void continueToSellerDashboard()} disabled={action !== null}>
            {action === 'session' ? <><LiquidLoader className="mr-2" />Opening Seller Center…</> : 'Continue to Seller Dashboard'}
          </Button>
        )}

        {emailVerified ? (
          <div className="space-y-3">
            {action === 'session' && (
              <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                <LiquidLoader className="mr-2 inline-block" />Starting your secure Agora session…
              </p>
            )}
            {action !== 'session' && !checkError && (
              <Button type="button" className="h-12 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110" onClick={() => void retrySession()} disabled={action !== null}>
                Retry secure session
              </Button>
            )}
          </div>
        ) : verificationMethod === 'code' ? (
          <form onSubmit={(event) => void verifyCode(event)} className="space-y-4" aria-busy={action === 'verifying' || action === 'session'}>
            <fieldset disabled={action !== null || (expiresAt !== null && expirySeconds === 0)} className="space-y-3">
              <legend className="mb-3 text-sm font-medium text-foreground">Email verification code</legend>
              <div className="flex min-w-0 justify-between gap-1.5 sm:gap-2" role="group" aria-label="Six-digit email verification code">
                {Array.from({ length: 6 }, (_, index) => (
                  <input
                    key={index}
                    ref={(element) => { digitRefs.current[index] = element; }}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Verification digit ${index + 1} of 6`}
                    aria-describedby="otp-instructions"
                    maxLength={6}
                    value={code[index] || ''}
                    onChange={(event) => updateCodeFromInput(index, event.target.value)}
                    onPaste={pasteCode}
                    onKeyDown={(event) => handleDigitKeyDown(event, index)}
                    className="h-12 min-w-0 w-1/6 max-w-14 rounded-lg border border-border bg-card text-center text-xl font-semibold tabular-nums text-foreground shadow-none transition-[border-color,box-shadow,transform] duration-150 focus-visible:-translate-y-0.5 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transform-none motion-reduce:transition-none sm:h-14 sm:rounded-xl sm:text-2xl"
                  />
                ))}
              </div>
              <p id="otp-instructions" className="text-xs leading-5 text-muted-foreground">
                Enter the six digits. You can paste the complete code; leading zeroes are preserved.
              </p>
              <Button type="submit" className="h-12 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110" disabled={action !== null || verificationOutcomeUnknown || normalizeEmailOtpInput(code).length !== 6 || (expiresAt !== null && expirySeconds === 0)}>
                {action === 'verifying' ? <><LiquidLoader className="mr-2" />Verifying…</> : action === 'session' ? <><LiquidLoader className="mr-2" />Starting secure session…</> : 'Verify email'}
              </Button>
            </fieldset>
          </form>
        ) : (
          <p role="status" aria-live="polite" className="rounded-xl border border-border bg-card p-4 text-sm leading-6 text-muted-foreground">
            Open the link, then return here. Agora checks your verified status with the server before starting a secure session.
          </p>
        )}

        {(checkError || errorCode) && (
          <div role="alert" aria-live="assertive" className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm leading-6 text-destructive">
            <p>{checkError || getEmailVerificationErrorMessage(errorCode)}</p>
            {(errorCode === 'network_error' || errorCode === 'server_error' || verificationOutcomeUnknown) && (
              <Button type="button" variant="outline" className="h-10 border-current text-sm" onClick={() => void checkVerification()} disabled={action !== null}>
                Check verification status
              </Button>
            )}
            {errorCode === 'session_error' && (
              <Button type="button" variant="outline" className="h-10 border-current text-sm" onClick={() => void retrySession()} disabled={action !== null}>
                Retry secure session
              </Button>
            )}
          </div>
        )}
        {statusMessage && !checkError && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{statusMessage}</p>}

        {!emailVerified && (
          <>
            <Button type="button" variant="outline" className="h-12 w-full rounded-xl text-sm font-semibold transition-colors motion-reduce:transition-none" onClick={() => void checkVerification()} disabled={action !== null}>
              {action === 'checking' ? <><LiquidLoader className="mr-2" />Checking email status…</> : verificationMethod === 'link' ? 'I verified my email — check status' : 'Check verification status'}
            </Button>
            <Button type="button" variant="outline" className="h-12 w-full rounded-xl text-sm font-semibold transition-colors motion-reduce:transition-none" onClick={() => void resend()} disabled={action !== null || cooldownSeconds > 0 || verificationOutcomeUnknown}>
              {action === 'resending'
                ? <><LiquidLoader className="mr-2" />Sending…</>
                : cooldownSeconds
                  ? `Send another email in ${cooldownSeconds}s`
                  : verificationMethod === 'link' ? 'Send another verification link' : 'Send a new verification code'}
            </Button>
          </>
        )}
      </div>
    </AuthShell>
  );
}
