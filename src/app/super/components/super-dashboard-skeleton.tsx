import { Skeleton } from '@/components/ui/skeleton';

export function SuperDashboardSkeleton({
  label = 'Loading Super Admin dashboard',
}: {
  label?: string;
}) {
  return (
    <div className="admin-workspace dark min-h-screen w-full" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <aside className="admin-sidebar" aria-hidden="true">
        <div className="admin-brand">
          <Skeleton className="h-10 w-10 rounded-xl border-0 bg-white/10" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-24 border-0 bg-white/10" />
            <Skeleton className="h-2 w-16 border-0 bg-white/5" />
          </div>
        </div>
        <div className="admin-sidebar-nav space-y-3">
          <Skeleton className="mb-5 h-2 w-20 border-0 bg-white/5" />
          {Array.from({ length: 10 }).map((_, index) => (
            <Skeleton key={index} className="h-10 rounded-xl border-0 bg-white/5" />
          ))}
        </div>
      </aside>
      <div className="admin-main-frame">
        <header className="admin-topbar" aria-hidden="true">
          <Skeleton className="h-3 w-44 border-0 bg-white/10" />
          <Skeleton className="h-10 w-10 rounded-full border-0 bg-white/10" />
        </header>
        <main className="admin-content space-y-8" aria-hidden="true">
          <div className="space-y-3">
            <Skeleton className="h-8 w-64 max-w-full border-0 bg-white/10" />
            <Skeleton className="h-4 w-96 max-w-full border-0 bg-white/5" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-32 rounded-2xl border-white/5 bg-white/[0.03]" />
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Skeleton className="h-80 rounded-2xl border-white/5 bg-white/[0.03]" />
            <Skeleton className="h-80 rounded-2xl border-white/5 bg-white/[0.03]" />
          </div>
        </main>
      </div>
    </div>
  );
}
