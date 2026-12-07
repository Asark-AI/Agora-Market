'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, LoaderCircle, RotateCcw, Search } from 'lucide-react';
import { ProductCard, type ProductCardProduct } from '@/components/product-card';
import { Button } from '@/components/ui/button';
import { categories } from '@/lib/data';
import { createDebouncedTask, DEFAULT_SEARCH_DEBOUNCE_MS, isLatestSearchRequest } from '@/lib/search-timing';
import { fetchSearchPayload } from '@/lib/search-request';

type SearchResponse = {
  products: ProductCardProduct[];
  resultCount: number;
  nextCursor: string | null;
  truncated: boolean;
};

function isProduct(value: unknown): value is ProductCardProduct {
  if (!value || typeof value !== 'object') return false;
  const product = value as Record<string, unknown>;
  return typeof product.id === 'string'
    && typeof product.name === 'string'
    && typeof product.sellerId === 'string'
    && typeof product.categoryId === 'string'
    && typeof product.price === 'number'
    && typeof product.stock === 'number'
    && product.status === 'active'
    && Array.isArray(product.images)
    && Array.isArray(product.videos)
    && Boolean(product.seller && typeof product.seller === 'object');
}

function isSearchResponse(value: unknown): value is SearchResponse {
  if (!value || typeof value !== 'object') return false;
  const response = value as Record<string, unknown>;
  return Array.isArray(response.products)
    && response.products.every(isProduct)
    && typeof response.resultCount === 'number'
    && Number.isInteger(response.resultCount)
    && response.resultCount >= 0
    && (typeof response.nextCursor === 'string' || response.nextCursor === null)
    && typeof response.truncated === 'boolean';
}

function SearchSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="overflow-hidden rounded-xl border border-[#2a2f34] bg-[#171B1F]">
          <div className="aspect-square bg-[#24292e] motion-safe:animate-pulse motion-reduce:animate-none" />
          <div className="space-y-2 p-3">
            <div className="h-4 rounded bg-[#24292e] motion-safe:animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-2/3 rounded bg-[#24292e] motion-safe:animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-1/2 rounded bg-[#24292e] motion-safe:animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MarketplaceSearchResults({
  query,
  categoryId,
  sort,
}: {
  query: string;
  categoryId: string;
  sort: string;
}) {
  const [products, setProducts] = useState<ProductCardProduct[]>([]);
  const [resultCount, setResultCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const sequence = useRef(0);
  const pageController = useRef<AbortController | null>(null);
  const searchDebouncer = useRef(createDebouncedTask(DEFAULT_SEARCH_DEBOUNCE_MS));

  useEffect(() => {
    const requestId = sequence.current + 1;
    sequence.current = requestId;
    pageController.current?.abort();
    const controller = new AbortController();
    pageController.current = controller;
    let active = true;
    const normalizedQuery = query.trim();
    setProducts([]);
    setResultCount(0);
    setNextCursor(null);
    setTruncated(false);
    setError('');
    setLoading(true);
    setLoadingMore(false);
    setRetrying(false);

    searchDebouncer.current.schedule(async () => {
      try {
        const params = new URLSearchParams({ q: normalizedQuery, limit: '24', sort });
        if (categoryId) params.set('category', categoryId);
        const { response, payload } = await fetchSearchPayload(
          `/api/search?${params.toString()}`,
          controller.signal,
          { onRetry: () => { if (active) setRetrying(true); } },
        );
        if (!response.ok) {
          const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Search could not be completed.';
          throw new Error(message);
        }
        if (!isSearchResponse(payload)) {
          throw new Error('The search response was invalid. Please try again.');
        }
        if (active && isLatestSearchRequest(requestId, sequence.current, controller.signal)) {
          setProducts(payload.products);
          setResultCount(payload.resultCount);
          setNextCursor(payload.nextCursor);
          setTruncated(payload.truncated);
        }
      } catch (requestError) {
        if (active && isLatestSearchRequest(requestId, sequence.current, controller.signal)
          && !(requestError instanceof DOMException && requestError.name === 'AbortError')) {
          setError(requestError instanceof Error ? requestError.message : 'Search could not be completed.');
        }
      } finally {
        if (active && isLatestSearchRequest(requestId, sequence.current, controller.signal)) {
          setLoading(false);
          setRetrying(false);
        }
      }
    });

    return () => {
      active = false;
      searchDebouncer.current?.cancel();
      controller.abort();
      if (pageController.current === controller) pageController.current = null;
    };
  }, [query, categoryId, sort, retryKey]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    const controller = new AbortController();
    pageController.current?.abort();
    pageController.current = controller;
    const requestId = sequence.current;
    setLoadingMore(true);
    setError('');
    try {
      const params = new URLSearchParams({ q: query.trim(), limit: '24', sort, cursor: nextCursor });
      if (categoryId) params.set('category', categoryId);
      const { response, payload } = await fetchSearchPayload(
        `/api/search?${params.toString()}`,
        controller.signal,
      );
      if (!response.ok) {
        const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'More search results could not be loaded.';
        throw new Error(message);
      }
      if (!isSearchResponse(payload)) {
        throw new Error('The search response was invalid. Please try again.');
      }
      if (isLatestSearchRequest(requestId, sequence.current, controller.signal)) {
        setProducts((current) => {
          const knownIds = new Set(current.map((product) => product.id));
          return [...current, ...payload.products.filter((product) => !knownIds.has(product.id))];
        });
        setNextCursor(payload.nextCursor);
        setTruncated((current) => current || payload.truncated);
      }
    } catch (requestError) {
      if (isLatestSearchRequest(requestId, sequence.current, controller.signal)
        && !(requestError instanceof DOMException && requestError.name === 'AbortError')) {
        setError(requestError instanceof Error ? requestError.message : 'More search results could not be loaded.');
      }
    } finally {
      if (isLatestSearchRequest(requestId, sequence.current, controller.signal)) setLoadingMore(false);
      if (pageController.current === controller) pageController.current = null;
    }
  };

  const recordProductClick = (product: ProductCardProduct) => {
    void fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ event: 'click', query, sellerId: product.sellerId, productId: product.id }),
      keepalive: true,
    }).then((response) => {
      if (!response.ok) console.warn('Marketplace search click analytics was not recorded.');
    }).catch(() => {
      console.warn('Marketplace search click analytics could not reach the server.');
    });
  };

  const selectedCategory = categories.find((category) => category.id === categoryId);
  const retrySearch = () => {
    if (products.length > 0 && nextCursor) {
      void loadMore();
      return;
    }
    setRetryKey((current) => current + 1);
  };

  return (
    <section className="mt-4" aria-busy={loading || loadingMore}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold text-white">Results for “{query}”</h1>
          <p className="mt-1 text-xs text-[#9299A1]" role="status" aria-live="polite" aria-atomic="true">
            {selectedCategory ? `${selectedCategory.name} · ` : ''}
            {loading
              ? retrying ? 'Search is temporarily unavailable; retrying…' : 'Searching listings…'
              : loadingMore ? `${products.length} products loaded; loading more…`
                : error ? ''
                  : truncated ? `${products.length} loaded; more may match`
                    : `${products.length} of ${resultCount} products loaded`}
          </p>
        </div>
        <Link href="/search" className="text-xs font-medium text-primary hover:underline">Clear search</Link>
      </div>

      <nav className="mb-3 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Sort search results">
        {[
          ['Relevant', 'relevance'],
          ['Newest', 'new'],
          ['Price: low to high', 'price-low'],
          ['Price: high to low', 'price-high'],
          ['Top rated', 'rating'],
        ].map(([label, value]) => {
          const params = new URLSearchParams({ q: query });
          if (categoryId) params.set('category', categoryId);
          if (value !== 'relevance') params.set('sort', value);
          return (
            <Link
              key={value}
              href={`/search?${params.toString()}`}
              aria-current={sort === value ? 'page' : undefined}
              className={`shrink-0 rounded-full border px-3 py-2 text-[10px] font-medium ${
                sort === value ? 'border-[#D4A72C]/50 bg-[#D4A72C]/10 text-[#F0C75E]' : 'border-[#2a2f34] text-[#B7BCC3]'
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      {error && (
        <div role="alert" className="mb-4 flex flex-wrap items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0 flex-1">{error}</p>
          <Button type="button" variant="outline" onClick={retrySearch} className="min-h-9 border-red-200/30 bg-transparent text-red-50 hover:bg-red-100/10">
            <RotateCcw className="mr-2 size-4" />
            Try again
          </Button>
        </div>
      )}

      {loading ? <SearchSkeleton /> : products.length > 0 ? (
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <div key={`${product.sellerId}:${product.id}`} className="min-w-0">
              <ProductCard product={product} onProductClick={recordProductClick} />
            </div>
          ))}
        </div>
      ) : !error && !nextCursor ? (
        <div className="rounded-2xl border border-[#2a2f34] bg-[#14171A] px-5 py-12 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#D4A72C]/10 text-[#F0C75E]">
            <Search className="size-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-white">{truncated ? 'Search is too broad' : 'No products found'}</h2>
          <p className="mt-1 text-sm text-[#9299A1]">
            {truncated ? 'Refine your search to check more relevant matches.' : 'Try different words or browse a category.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {categories.filter((category) => category.type === 'product').slice(0, 6).map((category) => (
              <Link key={category.id} href={`/search?category=${encodeURIComponent(category.id)}`} className="rounded-full border border-[#2a2f34] px-3 py-2 text-xs text-[#F0C75E] hover:border-[#D4A72C]/50">
                {category.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {truncated && <p className="mt-4 text-center text-xs text-[#9299A1]">This search is broad. Refine the query for more relevant results.</p>}

      {nextCursor && (
        <div className="mt-6 flex justify-center">
          <Button type="button" onClick={() => void loadMore()} disabled={loadingMore} variant="outline" className="border-[#2a2f34] bg-[#171B1F] text-white hover:bg-[#24292e]">
            {loadingMore ? <><LoaderCircle className="mr-2 size-4 animate-spin" />Loading more</> : 'Load more products'}
          </Button>
        </div>
      )}
    </section>
  );
}
