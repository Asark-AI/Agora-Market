import { getCategoryOptions } from '@/lib/storefront';
import { getCachedActiveProducts } from '@/lib/server/storefront-cache';
import { PublicShell } from '@/components/public-shell';
import { FlashDealsBrowser } from '@/components/flash-deals-browser';

export const dynamic = 'force-dynamic';

export default async function FlashDealsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const resolvedSearchParams = await searchParams;
  const categories = getCategoryOptions();
  const products = await getCachedActiveProducts();
  return <PublicShell><FlashDealsBrowser products={products} categories={categories} initialQuery={resolvedSearchParams.q || ''} /></PublicShell>;
}