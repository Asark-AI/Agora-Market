'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Camera, Heart, LoaderCircle, Search, ShoppingBag, Sparkles, UserRound, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { createDebouncedTask, DEFAULT_SEARCH_DEBOUNCE_MS } from '@/lib/search-timing';

const navLinks = [
  { href: '/search', label: 'Explore' },
  { href: '/categories', label: 'Categories' },
  { href: '/wishlist', label: 'Wishlist' },
  { href: '/profile?tab=orders', label: 'Orders' },
];

type SearchSuggestion = {
  id: string;
  label: string;
  type: 'product' | 'category' | 'recent' | 'popular';
  href: string;
};

const RECENT_SEARCH_KEY = 'agora-recent-searches';

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [popularSearches, setPopularSearches] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState('');
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const popularSearchRequested = useRef(false);
  const suggestionDebouncer = useRef(createDebouncedTask(DEFAULT_SEARCH_DEBOUNCE_MS));
  const cartItemCount = useCart((state) =>
    state.items.reduce((sum, item) => sum + item.quantity, 0),
  );
  const hasWishlistItems = useWishlist((state) => state.items.length > 0);
  const supportsPageSearch = ['/search', '/products', '/categories', '/flash-deals'].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  const selectedSearchCategory = pathname === '/search' ? searchParams.get('category') : null;
  const isVisualSearch = pathname === '/search' && searchParams.get('mode') === 'visual';
  const isAiSearch = pathname === '/search' && searchParams.get('mode') === 'ai';
  const searchAction = supportsPageSearch ? pathname : '/search';
  const searchPlaceholder = pathname.startsWith('/products')
    ? 'Search products, brands, categories...'
    : pathname.startsWith('/categories')
      ? 'Search departments or categories'
      : pathname.startsWith('/flash-deals')
        ? 'Search deals'
        : 'Search products, sellers, and deals';
  const updateSearchMode = (nextMode: 'visual' | 'ai') => {
    const params = new URLSearchParams();
    if (searchTerm.trim()) params.set('q', searchTerm.trim());
    if (selectedSearchCategory) params.set('category', selectedSearchCategory);
    const activeMode = isVisualSearch ? 'visual' : isAiSearch ? 'ai' : null;
    if (activeMode !== nextMode) params.set('mode', nextMode);
    const query = params.toString();
    const searchUrl = `/search${query ? `?${query}` : ''}`;
    if (pathname === '/search') {
      window.history.pushState(null, '', searchUrl);
      return;
    }
    router.push(searchUrl);
  };

  useEffect(() => {
    setSearchTerm(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(RECENT_SEARCH_KEY) || '[]');
      if (Array.isArray(stored)) {
        setRecentSearches(stored.filter((entry): entry is string => typeof entry === 'string').slice(0, 6));
      }
    } catch {
      setRecentSearches([]);
    }
  }, []);

  useEffect(() => {
    const query = searchTerm.trim();
    if (query.length < 2 || isAiSearch || isVisualSearch) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      setSuggestionsError('');
      setActiveSuggestion(-1);
      return;
    }

    const controller = new AbortController();
    let active = true;
    suggestionDebouncer.current.schedule(async () => {
      setSuggestionsLoading(true);
      setSuggestionsError('');
      try {
        const response = await fetch(`/api/search?type=suggest&q=${encodeURIComponent(query)}`, {
          cache: 'no-store',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Suggestions are temporarily unavailable.';
          throw new Error(message);
        }
        if (!payload || typeof payload !== 'object'
          || !('products' in payload) || !Array.isArray(payload.products)
          || !('categories' in payload) || !Array.isArray(payload.categories)) {
          throw new Error('Search suggestions could not be loaded.');
        }
        const productSuggestions = payload.products.flatMap((entry, index) => {
          if (!entry || typeof entry !== 'object' || !('label' in entry) || typeof entry.label !== 'string'
            || !('href' in entry) || typeof entry.href !== 'string' || !('id' in entry) || typeof entry.id !== 'string') return [];
          return [{ id: `product-${entry.id}`, label: entry.label, href: entry.href, type: 'product' as const, order: index }];
        });
        const categorySuggestions = payload.categories.flatMap((entry, index) => {
          if (!entry || typeof entry !== 'object' || !('label' in entry) || typeof entry.label !== 'string'
            || !('href' in entry) || typeof entry.href !== 'string' || !('id' in entry) || typeof entry.id !== 'string') return [];
          return [{ id: `category-${entry.id}`, label: entry.label, href: entry.href, type: 'category' as const, order: index }];
        });
        if (active) setSuggestions([...productSuggestions, ...categorySuggestions].slice(0, 8));
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === 'AbortError')) {
          setSuggestionsError(error instanceof Error ? error.message : 'Search suggestions could not be loaded.');
          setSuggestions([]);
        }
      } finally {
        if (active) setSuggestionsLoading(false);
      }
    });

    return () => {
      active = false;
      suggestionDebouncer.current?.cancel();
      controller.abort();
    };
  }, [searchTerm, isAiSearch, isVisualSearch]);

  const saveRecentSearch = (value: string) => {
    const normalized = value.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (normalized.length < 2) return;
    const next = [normalized, ...recentSearches.filter((entry) => entry.toLowerCase() !== normalized.toLowerCase())].slice(0, 6);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
    } catch {
      console.warn('Recent searches could not be saved in this browser.');
    }
  };

  const currentSuggestions: SearchSuggestion[] = searchTerm.trim().length >= 2
    ? suggestions
    : recentSearches.map((term) => ({ id: `recent-${term}`, label: term, type: 'recent', href: `/search?q=${encodeURIComponent(term)}` }));
  const fallbackSuggestions = !searchTerm.trim() && currentSuggestions.length === 0
    ? popularSearches.map((term) => ({ id: `popular-${term}`, label: term, type: 'popular' as const, href: `/search?q=${encodeURIComponent(term)}` }))
    : [];
  const visibleSuggestions = currentSuggestions.length ? currentSuggestions : fallbackSuggestions;

  const chooseSuggestion = (suggestion: SearchSuggestion) => {
    saveRecentSearch(searchTerm.trim() || suggestion.label);
    setSearchTerm(suggestion.type === 'product' ? searchTerm : suggestion.label);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
    router.push(suggestion.href);
  };

  const handleSearchFocus = () => {
    setSuggestionsOpen(true);
    if (!popularSearchRequested.current) {
      popularSearchRequested.current = true;
      void fetch('/api/search?type=popular', { cache: 'no-store', headers: { Accept: 'application/json' } })
        .then(async (response) => {
          if (!response.ok) throw new Error('Popular searches could not be loaded.');
          const payload: unknown = await response.json();
          if (payload && typeof payload === 'object' && 'terms' in payload && Array.isArray(payload.terms)) {
            setPopularSearches(payload.terms.filter((term): term is string => typeof term === 'string').slice(0, 5));
            return;
          }
          throw new Error('The popular search response was invalid.');
        })
        .catch((error: unknown) => {
          popularSearchRequested.current = false;
          console.warn('Popular searches could not be loaded.', error);
          setSuggestionsError(error instanceof Error ? error.message : 'Popular searches could not be loaded.');
        });
    }
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
      return;
    }
    if (event.key === 'ArrowDown' && visibleSuggestions.length) {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((current) => Math.min(current + 1, visibleSuggestions.length - 1));
    }
    if (event.key === 'ArrowUp' && visibleSuggestions.length) {
      event.preventDefault();
      setActiveSuggestion((current) => Math.max(current - 1, 0));
    }
    if (event.key === 'Enter' && activeSuggestion >= 0 && visibleSuggestions[activeSuggestion]) {
      event.preventDefault();
      chooseSuggestion(visibleSuggestions[activeSuggestion]);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0B0D0F]/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-[60px] max-w-7xl flex-wrap items-center gap-3 px-4 py-2 sm:px-6 md:min-h-[68px] md:flex-nowrap">
        <form
          action={searchAction}
          onSubmit={() => {
            saveRecentSearch(searchTerm);
            setSuggestionsOpen(false);
          }}
          className="order-last basis-full md:order-none md:block md:min-w-0 md:flex-1 md:basis-auto"
        >
          {selectedSearchCategory && <input type="hidden" name="category" value={selectedSearchCategory} />}
          <div className="relative">
            {suggestionsLoading
              ? <LoaderCircle aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-[#F0C75E] md:left-4" />
              : <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#858B94] md:left-4 md:text-[#B7BCC3]" />}
            <Input
              ref={inputRef}
              name="q"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onFocus={handleSearchFocus}
              onBlur={() => setSuggestionsOpen(false)}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && visibleSuggestions.length > 0}
              aria-controls="marketplace-search-suggestions"
              aria-activedescendant={activeSuggestion >= 0 ? `marketplace-search-suggestion-${activeSuggestion}` : undefined}
              className="h-11 w-full rounded-xl border border-[#2a2f34] bg-[#14171A] pl-10 pr-[7.25rem] text-sm text-white placeholder:text-[#858B94] shadow-sm transition-colors focus-visible:border-[#D4A72C]/60 focus-visible:ring-2 focus-visible:ring-[#D4A72C]/20 md:rounded-full md:bg-[#101316] md:pl-11 md:pr-[7.5rem] md:focus-visible:ring-[#D4A72C]/40"
            />
            {searchTerm && (
              <button type="button" onClick={() => { setSearchTerm(''); setSuggestions([]); inputRef.current?.focus(); }} aria-label="Clear search" className="absolute right-[4.75rem] top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-[#9299A1] hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A72C]/60">
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => updateSearchMode('ai')}
              aria-label={isAiSearch ? 'Return to text search' : 'AI Search'}
              aria-pressed={isAiSearch}
              title={isAiSearch ? 'Return to text search' : 'AI Search'}
              className={`absolute right-10 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A72C]/60 ${
                isAiSearch
                  ? 'bg-[#D4A72C]/15 text-[#F0C75E]'
                  : 'text-[#9299A1] hover:bg-white/5 hover:text-[#F0C75E]'
              }`}
            >
              <Sparkles aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => updateSearchMode('visual')}
              aria-label={isVisualSearch ? 'Return to text search' : 'Search by image'}
              aria-pressed={isVisualSearch}
              title={isVisualSearch ? 'Return to text search' : 'Search by image'}
              className={`absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A72C]/60 ${
                isVisualSearch
                  ? 'bg-[#D4A72C]/15 text-[#F0C75E]'
                  : 'text-[#9299A1] hover:bg-white/5 hover:text-[#F0C75E]'
              }`}
            >
              <Camera aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
            </button>
            {suggestionsOpen && (visibleSuggestions.length > 0 || suggestionsError) && (
              <div id="marketplace-search-suggestions" role="listbox" aria-label="Search suggestions" className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-xl border border-[#30363d] bg-[#101316] p-1.5 shadow-2xl">
                {suggestionsError && <p role="status" className="px-3 py-2 text-xs text-[#B7BCC3]">{suggestionsError}</p>}
                {visibleSuggestions.map((suggestion, index) => (
                  <button
                    key={suggestion.id}
                    id={`marketplace-search-suggestion-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseSuggestion(suggestion)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${activeSuggestion === index ? 'bg-[#D4A72C]/10 text-[#F0C75E]' : 'text-[#E7EAED] hover:bg-white/5'}`}
                  >
                    <span className="truncate">{suggestion.label}</span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wide text-[#777f88]">{suggestion.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>

        <nav className="hidden items-center gap-2 lg:flex">
          {navLinks.map(({ href, label }) => (
            <Link
              key={label}
              href={href}
              className="rounded-full px-3 py-2 text-sm font-medium text-[#B7BCC3] transition hover:bg-[#171B1F] hover:text-white"
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {hasWishlistItems && (
            <Link href="/wishlist" className="inline-flex size-9 items-center justify-center rounded-xl text-[#B7BCC3] transition hover:bg-[#171B1F] hover:text-[#F0C75E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:size-10" aria-label="Wishlist">
              <Heart className="size-[18px]" strokeWidth={1.8} />
            </Link>
          )}
          <Link href="/cart" className="relative hidden size-9 items-center justify-center rounded-xl bg-[#D4A72C]/10 text-[#F0C75E] transition hover:bg-[#D4A72C]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:size-10 md:inline-flex" aria-label={cartItemCount > 0 ? `Cart, ${cartItemCount} ${cartItemCount === 1 ? 'item' : 'items'}` : 'Cart'}>
            <ShoppingBag className="size-[18px]" strokeWidth={1.8} />
            {cartItemCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[#0B0D0F] bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">{cartItemCount > 99 ? '99+' : cartItemCount}</span>}
          </Link>
          <Link href="/profile" className="hidden size-9 items-center justify-center rounded-xl text-[#B7BCC3] transition hover:bg-[#171B1F] hover:text-[#F0C75E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:size-10 md:inline-flex" aria-label="Account">
            <UserRound className="size-[18px]" strokeWidth={1.8} />
          </Link>
        </div>
      </div>

    </header>
  );
}
