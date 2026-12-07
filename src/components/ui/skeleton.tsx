import { cn } from '@/lib/utils';

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-md border border-[#2a2f34] bg-[#171B1F]', className)}
      {...props}
    />
  );
}

export { Skeleton };
