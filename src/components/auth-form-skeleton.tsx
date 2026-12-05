import { Skeleton } from '@/components/ui/skeleton';

type AuthFormSkeletonProps = {
  fieldCount: number;
  statusText: string;
  socialLogin?: boolean;
  tone?: 'dark' | 'light';
};

export function AuthFormSkeleton({
  fieldCount,
  statusText,
  socialLogin = false,
  tone = 'dark',
}: AuthFormSkeletonProps) {
  const fieldLabel = tone === 'light' ? 'bg-[#e3e9e3]' : 'bg-white/10';
  const fieldSurface = tone === 'light'
    ? 'border-[#dde4dd] bg-[#eef2ee]'
    : 'border-[#303431] bg-white/5';
  const primaryAction = tone === 'light'
    ? 'border-[#d7e3d9] bg-[#d7e3d9]'
    : 'border-[#665536] bg-[#d5b875]/15';
  const secondaryAction = tone === 'light'
    ? 'border-[#e0e7e0] bg-[#f1f4f1]'
    : 'border-white/10 bg-white/5';
  const statusColor = tone === 'light' ? 'text-[#627067]' : 'text-[#b9bbb3]';

  return (
    <div role="status" aria-live="polite" aria-busy="true" className="space-y-5">
      <div aria-hidden="true" className="space-y-4">
        {Array.from({ length: fieldCount }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className={`h-3 w-28 border-transparent ${fieldLabel}`} />
            <Skeleton className={`h-14 w-full rounded-xl ${fieldSurface}`} />
          </div>
        ))}
        <Skeleton className={`h-14 w-full rounded-xl ${primaryAction}`} />
        {socialLogin && (
          <>
            <div className="flex items-center gap-3">
              <Skeleton className={`h-px flex-1 border-transparent ${fieldLabel}`} />
              <Skeleton className={`h-3 w-8 border-transparent ${fieldLabel}`} />
              <Skeleton className={`h-px flex-1 border-transparent ${fieldLabel}`} />
            </div>
            <Skeleton className={`h-14 w-full rounded-xl ${secondaryAction}`} />
          </>
        )}
      </div>
      <p className={`text-center text-xs ${statusColor}`}>{statusText}</p>
    </div>
  );
}
