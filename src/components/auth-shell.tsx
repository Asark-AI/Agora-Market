'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { AppLogo } from '@/components/app-logo';

export function AuthShell({
  children,
  eyebrow,
  title,
  description,
  alternateHref,
  alternateLabel,
  alternatePrompt,
  browseHref,
}: {
  children: React.ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  alternateHref: string;
  alternateLabel: string;
  alternatePrompt: string;
  browseHref?: string;
}) {
  return (
    <main className="min-h-[100svh] overflow-x-hidden bg-[#090c0d] text-[#f4efe5]">
      <div className="mx-auto grid min-h-[100svh] w-full max-w-[1440px] grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
        <aside className="relative hidden min-h-[100svh] overflow-hidden border-r border-[#272b28] bg-[#0d1111] px-10 py-10 md:flex md:flex-col lg:px-16 lg:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.075]"
            style={{
              backgroundImage: 'linear-gradient(45deg, transparent 46%, #d7ad62 47%, #d7ad62 49%, transparent 50%), linear-gradient(-45deg, transparent 46%, #d7ad62 47%, #d7ad62 49%, transparent 50%)',
              backgroundSize: '76px 76px',
            }}
          />
          <div className="relative flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-xl border border-[#80643a] bg-[#171817] text-[#e5bd70]">
              <AppLogo className="size-8" />
            </span>
            <div>
              <p className="font-headline text-xl font-semibold tracking-[0.12em] text-[#f5ecd9]">AGORA</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#c2a66c]">Ghana · West Africa</p>
            </div>
          </div>

          <div className="relative my-auto max-w-xl py-20">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-[#d5b875]">A marketplace with purpose</p>
            <h2 className="font-headline text-5xl font-semibold leading-[1.08] tracking-[-0.035em] text-[#f5f0e5] lg:text-6xl">
              Trade with trust.
              <span className="mt-2 block text-[#d9b469]">Grow together.</span>
            </h2>
            <p className="mt-7 max-w-md text-base leading-7 text-[#b8b8af]">
              Discover local businesses, support African makers and build lasting connections in one secure marketplace.
            </p>
            <div className="mt-10 flex items-center gap-3 rounded-xl border border-[#30332d] bg-[#111514] px-4 py-3.5">
              <ShieldCheck className="size-5 shrink-0 text-[#d6b66f]" aria-hidden="true" />
              <p className="text-sm leading-5 text-[#d5d2c9]">Your account is protected with secure, verified sign-in.</p>
            </div>
          </div>

          <p className="relative text-xs tracking-wide text-[#85877f]">Local enterprise. Connected communities.</p>
        </aside>

        <section className="flex min-h-[100svh] min-w-0 flex-col px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pt-7 md:justify-center md:px-10 md:py-12 lg:px-16">
          <header className="mb-8 flex items-center justify-between md:hidden">
            <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9b469]" aria-label="Agora home">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#80643a] bg-[#171817] text-[#e5bd70]">
                <AppLogo className="size-7" />
              </span>
              <span>
                <span className="block font-headline text-sm font-semibold tracking-[0.14em] text-[#f5ecd9]">AGORA</span>
                <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-[#c2a66c]">Ghana · West Africa</span>
              </span>
            </Link>
            {browseHref && (
              <Link href={browseHref} className="shrink-0 rounded-lg px-2 py-2 text-xs font-medium text-[#c7c2b7] underline-offset-4 hover:text-[#e3bf72] hover:underline">
                Browse
              </Link>
            )}
          </header>

          <div className="mx-auto w-full max-w-[470px] min-w-0">
            <header className="mb-7 flex items-center justify-between">
              <Link href={alternateHref} className="inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 text-sm font-medium text-[#c1c1b8] transition-colors hover:text-[#e5bd70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9b469] motion-reduce:transition-none" aria-label="Go back">
                <span className="flex size-10 items-center justify-center rounded-full border border-[#303431] bg-[#111514]">
                  <ArrowLeft className="size-4" />
                </span>
                <span className="hidden sm:inline">Back</span>
              </Link>
              <div className="hidden items-center gap-2 text-xs font-medium tracking-wide text-[#878980] md:flex">
                <ShieldCheck className="size-4 text-[#c4a15e]" aria-hidden="true" />
                Secure account access
              </div>
            </header>

            <div className="rounded-2xl border border-[#292e2b] bg-[#111514] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.28)] sm:p-8">
              <div className="mb-7">
                <p className="mb-3 inline-flex rounded-full border border-[#665536] bg-[#1a1914] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#dfbd73]">{eyebrow}</p>
                <h1 className="font-headline text-[1.85rem] font-semibold leading-tight tracking-[-0.02em] text-[#f6f1e7] sm:text-[2.1rem]">{title}</h1>
                <p className="mt-3 text-sm leading-6 text-[#b9bbb3]">{description}</p>
              </div>

              {children}

              <p className="mt-7 text-center text-sm text-[#aeb0a8]">
                {alternatePrompt}{' '}
                <Link href={alternateHref} className="inline-flex min-h-10 items-center gap-1 font-semibold text-[#dfbd73] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9b469]">
                  {alternateLabel}<ArrowRight className="size-3.5" />
                </Link>
              </p>
              {browseHref && (
                <Link href={browseHref} className="mt-3 block min-h-10 text-center text-sm text-[#989b92] underline-offset-4 hover:text-[#dfbd73] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9b469] md:hidden">
                  Continue browsing
                </Link>
              )}
            </div>
            <p className="mt-5 text-center text-[11px] leading-5 text-[#73766f]">By continuing, you agree to use Agora respectfully and keep your sign-in details secure.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
