import 'server-only';

import { unstable_cache } from 'next/cache';
import type { Seller } from '@/lib/types';
import { getActiveProducts, getActiveSellers, getSellerBySlug } from '@/lib/storefront';

export const PUBLIC_STOREFRONT_CACHE_TAG = 'public-storefront';

const getPublicStorefront = unstable_cache(
  async () => {
    const sellers = await getActiveSellers();
    const products = await getActiveProducts(sellers);
    return { products, sellers };
  },
  ['agora-public-storefront-v1'],
  { revalidate: 30, tags: [PUBLIC_STOREFRONT_CACHE_TAG] },
);

const getPublicSellerProducts = unstable_cache(
  (sellers?: Seller[]) => getActiveProducts(sellers),
  ['agora-public-storefront-seller-products-v1'],
  { revalidate: 30, tags: [PUBLIC_STOREFRONT_CACHE_TAG] },
);

const getPublicSeller = unstable_cache(
  (slug: string) => getSellerBySlug(slug),
  ['agora-public-storefront-seller-v1'],
  { revalidate: 60, tags: [PUBLIC_STOREFRONT_CACHE_TAG] },
);

export function getCachedActiveProducts(sellers?: Seller[]) {
  if (sellers !== undefined) return getPublicSellerProducts(sellers);
  return getPublicStorefront().then(({ products }) => products);
}

export function getCachedActiveSellers() {
  return getPublicStorefront().then(({ sellers }) => sellers);
}

export function getCachedStorefront() {
  return getPublicStorefront();
}

export function getCachedSellerBySlug(slug: string) {
  return getPublicSeller(slug);
}