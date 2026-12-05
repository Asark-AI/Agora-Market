import { CartPageContent } from '@/components/cart-page-content';
import { getCachedStorefront } from '@/lib/server/storefront-cache';

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const { products, sellers } = await getCachedStorefront();
  return <CartPageContent recommendations={products} sellers={sellers} />;
}
