import { createHash } from 'node:crypto';
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { categories } from '@/lib/data';
import { broadProductCategories, buildProductSearchPrefixes, isPublicProductSearchVisible, MAX_PRODUCT_SEARCH_SCAN, paginateProductSearch, parseProductSearchPageSize, parseProductSearchQuery, parseProductSearchSort, productCategorySearchText, productCategorySuggestions, productMatchesCategory, productSearchIndexToken, rankProductSearchMatch, sanitizeSearchAnalyticsQuery } from '@/lib/product-search';
import { getAdminDb } from '@/lib/firebase-admin';
import { requestActorHash, verifyMarketplaceSession } from '@/lib/server/admin-auth';
import { RateLimitError, enforceActorRateLimit } from '@/lib/server/rate-limit';
import { productSearchClickSchema, productSearchCursorSchema } from '@/lib/search-validation';
import type { Product } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 36;
const SEARCH_BATCH_SIZE = 100;
const MAX_SEARCH_SCAN = MAX_PRODUCT_SEARCH_SCAN;
const SUGGESTION_SCAN_LIMIT = 40;
type PublicSearchProduct = Pick<Product,
  'id' | 'name' | 'description' | 'price' | 'discountPrice' | 'images' | 'videos'
  | 'categoryId' | 'sellerId' | 'regionId' | 'stock' | 'status' | 'views'
  | 'favorites' | 'ratingAverage' | 'ratingCount' | 'soldCount' | 'createdAt'
> & {
  seller: {
    id: string;
    name: string;
    isVerifiedArtisan?: boolean;
    deliveryOptions?: Array<'buyer-pickup' | 'seller-delivery'>;
  };
  sellerName: string;
};

function decodeCursor(value: string) {
  if (value.length > 512) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const result = productSearchCursorSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function queryKey(value: string, categoryId: string, sort: string) {
  return createHash('sha256').update(`${value}\n${categoryId}\n${sort}`).digest('hex');
}

function safeErrorDetails(error: unknown) {
  if (!(error instanceof Error)) return { name: 'unknown' };
  const code = 'code' in error ? error.code : undefined;
  return {
    name: error.name,
    ...(typeof code === 'string' || typeof code === 'number' ? { code } : {}),
  };
}

function validProduct(data: FirebaseFirestore.DocumentData, documentId: string) {
  return typeof data.name === 'string'
    && typeof data.sellerId === 'string'
    && typeof data.categoryId === 'string'
    && typeof data.price === 'number'
    && Number.isFinite(data.price)
    && data.price >= 0
    && typeof data.stock === 'number'
    && Number.isFinite(data.stock)
    && data.stock >= 0
    && documentId.length > 0;
}

function hasCurrentSearchPrefixes(data: FirebaseFirestore.DocumentData, sellerName: string) {
  if (!Array.isArray(data.searchPrefixes)) return false;
  const expected = buildProductSearchPrefixes(
    data,
    sellerName,
    productCategorySearchText(data.categoryId, categories),
  );
  return data.searchPrefixes.length === expected.length
    && data.searchPrefixes.every((prefix: unknown, index: number) => prefix === expected[index]);
}

function serializeProduct(
  documentId: string,
  data: FirebaseFirestore.DocumentData,
  sellerId: string,
  sellerData: FirebaseFirestore.DocumentData,
): PublicSearchProduct | null {
  if (!validProduct(data, documentId) || typeof sellerData.name !== 'string'
    || !isPublicProductSearchVisible(data.status, sellerData.status)) return null;
  const discountPrice = typeof data.discountPrice === 'number' && Number.isFinite(data.discountPrice)
    ? data.discountPrice
    : undefined;
  const date = data.createdAt?.toDate?.() || data.createdAt;

  return {
    id: documentId,
    name: data.name,
    description: typeof data.description === 'string' ? data.description : '',
    price: data.price,
    ...(discountPrice === undefined ? {} : { discountPrice }),
    images: Array.isArray(data.images) ? data.images.filter((image: unknown): image is string => typeof image === 'string').slice(0, 8) : [],
    videos: [],
    categoryId: data.categoryId,
    sellerId,
    regionId: typeof data.regionId === 'string' ? data.regionId : '',
    stock: data.stock,
    status: 'active',
    views: Number.isFinite(data.views) ? data.views : 0,
    favorites: Number.isFinite(data.favorites) ? data.favorites : 0,
    ...(Number.isFinite(data.ratingAverage) ? { ratingAverage: data.ratingAverage } : {}),
    ...(Number.isFinite(data.ratingCount) ? { ratingCount: data.ratingCount } : {}),
    ...(Number.isFinite(data.soldCount) ? { soldCount: data.soldCount } : {}),
    ...(date instanceof Date || typeof date === 'string' ? { createdAt: date } : {}),
    seller: {
      id: sellerId,
      name: sellerData.name,
      ...(sellerData.isVerifiedArtisan === true ? { isVerifiedArtisan: true } : {}),
      ...(Array.isArray(sellerData.deliveryOptions)
        ? { deliveryOptions: sellerData.deliveryOptions.filter((option: unknown): option is 'buyer-pickup' | 'seller-delivery' => option === 'buyer-pickup' || option === 'seller-delivery') }
        : {}),
    },
    sellerName: sellerData.name,
  };
}

function sortProducts(products: Array<{ product: PublicSearchProduct; score: number }>, sort: string) {
  return products.sort((left, right) => {
    if (sort === 'price-low') return effectivePrice(left.product) - effectivePrice(right.product) || right.score - left.score;
    if (sort === 'price-high') return effectivePrice(right.product) - effectivePrice(left.product) || right.score - left.score;
    if (sort === 'new') return dateValue(right.product.createdAt) - dateValue(left.product.createdAt) || right.score - left.score;
    if (sort === 'rating') return Number(right.product.ratingAverage || 0) - Number(left.product.ratingAverage || 0) || right.score - left.score;
    return right.score - left.score || right.product.views - left.product.views || left.product.id.localeCompare(right.product.id);
  });
}

function effectivePrice(product: PublicSearchProduct) {
  return product.discountPrice !== undefined && product.discountPrice < product.price ? product.discountPrice : product.price;
}

function dateValue(value: unknown) {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.getTime() : 0;
}

async function applyRateLimit(request: Request, scope: string, limit: number) {
  const identity = await verifyMarketplaceSession();
  await enforceActorRateLimit({
    scope,
    actorId: identity?.uid || requestActorHash(request),
    limit,
    windowMs: 60_000,
  });
}

async function loadMatchingProducts(input: {
  query: string;
  categoryId: string;
  sort: string;
  pageSize: number;
  cursor: { offset: number } | null;
}) {
  const db = getAdminDb();
  const queryHash = queryKey(input.query, input.categoryId, input.sort);
  const baseQuery = db.collectionGroup('products')
    .where('status', '==', 'active')
    .where('searchPrefixes', 'array-contains', productSearchIndexToken(input.query))
    .orderBy('views', 'desc')
    .orderBy(FieldPath.documentId(), 'desc');

  const matches: Array<{ product: PublicSearchProduct; score: number }> = [];
  const sellerCache = new Map<string, FirebaseFirestore.DocumentData | null>();
  let lastScanned: FirebaseFirestore.QueryDocumentSnapshot | null = null;
  let scanned = 0;

  while (scanned < MAX_SEARCH_SCAN) {
    const limit = Math.min(SEARCH_BATCH_SIZE, MAX_SEARCH_SCAN - scanned);
    let batchQuery = baseQuery.limit(limit);
    if (lastScanned) batchQuery = batchQuery.startAfter(lastScanned);
    const batch = await batchQuery.get();
    if (batch.empty) break;

    const batchSellerIds = [...new Set(batch.docs.flatMap((document) => {
      const path = document.ref.path.split('/');
      return path.length === 4 && path[0] === 'sellers' && path[2] === 'products' ? [path[1]] : [];
    }).filter((sellerId) => !sellerCache.has(sellerId)))];
    if (batchSellerIds.length) {
      const sellerSnapshots = await db.getAll(...batchSellerIds.map((sellerId) => db.collection('sellers').doc(sellerId)));
      sellerSnapshots.forEach((snapshot, index) => {
        sellerCache.set(batchSellerIds[index], snapshot.exists ? snapshot.data() || null : null);
      });
    }

    for (const document of batch.docs) {
      lastScanned = document;
      scanned += 1;
      const path = document.ref.path.split('/');
      if (path.length !== 4 || path[0] !== 'sellers' || path[2] !== 'products') continue;
      const sellerId = path[1];
      if (document.data().sellerId !== sellerId || !validProduct(document.data(), document.id)) continue;

      const sellerData = sellerCache.get(sellerId);
      if (!sellerData || typeof sellerData.name !== 'string'
        || !isPublicProductSearchVisible(document.data().status, sellerData.status)) continue;
      if (!hasCurrentSearchPrefixes(document.data(), sellerData.name)) continue;

      const score = rankProductSearchMatch(
        document.data(),
        input.query,
        sellerData.name,
        productCategorySearchText(document.data().categoryId, categories),
      );
      if (!score) continue;
      const product = serializeProduct(document.id, document.data(), sellerId, sellerData);
      if (!product || !productMatchesCategory(product.categoryId, input.categoryId, categories)) continue;
      matches.push({ product, score });
    }

    if (batch.size < limit) break;
  }

  const sorted = sortProducts(matches, input.sort);
  let sourceHasMore = false;
  if (scanned >= MAX_SEARCH_SCAN && lastScanned) {
    const remaining = await baseQuery.startAfter(lastScanned).limit(1).get();
    sourceHasMore = !remaining.empty;
  }
  const offset = input.cursor?.offset || 0;
  const page = paginateProductSearch(sorted, offset, input.pageSize);
  return {
    products: page.items.map(({ product }) => product),
    resultCount: sorted.length,
    nextCursor: page.nextOffset !== null
      ? Buffer.from(JSON.stringify({ offset: page.nextOffset, queryKey: queryHash })).toString('base64url')
      : null,
    truncated: scanned >= MAX_SEARCH_SCAN && sourceHasMore,
  };
}

async function buildSuggestions(query: string) {
  const db = getAdminDb();
  const token = productSearchIndexToken(query);
  const batch = await db.collectionGroup('products')
    .where('status', '==', 'active')
    .where('searchPrefixes', 'array-contains', token)
    .orderBy('views', 'desc')
    .orderBy(FieldPath.documentId(), 'desc')
    .limit(SUGGESTION_SCAN_LIMIT)
    .get();
  const sellerIds = [...new Set(batch.docs.flatMap((document) => {
    const path = document.ref.path.split('/');
    return path.length === 4 && path[0] === 'sellers' && path[2] === 'products' ? [path[1]] : [];
  }))];
  const sellerSnapshots = sellerIds.length
    ? await db.getAll(...sellerIds.map((sellerId) => db.collection('sellers').doc(sellerId)))
    : [];
  const sellerMap = new Map<string, FirebaseFirestore.DocumentData | null>();
  sellerSnapshots.forEach((snapshot, index) => {
    sellerMap.set(sellerIds[index], snapshot.exists ? snapshot.data() || null : null);
  });
  const productSuggestions = batch.docs.flatMap((document) => {
    const path = document.ref.path.split('/');
    if (path.length !== 4 || path[0] !== 'sellers' || path[2] !== 'products') return [];
    const sellerId = path[1];
    const seller = sellerMap.get(sellerId);
    const data = document.data();
    if (!seller || data.sellerId !== sellerId || !validProduct(data, document.id)
      || !isPublicProductSearchVisible(data.status, seller.status)) return [];
    if (typeof seller.name !== 'string' || !hasCurrentSearchPrefixes(data, seller.name)) return [];
    const score = rankProductSearchMatch(
      data,
      query,
      typeof seller.name === 'string' ? seller.name : '',
      productCategorySearchText(data.categoryId, categories),
    );
    if (!score) return [];
    return [{ id: document.id, name: data.name as string, score }];
  }).sort((left, right) => right.score - left.score).slice(0, 5);

  return {
    products: productSuggestions.map(({ id, name }) => ({
      id,
      label: name,
      type: 'product' as const,
      href: `/product/${encodeURIComponent(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''))}-${encodeURIComponent(id)}`,
    })),
    categories: productCategorySuggestions(query, categories, 5).map((category) => ({
      id: category.id,
      label: category.name,
      type: 'category' as const,
      href: `/search?category=${encodeURIComponent(category.id)}&q=${encodeURIComponent(query)}`,
    })),
  };
}

async function recordSearch(query: string, resultCount: number) {
  const safeQuery = sanitizeSearchAnalyticsQuery(query);
  if (!safeQuery) return;
  const db = getAdminDb();
  const documentId = createHash('sha256').update(safeQuery).digest('hex');
  const ref = db.collection('searchTermAnalytics').doc(documentId);
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(ref);
    transaction.set(ref, {
      query: safeQuery,
      searchCount: FieldValue.increment(1),
      zeroResultCount: FieldValue.increment(resultCount === 0 ? 1 : 0),
      lastResultCount: resultCount,
      updatedAt: new Date(),
      ...(existing.exists ? {} : { createdAt: new Date(), clickCount: 0 }),
    }, { merge: true });
  });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const type = url.searchParams.get('type') || 'results';

    if (type === 'popular') {
      await applyRateLimit(request, 'marketplace-search-popular', 30);
      const snapshot = await getAdminDb().collection('searchTermAnalytics')
        .orderBy('searchCount', 'desc')
        .limit(5)
        .get();
      return NextResponse.json({
        terms: snapshot.docs
          .map((document) => document.data().query)
          .filter((term): term is string => typeof term === 'string'),
      }, { headers: { 'Cache-Control': 'private, max-age=30' } });
    }
    if (type !== 'results' && type !== 'suggest') {
      return NextResponse.json({ error: 'Choose a valid search request type.' }, { status: 400 });
    }

    const rawCursor = url.searchParams.get('cursor');
    const cursor = rawCursor ? decodeCursor(rawCursor) : null;
    if (rawCursor && !cursor) return NextResponse.json({ error: 'Invalid search cursor. Start the search again.' }, { status: 400 });
    await applyRateLimit(
      request,
      cursor ? 'marketplace-search-page' : type === 'suggest' ? 'marketplace-search-suggestions' : 'marketplace-search-query',
      cursor ? 50 : type === 'suggest' ? 60 : 40,
    );

    const parsedQuery = parseProductSearchQuery(url.searchParams.get('q'));
    if ('error' in parsedQuery) return NextResponse.json({ error: parsedQuery.error }, { status: 400 });
    const categoryId = url.searchParams.get('category') || '';
    const parsedSort = parseProductSearchSort(url.searchParams.get('sort'));
    if ('error' in parsedSort) return NextResponse.json({ error: parsedSort.error }, { status: 400 });
    const sort = parsedSort.sort;
    const parsedLimit = parseProductSearchPageSize(url.searchParams.get('limit'), DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    if ('error' in parsedLimit) return NextResponse.json({ error: parsedLimit.error }, { status: 400 });
    const requestedLimit = parsedLimit.pageSize;
    if (categoryId && !categories.some((category) => category.id === categoryId && category.type === 'product')
      && !broadProductCategories.some((category) => category.id === categoryId)) {
      return NextResponse.json({ error: 'Choose a valid product category.' }, { status: 400 });
    }
    const expectedQueryKey = queryKey(parsedQuery.normalized, categoryId, sort);
    if (cursor && cursor.queryKey !== expectedQueryKey) return NextResponse.json({ error: 'Search filters changed. Start the search again.' }, { status: 400 });

    if (url.searchParams.get('type') === 'suggest') {
      const suggestions = await buildSuggestions(parsedQuery.normalized);
      return NextResponse.json(suggestions, { headers: { 'Cache-Control': 'private, max-age=15' } });
    }

    const result = await loadMatchingProducts({
      query: parsedQuery.normalized,
      categoryId,
      sort,
      pageSize: requestedLimit,
      cursor: cursor ? { offset: cursor.offset } : null,
    });
    if (!cursor && !result.truncated) await recordSearch(parsedQuery.normalized, result.resultCount);
    return NextResponse.json({
      products: result.products,
      resultCount: result.resultCount,
      nextCursor: result.nextCursor,
      truncated: result.truncated,
    }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, {
        status: 429,
        headers: { 'Retry-After': String(error.retryAfterSeconds), 'Cache-Control': 'no-store' },
      });
    }
    console.error('Marketplace product search failed:', safeErrorDetails(error));
    return NextResponse.json({ error: 'Search is temporarily unavailable. Please try again.' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    await applyRateLimit(request, 'marketplace-search-click', 60);
    const rawBody = await request.text();
    if (rawBody.length > 4_096) {
      return NextResponse.json({ error: 'Search interaction is too large.' }, { status: 413 });
    }
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid search interaction.' }, { status: 400 });
    }
    const parsed = productSearchClickSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid search interaction.' }, { status: 400 });

    const query = sanitizeSearchAnalyticsQuery(parsed.data.query);
    if (!query) return NextResponse.json({ error: 'Invalid search interaction.' }, { status: 400 });
    const db = getAdminDb();
    const productSnapshot = await db.collection('sellers').doc(parsed.data.sellerId)
      .collection('products').doc(parsed.data.productId).get();
    const productData = productSnapshot.data();
    if (!productSnapshot.exists || !productData
      || productData.sellerId !== parsed.data.sellerId || !validProduct(productData, parsed.data.productId)) {
      return NextResponse.json({ error: 'Search result is no longer available.' }, { status: 404 });
    }
    const sellerSnapshot = await db.collection('sellers').doc(parsed.data.sellerId).get();
    if (!sellerSnapshot.exists
      || !isPublicProductSearchVisible(productData.status, sellerSnapshot.data()?.status)) {
      return NextResponse.json({ error: 'Search result is no longer available.' }, { status: 404 });
    }
    const id = createHash('sha256').update(query).digest('hex');
    await db.collection('searchTermAnalytics').doc(id).set({
      query,
      clickCount: FieldValue.increment(1),
      updatedAt: new Date(),
    }, { merge: true });
    return NextResponse.json({ recorded: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, {
        status: 429,
        headers: { 'Retry-After': String(error.retryAfterSeconds), 'Cache-Control': 'no-store' },
      });
    }
    console.error('Marketplace search interaction failed:', safeErrorDetails(error));
    return NextResponse.json({ error: 'Search interaction could not be recorded.' }, { status: 503 });
  }
}
