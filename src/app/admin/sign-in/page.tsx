'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  multiFactor,
  signOut,
  TotpMultiFactorGenerator,
  type MultiFactorResolver,
  type User,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { hasTotpSecondFactor } from '@/lib/admin-mfa';
import { AuthFormSkeleton } from '@/components/auth-form-skeleton';
import {
  beginAdminSignIn,
  createAdminSession,
  completeTotpSignIn,
} from '@/lib/mfa-sign-in';

type SignInStage = 'credentials' | 'totp';

function authFailureMessage(error: unknown, fallback: string) {
  const code = (error as { code?: string })?.code;
  if (code === 'auth/network-request-failed') return 'Could not reach Firebase Authentication. Check your connection and try again.';
  if (code === 'auth/invalid-verification-code') return 'That authenticator code was not accepted. Check your device clock and try the current code.';
  if (code === 'auth/invalid-multi-factor-session') return 'The authenticator challenge expired. Sign in again and retry.';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') return 'Super Admin email and password sign-in is not enabled for this Firebase project.';
  if (code === 'auth/too-many-requests') return 'Too many sign-in attempts. Wait a while before trying again.';
  if (code === 'auth/user-disabled') return 'This Admin account is disabled. Contact Agora support.';
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return 'Admin authentication is misconfigured. Contact Agora support.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'The sign-in details could not be verified. Check your credentials and try again.';
  }
  if (error instanceof Error && !('code' in error)) return error.message;
  return fallback;
}

async function reportFailedLogin() {
  try {
    await fetch('/api/admin/auth/security-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'login-failed' }),
      cache: 'no-store',
    });
  } catch {
    // Failed-login audit reporting must not expose auth details or block the sign-in response.
  }
}

export default function AdminSignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'error' | 'notice'>('notice');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<SignInStage>('credentials');
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [code, setCode] = useState('');

  const finishAdminSignIn = async (user: User) => {
    if (!auth) throw new Error('Admin sign-in is unavailable.');
    if (!user.emailVerified) {
      await signOut(auth);
      throw new Error('This administrator account must have a verified email address.');
    }
    const token = await user.getIdTokenResult(true);
    if (token.claims.role !== 'super_admin') {
      await signOut(auth);
      throw new Error('This account is not provisioned for Super Admin access. Contact an authorized Agora administrator.');
    }

    const hasTotp = multiFactor(user).enrolledFactors.some(
      (factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID,
    );
    if (!hasTotp) {
      router.replace('/admin/mfa-setup');
      return;
    }

    if (!hasTotpSecondFactor(token.claims)) {
      await signOut(auth);
      throw new Error('The authenticator step was not verified. Sign in again and enter a current code.');
    }

    try {
      await createAdminSession(user);
    } catch (error) {
      await signOut(auth);
      throw error;
    }
    router.replace('/super/app/dashboard');
  };

  const submitCredentials = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth) {
      setMessageType('error');
      setMessage('Admin sign-in is unavailable. Firebase configuration is missing.');
      return;
    }
    setBusy(true);
    setMessageType('notice');
    setMessage('');
    try {
      const result = await beginAdminSignIn(auth, email.trim(), password);
      if (result.status === 'totp-required') {
        setResolver(result.resolver);
        setCode('');
        setStage('totp');
        setMessage('Enter the six-digit code from your authenticator app.');
        return;
      }
      await finishAdminSignIn(result.user);
    } catch (error) {
      void reportFailedLogin();
      setMessageType('error');
      setMessage(authFailureMessage(error, 'The sign-in details could not be verified. Check your credentials and try again.'));
    } finally {
      setBusy(false);
      setPassword('');
    }
  };

  const submitTotp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth || !resolver || !/^\d{6}$/.test(code)) return;

    setBusy(true);
    setMessageType('notice');
    setMessage('');
    try {
      const credential = await completeTotpSignIn(resolver, code);
      setResolver(null);
      await finishAdminSignIn(credential.user);
    } catch (error) {
      void reportFailedLogin();
      setCode('');
      setMessageType('error');
      setMessage(authFailureMessage(error, 'That authenticator code could not be verified. Try the current code.'));
    } finally {
      setBusy(false);
    }
  };

  const returnToCredentials = async () => {
    if (auth?.currentUser) await signOut(auth);
    setResolver(null);
    setCode('');
    setStage('credentials');
    setMessageType('notice');
    setMessage('');
  };

  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[#f4f6f3] px-4 py-10 text-[#17251d]">
      <section className="w-full max-w-md rounded-2xl border border-[#e0e7e0] bg-white p-6 shadow-[0_24px_70px_-42px_rgba(23,59,43,0.45)] sm:p-8">
        <header className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#a06d16]">Agora Admin</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Secure sign in</h1>
          <p className="mt-2 text-sm leading-6 text-[#627067]">
            Super Admin access requires a verified email, a provisioned account, and an authenticator code.
          </p>
        </header>

        {busy ? (
          <AuthFormSkeleton fieldCount={stage === 'credentials' ? 2 : 1} tone="light" statusText={stage === 'credentials' ? 'Verifying your administrator sign-in...' : 'Verifying your authenticator code...'} />
        ) : stage === 'credentials' ? <form onSubmit={submitCredentials} className="space-y-5">
            <label className="block space-y-2 text-sm font-medium">
              Administrator email
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-12 w-full rounded-lg border border-[#cfd8d0] bg-white px-3 outline-none focus:border-[#173b2b] focus:ring-2 focus:ring-[#173b2b]/15"
              />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-12 w-full rounded-lg border border-[#cfd8d0] bg-white px-3 outline-none focus:border-[#173b2b] focus:ring-2 focus:ring-[#173b2b]/15"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-lg bg-[#173b2b] font-semibold text-white transition hover:bg-[#112b23] disabled:cursor-wait disabled:opacity-60"
            >
              Continue securely
            </button>
        </form> : <form onSubmit={submitTotp} className="space-y-5">
          <label className="block space-y-2 text-sm font-medium">
            Authenticator code
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="h-12 w-full rounded-lg border border-[#cfd8d0] bg-white px-3 text-center font-mono text-xl tracking-[0.35em] outline-none focus:border-[#173b2b] focus:ring-2 focus:ring-[#173b2b]/15"
            />
          </label>
          <button
            type="submit"
            disabled={busy || !/^\d{6}$/.test(code)}
            className="h-12 w-full rounded-lg bg-[#173b2b] font-semibold text-white transition hover:bg-[#112b23] disabled:cursor-wait disabled:opacity-60"
          >
            Verify and sign in
          </button>
          <button
            type="button"
            onClick={() => void returnToCredentials()}
            className="h-11 w-full rounded-lg border border-[#cfd8d0] font-medium text-[#173b2b]"
          >
            Use a different account
          </button>
        </form>}

        {message && (
          <p
            role={messageType === 'error' ? 'alert' : 'status'}
            aria-live={messageType === 'error' ? 'assertive' : 'polite'}
            className={`mt-5 rounded-lg border p-3 text-sm font-medium leading-5 ${
              messageType === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
          >
            {message}
          </p>
        )}
        <div className="mt-7 flex items-center justify-between border-t border-[#e8ece7] pt-5 text-sm">
          <Link href="/admin/forgot-password" className="font-medium text-[#173b2b] underline underline-offset-4">Forgot password?</Link>
          <Link href="/" className="text-[#69776e] hover:text-[#173b2b]">Return to Agora</Link>
        </div>
      </section>
    </main>
  );
}
