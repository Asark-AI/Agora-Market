import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type LoadingSpinnerSize = 'xs' | 'sm' | 'md' | 'lg';

const spinnerSizes: Record<LoadingSpinnerSize, string> = {
  xs: 'size-3',
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-9',
};

export function LoadingSpinner({
  size = 'md',
  className,
}: {
  size?: LoadingSpinnerSize;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn('inline-flex shrink-0', spinnerSizes[size], className)}>
      <span className="size-full rounded-full border-2 border-[#D4A72C]/25 border-t-[#F0C75E] motion-safe:animate-spin motion-reduce:animate-none" />
    </span>
  );
}

export function PageLoading({
  label = 'Loading Agora',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn('flex min-h-[100svh] w-full flex-col items-center justify-center gap-2 bg-[#0B0D0F] px-4 text-center text-sm text-[#D5D9DE]', className)}
    >
      <LoadingSpinner size="lg" />
      <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F0C75E]">Agora</span>
      <span>{label}</span>
    </div>
  );
}

export function LoadingRegion({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div aria-busy="true" className={className}>
      <span role="status" aria-live="polite" className="sr-only">{label}</span>
      {children}
    </div>
  );
}
