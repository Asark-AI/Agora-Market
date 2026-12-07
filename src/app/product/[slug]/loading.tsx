import { PublicShell } from '@/components/public-shell';
import { LoadingRegion } from '@/components/agora-loading';
import { ProductDetailsSkeleton } from '@/components/loading-skeletons';

export default function ProductLoading() {
  return (
    <PublicShell>
      <LoadingRegion label="Loading product details">
        <main className="container mx-auto max-w-7xl px-4 py-8">
          <ProductDetailsSkeleton />
        </main>
      </LoadingRegion>
    </PublicShell>
  );
}
