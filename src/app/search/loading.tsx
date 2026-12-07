import { PublicShell } from '@/components/public-shell';
import { LoadingRegion } from '@/components/agora-loading';
import { CategoryNavigationSkeleton, ProductGridSkeleton } from '@/components/loading-skeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function SearchLoading() {
  return (
    <PublicShell>
      <LoadingRegion label="Loading search results">
        <main className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
          <div aria-hidden="true">
            <Skeleton className="h-12 max-w-3xl rounded-md" />
            <CategoryNavigationSkeleton />
            <section className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-4 w-16" />
              </div>
              <ProductGridSkeleton count={8} />
            </section>
          </div>
        </main>
      </LoadingRegion>
    </PublicShell>
  );
}
