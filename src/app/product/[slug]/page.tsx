import { getProductBySlug, getRelatedProducts } from '@/lib/storefront';
import { getCachedActiveProducts } from '@/lib/server/storefront-cache';
import { PublicShell } from '@/components/public-shell';
import { ProductDetailView } from '@/components/product-detail-view';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const products = await getCachedActiveProducts();
  const product = await getProductBySlug(slug, products);

  if (!product) {
    notFound();
  }

  const relatedProducts = await getRelatedProducts(product, products);

  return (
    <PublicShell>
      <div className="container mx-auto max-w-7xl px-3 pb-32 pt-4 sm:px-4 sm:pt-8 md:pb-28">
        <ProductDetailView product={product} relatedProducts={relatedProducts} />
      </div>
    </PublicShell>
  );
}
