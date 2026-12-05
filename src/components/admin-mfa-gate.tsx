'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FirebaseError } from 'firebase/app';
import {
  EmailAuthProvider,
  multiFactor,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signOut,
  TotpMultiFactorGenerator,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import { auth } from '@/lib/firebase';
import { hasTotpSecondFactor } from '@/lib/admin-mfa';
import { createAdminSession } from '@/lib/mfa-sign-in';

const dashboardPath = '/super/app/dashboard';
const signInPath = '/admin/sign-in';
const setupPath = '/admin/mfa-setup';

type GateMode = 'setup' | 'workspace';
type GateState =
  | 'loading'
  | 'signed-out'
  | 'unauthorized'
  | 'intro'
  | 'reauth'
  | 'scan'
  | 'enrolled-sign-in'
  | 'authorized'
  | 'error';

function hasTotpEnrollment(user: User) {
  return multiFactor(user).enrolledFactors.some(
    (factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID,
  );
}

function errorCode(error: unknown) {
  return error instanceof FirebaseError ? error.code : undefined;
}

export default function AdminMfaGate({
  children,
  mode = 'workspace',
}: {
  children?: ReactNode;
  mode?: GateMode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<GateState>('loading');
  const [secret, setSecret] = useState<TotpSecret | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const enrollmentCompleted = useRef(false);

  useEffect(() => {
    const firebaseAuth = auth;
    if (!firebaseAuth) {
      setError('Firebase authentication is unavailable. Reload the page and try again.');
      setStatus('error');
      return;
    }

    let active = true;
    const unsubscribe = onAuthStateChanged(firebaseAuth, (currentUser) => {
      if (!active) return;
      setUser(currentUser);
      setError('');

      if (!currentUser) {
        setStatus(enrollmentCompleted.current ? 'enrolled-sign-in' : 'signed-out');
        return;
      }

      void currentUser.getIdTokenResult().then(async ({ claims }) => {
        if (!active) return;
        if (claims.role !== 'super_admin' || claims.email_verified !== true) {
          await signOut(firebaseAuth);
          if (active) setStatus('unauthorized');
          return;
        }

        const enrolled = hasTotpEnrollment(currentUser);
        const authenticatedWithTotp = hasTotpSecondFactor(claims);
        if (mode === 'workspace') {
          if (enrolled && authenticatedWithTotp) {
            setStatus('authorized');
            return;
          }

          const response = await fetch('/api/admin/auth/session', {
            method: 'DELETE',
            cache: 'no-store',
          });
          if (!response.ok) throw new Error('Could not clear the previous admin session.');
          if (enrolled) {
            await signOut(firebaseAuth);
            router.replace(signInPath);
          } else {
            router.replace(setupPath);
          }
          return;
        }

        if (enrolled && authenticatedWithTotp) {
          await createAdminSession(currentUser);
          router.replace(dashboardPath);
          return;
        }

        setStatus(enrolled ? 'enrolled-sign-in' : 'intro');
      }).catch((verificationError: unknown) => {
        if (!active) return;
        setError(
          verificationError instanceof Error
            ? verificationError.message
            : 'Could not verify this administrator account. Try again.',
        );
        setStatus('error');
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [mode, router, verificationAttempt]);

  async function prepareEnrollment(currentUser: User) {
    const session = await multiFactor(currentUser).getSession();
    setSecret(await TotpMultiFactorGenerator.generateSecret(session));
    setCode('');
    setStatus('scan');
  }

  async function startEnrollment() {
    if (!user || !auth) return;
    setBusy(true);
    setError('');
    try {
      await prepareEnrollment(user);
    } catch (enrollmentError) {
      if (errorCode(enrollmentError) === 'auth/requires-recent-login') {
        setStatus('reauth');
        setError('Confirm your password to continue setting up an authenticator.');
      } else if (errorCode(enrollmentError) === 'auth/unverified-email') {
        setError('Verify your email address before setting up an authenticator.');
      } else {
        setError('Could not start authenticator setup. Try again or contact Agora support.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function reauthenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !auth?.currentUser?.email || !password) return;
    setBusy(true);
    setError('');
    try {
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(auth.currentUser.email, password),
      );
      setPassword('');
      await prepareEnrollment(user);
    } catch {
      setPassword('');
      setError('Password verification failed. Check your password and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const firebaseAuth = auth;
    if (!user || !secret || !firebaseAuth || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError('');
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, code);
      await multiFactor(user).enroll(assertion, 'Agora Admin authenticator');
      await user.getIdToken(true);

      const response = await fetch('/api/admin/auth/session', {
        method: 'DELETE',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not clear the previous admin session.');

      enrollmentCompleted.current = true;
      await signOut(firebaseAuth);
      setSecret(null);
      setCode('');
      setStatus('enrolled-sign-in');
    } catch (enrollmentError) {
      setError(
        errorCode(enrollmentError) === 'auth/invalid-verification-code'
          ? 'That code did not match. Check your phone’s clock and enter the current code.'
          : enrollmentError instanceof Error
            ? enrollmentError.message
            : 'Could not verify the authenticator code. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function returnToSignIn() {
    const firebaseAuth = auth;
    if (!firebaseAuth) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/auth/session', {
        method: 'DELETE',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not clear the previous admin session.');
      await signOut(firebaseAuth);
      router.replace(signInPath);
    } catch {
      setError('Could not safely restart sign-in. Reload the page and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (status === 'authorized' && mode === 'workspace') {
    return <>{children}</>;
  }

  return (
    <main className="admin-workspace dark flex min-h-screen items-center justify-center bg-[#141414] px-4 py-10 text-[#ededed]">
      <section className="w-full max-w-md rounded-2xl border border-[#c9a24d]/25 bg-[#1e1e1e] p-6 shadow-2xl sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#c9a24d]">
          Admin security
        </p>
        <h1 className="mt-3 text-2xl font-semibold">
          {status === 'enrolled-sign-in' ? 'Authenticator enrolled' : 'Set up your authenticator'}
        </h1>

        {status === 'loading' && (
          <p role="status" aria-live="polite" className="mt-4 text-sm text-[#bdbdbd]">
            Checking secure administrator access…
          </p>
        )}

        {status === 'signed-out' && (
          <div className="mt-4 space-y-4">
            <p className="text-sm leading-6 text-[#bdbdbd]">Sign in with your provisioned administrator account to continue.</p>
            <Link className="inline-flex min-h-11 items-center rounded-lg bg-[#c9a24d] px-4 font-semibold text-[#141414]" href={signInPath}>
              Go to Admin sign-in
            </Link>
          </div>
        )}

        {status === 'unauthorized' && (
          <div className="mt-4 space-y-4">
            <p role="alert" className="text-sm leading-6 text-rose-300">
              This account is not authorized for Super Admin access.
            </p>
            <Link className="inline-flex min-h-11 items-center rounded-lg border border-white/15 px-4 font-medium" href={signInPath}>
              Return to sign-in
            </Link>
          </div>
        )}

        {status === 'intro' && (
          <div className="mt-4 space-y-5">
            <p className="text-sm leading-6 text-[#bdbdbd]">
              Add an authenticator app such as Google Authenticator, Microsoft Authenticator, or 1Password.
              You will sign in again with a fresh code after setup.
            </p>
            <button
              type="button"
              onClick={startEnrollment}
              disabled={busy}
              className="min-h-12 w-full rounded-lg bg-[#c9a24d] px-4 font-semibold text-[#141414] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Preparing secure setup…' : 'Continue'}
            </button>
          </div>
        )}

        {status === 'reauth' && (
          <form onSubmit={reauthenticate} className="mt-4 space-y-4">
            <p className="text-sm leading-6 text-[#bdbdbd]">
              {error || 'Confirm your password to continue setting up an authenticator.'}
            </p>
            <label className="block space-y-2 text-sm font-medium">
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-12 w-full rounded-lg border border-white/15 bg-[#141414] px-3 outline-none focus:border-[#c9a24d]"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !password}
              className="min-h-12 w-full rounded-lg bg-[#c9a24d] px-4 font-semibold text-[#141414] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Verifying…' : 'Confirm password'}
            </button>
          </form>
        )}

        {status === 'scan' && secret && user && (
          <form onSubmit={verifyEnrollment} className="mt-4 space-y-4">
            <p className="text-sm leading-6 text-[#bdbdbd]">
              Scan this code with your authenticator app. Keep the setup key private.
            </p>
            <div className="mx-auto w-fit rounded-xl bg-white p-3">
              <QRCodeSVG value={secret.generateQrCodeUrl(user.email || user.uid, 'Agora')} size={192} />
            </div>
            <p className="text-xs text-[#bdbdbd]">If you cannot scan the code, enter this key manually:</p>
            <code className="block break-all rounded-lg border border-white/10 bg-[#141414] p-3 text-sm text-[#c9a24d]">
              {secret.secretKey}
            </code>
            <label className="block space-y-2 text-sm font-medium">
              Six-digit authenticator code
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="min-h-12 w-full rounded-lg border border-white/15 bg-[#141414] px-3 text-center font-mono text-xl tracking-[0.35em] outline-none focus:border-[#c9a24d]"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !/^\d{6}$/.test(code)}
              className="min-h-12 w-full rounded-lg bg-[#c9a24d] px-4 font-semibold text-[#141414] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Verifying code…' : 'Verify authenticator'}
            </button>
          </form>
        )}

        {status === 'enrolled-sign-in' && (
          <div className="mt-4 space-y-5">
            <p className="text-sm leading-6 text-[#bdbdbd]">
              Setup is complete. Sign in again and enter the current authenticator code to establish a session protected by both factors.
            </p>
            <button
              type="button"
              onClick={returnToSignIn}
              disabled={busy}
              className="min-h-12 w-full rounded-lg bg-[#c9a24d] px-4 font-semibold text-[#141414] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Preparing sign-in…' : 'Continue to Admin sign-in'}
            </button>
            {error && <p role="alert" className="text-sm leading-6 text-rose-300">{error}</p>}
          </div>
        )}

        {status === 'error' && (
          <div className="mt-4 space-y-4">
            <p role="alert" className="text-sm leading-6 text-rose-300">
              {error || 'Could not verify the administrator account.'}
            </p>
            <button
              type="button"
              onClick={() => setVerificationAttempt((attempt) => attempt + 1)}
              className="min-h-11 rounded-lg border border-white/15 px-4 font-medium"
            >
              Retry
            </button>
          </div>
        )}

        {(status === 'scan' || status === 'intro' || status === 'reauth') && error && status !== 'reauth' && (
          <p role="alert" className="mt-4 text-sm leading-6 text-rose-300">{error}</p>
        )}

        {mode === 'setup' && status !== 'signed-out' && status !== 'unauthorized' && status !== 'enrolled-sign-in' && (
          <p className="mt-6 border-t border-white/10 pt-4 text-xs leading-5 text-[#8a8a8a]">
            Agora verifies the authenticator code on sign-in before creating an Admin session.
          </p>
        )}
      </section>
    </main>
  );
}
