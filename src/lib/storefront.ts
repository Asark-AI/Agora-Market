import { db } from '@/lib/firebase';
import type { Product, Seller } from '@/lib/types';
import { categories as catalogCategories } from '@/lib/data';

export type StorefrontProduct = Product & {
  seller?: Seller;
  sellerName?: string;
};

const PUBLIC_PRODUCT_LIMIT = 120;

const DEFAULT_PRODUCT_IMAGE = 'https://placehold.co/600x600.png';
const DEFAULT_BANNER = 'https://picsum.photos/seed/store/1200/400';

function sanitizeForClient<T>(value: T): T {
  if (value instanceof Date) {
    return value.toISOString() as T;
  }

  if (value && typeof value === 'object') {
    const maybeJsonValue = value as unknown as { toJSON?: () => unknown };
    if (typeof maybeJsonValue.toJSON === 'function') {
      return sanitizeForClient(maybeJsonValue.toJSON() as T);
    }

    if (Array.isArray(value)) {
      return value.map((item) => sanitizeForClient(item)) as T;
    }

    if (value.constructor === Object) {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, entryValue]) => [key, sanitizeForClient(entryValue)])
      ) as T;
    }
  }

  return value;
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function buildProductSlug(product: Pick<Product, 'name' | 'id'>) {
  return `${slugify(product.name)}-${product.id}`;
}

export function buildSellerSlug(seller: Pick<Seller, 'name' | 'id'>) {
  return `${slugify(seller.name)}-${seller.id}`;
}

export function getCategoryLabel(categoryId?: string) {
  return catalogCategories.find((category) => category.id === categoryId)?.name || 'General';
}

export function getCategoryOptions() {
  return catalogCategories.filter((category) => category.type === 'product');
}

export function getImageUrl(image?: string | null) {
  return image || DEFAULT_PRODUCT_IMAGE;
}

export function getStoreBannerUrl(image?: string | null) {
  return image || DEFAULT_BANNER;
}

function toPublicSeller(id: string, value: unknown): Seller {
  const seller = value as Partial<Seller>;
  const customization = seller.customization;

  return sanitizeForClient({
    id,
    name: seller.name,
    businessType: seller.businessType,
    regionId: seller.regionId,
    description: seller.description,
    logoUrl: seller.logoUrl,
    storefrontBannerUrl: seller.storefrontBannerUrl,
    isVerifiedArtisan: seller.isVerifiedArtisan,
    shipsGlobally: seller.shipsGlobally,
    deliveryOptions: seller.deliveryOptions,
    paymentOptions: seller.paymentOptions,
    pickupLocation: seller.pickupLocation,
    googleMapsUrl: seller.googleMapsUrl,
    trustScore: seller.trustScore,
    followerCount: seller.followerCount,
    customization: customization ? {
      layout: customization.layout,
      themeColor: customization.themeColor,
      font: customization.font,
      socials: customization.socials,
      seo: customization.seo,
      features: customization.features,
      widgets: customization.widgets,
      policies: customization.policies,
    } : undefined,
  }) as Seller;
}

function toPublicProduct(value: unknown): Omit<Product, 'id'> {
  const product = value as Partial<Product>;

  return sanitizeForClient({
    name: product.name,
    description: product.description,
    price: product.price,
    discountPrice: product.discountPrice,
    images: product.images,
    videos: product.videos,
    categoryId: product.categoryId,
    sellerId: product.sellerId,
    regionId: product.regionId,
    stock: product.stock,
    soldCount: product.soldCount,
    status: product.status,
    views: product.views,
    favorites: product.favorites,
    ratingAverage: product.ratingAverage,
    ratingCount: product.ratingCount,
    ratingTotal: product.ratingTotal,
    specifications: product.specifications,
    createdAt: product.createdAt,
  }) as Omit<Product, 'id'>;
}

async function getFirestoreModule() {
  if (!db) return null;

  try {
    return await import('firebase/firestore');
  } catch (error) {
    console.warn('Unable to load Firestore module for storefront data:', error);
    return null;
  }
}

export async function getActiveSellers(): Promise<Seller[]> {
  const firestore = await getFirestoreModule();
  if (!db || !firestore) return [];

  try {
    const { collection, getDocs, query, where } = firestore;
    const sellersSnapshot = await getDocs(query(collection(db, 'sellers'), where('status', '==', 'active')));
    return sellersSnapshot.docs.map((document) => toPublicSeller(document.id, document.data()));
  } catch (error) {
    console.warn('Unable to load active sellers:', error);
    return [];
  }
}

export async function getActiveProducts(activeSellers?: Seller[]): Promise<StorefrontProduct[]> {
  const firestore = await getFirestoreModule();
  if (!db || !firestore) return [];

  const firestoreDb = db;
  const { collection, getDocs, limit, query, where } = firestore;
  const sellers = activeSellers ?? await getActiveSellers();
  if (sellers.length === 0) return [];

  try {
    const productSnapshots = await Promise.all(
      sellers.map((seller) =>
        getDocs(
          query(
            collection(firestoreDb, 'sellers', seller.id, 'products'),
            where('status', '==', 'active'),
            limit(PUBLIC_PRODUCT_LIMIT)
          )
        )
      )
    );

    const sellersById = new Map(sellers.map((seller) => [seller.id, seller]));
    const products = productSnapshots.flatMap((snapshot) => snapshot.docs.map((document) => {
      const product = toPublicProduct(document.data());
      const seller = sellersById.get(product.sellerId);
      return {
        id: document.id,
        ...product,
        seller,
        sellerName: seller?.name,
      } as StorefrontProduct;
    }));

    return products
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, PUBLIC_PRODUCT_LIMIT);
  } catch (error) {
    console.warn('Unable to load active products:', error);
    return [];
  }
}

export async function getProductBySlug(slug: string, activeProducts?: StorefrontProduct[]): Promise<StorefrontProduct | null> {
  const products = activeProducts ?? await getActiveProducts();
  return (
    products.find((product) => {
      const generatedSlug = buildProductSlug(product);
      return generatedSlug === slug || slugify(product.name) === slug || product.id === slug;
    }) || null
  );
}

export async function getSellerBySlug(slug: string): Promise<Seller | null> {
  const sellers = await getActiveSellers();
  return (
    sellers.find((seller) => {
      const generatedSlug = buildSellerSlug(seller);
      return generatedSlug === slug || slugify(seller.name) === slug || seller.id === slug;
    }) || null
  );
}

export async function getProductsByCategory(categoryId: string): Promise<StorefrontProduct[]> {
  const products = await getActiveProducts();
  return products.filter((product) => product.categoryId === categoryId);
}

export async function getRelatedProducts(product: StorefrontProduct, activeProducts?: StorefrontProduct[]): Promise<StorefrontProduct[]> {
  const products = activeProducts ?? await getActiveProducts();
  return products
    .filter((item) => item.id !== product.id && (item.categoryId === product.categoryId || item.sellerId === product.sellerId))
    .slice(0, 6);
}
