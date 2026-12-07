'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application route failed to render.', {
      digest: error.digest,
      message: error.message,
    });
  }, [error]);

  return (
    <main className="grid min-h-[100svh] place-items-center bg-[#0B0D0F] px-4 py-12 text-center text-[#F3F4F6]">
      <div className="w-full max-w-md rounded-2xl border border-[#2a2f34] bg-[#101316] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F0C75E]">Agora Market</p>
        <h1 className="mt-3 text-xl font-semibold">This page couldn&apos;t load</h1>
        <p className="mt-2 text-sm leading-6 text-[#B7BCC3]">
          Something went wrong while opening this page. You can try again without losing your account or cart.
        </p>
        <Button type="button" onClick={reset} className="mt-6 min-h-11 w-full">
          Try again
        </Button>
      </div>
    </main>
  );
}
