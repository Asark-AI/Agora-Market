export type ProductSearchRecord = {
  name?: unknown;
  description?: unknown;
  categoryId?: unknown;
  barcode?: unknown;
  brand?: unknown;
  brandModel?: unknown;
  specifications?: unknown;
};

export type ProductSearchFields = {
  name: string;
  seller: string;
  category: string;
  details: string;
};

export type ProductSearchCategory = { id: string; name: string; parent?: string; type?: string };

export function isPublicProductSearchVisible(productStatus: unknown, sellerStatus: unknown) {
  return productStatus === 'active' && sellerStatus === 'active';
}

export const broadProductCategories = [
  { id: 'electronics', label: 'Electronics', match: ['electronics'] },
  { id: 'mobile', label: 'Phones & Tablets', match: ['mobile phones & tablets'] },
  { id: 'fashion', label: 'Fashion', match: ['fashion'] },
  { id: 'home', label: 'Home & Living', match: ['home'] },
  { id: 'beauty', label: 'Beauty', match: ['beauty'] },
  { id: 'automotive', label: 'Automotive', match: ['vehicles'] },
  { id: 'groceries', label: 'Groceries', match: ['groceries'] },
  { id: 'tools', label: 'Tools & Hardware', match: ['tools', 'hardware'] },
  { id: 'sports', label: 'Sports', match: ['sports'] },
  { id: 'kids', label: 'Kids', match: ['kids'] },
];

const MAX_INDEX_PREFIXES = 400;
export const MAX_PRODUCT_SEARCH_PREFIX_LENGTH = 24;
export const MAX_PRODUCT_SEARCH_SCAN = 300;
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 80;
const MAX_QUERY_TOKENS = 6;
const PRODUCT_SEARCH_SORTS = ['relevance', 'new', 'price-low', 'price-high', 'rating'] as const;

export function normalizeProductSearchText(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function productCategorySearchText(
  categoryId: unknown,
  categoryList: ProductSearchCategory[],
) {
  if (typeof categoryId !== 'string') return '';
  const category = categoryList.find((entry) => entry.id === categoryId);
  return category ? `${category.name} ${category.parent || ''}` : '';
}

export function productMatchesCategory(
  productCategoryId: string,
  selectedCategoryId: string,
  categoryList: ProductSearchCategory[],
) {
  if (!selectedCategoryId) return true;
  const broadCategory = broadProductCategories.find((category) => category.id === selectedCategoryId);
  if (!broadCategory) return productCategoryId === selectedCategoryId;
  const category = categoryList.find((entry) => entry.id === productCategoryId);
  const parent = category?.parent?.toLowerCase() || '';
  return broadCategory.match.some((term) => parent.includes(term));
}

function descriptionText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return Object.values(value).filter((entry): entry is string => typeof entry === 'string').join(' ');
}

function specificationText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const record = entry as Record<string, unknown>;
    return [record.name, record.value].filter((item): item is string => typeof item === 'string');
  }).join(' ');
}

export function productSearchFields(
  product: ProductSearchRecord,
  sellerName = '',
  categoryText = '',
): ProductSearchFields {
  const brand = [product.brand, product.brandModel]
    .filter((value): value is string => typeof value === 'string')
    .join(' ');

  return {
    name: normalizeProductSearchText(typeof product.name === 'string' ? product.name : ''),
    seller: normalizeProductSearchText(sellerName),
    category: normalizeProductSearchText(categoryText),
    details: normalizeProductSearchText([
      descriptionText(product.description),
      brand,
      specificationText(product.specifications),
      typeof product.barcode === 'string' ? product.barcode : '',
    ].join(' ')),
  };
}

export function buildProductSearchPrefixes(
  product: ProductSearchRecord,
  sellerName = '',
  categoryText = '',
): string[] {
  const fields = productSearchFields(product, sellerName, categoryText);
  const prefixes = new Set<string>();

  for (const value of [fields.name, fields.seller, fields.category, fields.details]) {
    for (const token of value.split(' ')) {
      if (token.length < MIN_QUERY_LENGTH) continue;
      const maxLength = Math.min(token.length, MAX_PRODUCT_SEARCH_PREFIX_LENGTH);
      for (let length = MIN_QUERY_LENGTH; length <= maxLength; length += 1) {
        prefixes.add(token.slice(0, length));
        if (prefixes.size >= MAX_INDEX_PREFIXES) return [...prefixes];
      }
    }
  }

  return [...prefixes];
}

export function productSearchIndexToken(query: string) {
  return query.split(' ')[0].slice(0, MAX_PRODUCT_SEARCH_PREFIX_LENGTH);
}

export function parseProductSearchQuery(value: unknown) {
  if (typeof value !== 'string') return { error: 'Enter a search term.' } as const;
  const rawNormalized = normalizeProductSearchText(value);
  if (rawNormalized.length < MIN_QUERY_LENGTH) return { error: 'Enter at least 2 letters or numbers.' } as const;
  if (rawNormalized.length > MAX_QUERY_LENGTH) return { error: 'Search terms must be 80 characters or fewer.' } as const;
  const tokens = [...new Set(rawNormalized.split(' ').filter(Boolean))];
  if (tokens.length > MAX_QUERY_TOKENS) return { error: 'Use 6 words or fewer in a search.' } as const;
  const indexableTokens = tokens.filter((token) => token.length >= MIN_QUERY_LENGTH);
  if (!indexableTokens.length) return { error: 'Include a search word with at least 2 letters or numbers.' } as const;
  return { normalized: indexableTokens.join(' '), tokens: indexableTokens } as const;
}

export function parseProductSearchSort(value: string | null) {
  const sort = value || 'relevance';
  const validSort = PRODUCT_SEARCH_SORTS.find((option) => option === sort);
  return validSort ? { sort: validSort } : { error: 'Choose a valid sort order.' };
}

export function parseProductSearchPageSize(value: string | null, defaultSize: number, maxSize: number) {
  const pageSize = value === null ? defaultSize : Number(value);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > maxSize) {
    return { error: `Page size must be between 1 and ${maxSize}.` };
  }
  return { pageSize };
}

function tokensMatch(fields: ProductSearchFields, tokens: string[]) {
  const searchable = `${fields.name} ${fields.seller} ${fields.category} ${fields.details}`.split(' ');
  return tokens.every((token) => searchable.some((word) => word.startsWith(token)));
}

export function rankProductSearchMatch(
  product: ProductSearchRecord,
  query: string,
  sellerName = '',
  categoryText = '',
): number {
  const fields = productSearchFields(product, sellerName, categoryText);
  const tokens = query.split(' ').filter(Boolean);
  if (!tokens.length || !tokensMatch(fields, tokens)) return 0;

  if (fields.name === query) return 1_000;
  if (fields.name.startsWith(query)) return 900;
  if (fields.name.includes(query)) return 800;
  if (tokens.every((token) => fields.name.split(' ').some((word) => word.startsWith(token)))) return 700;
  if (fields.seller === query || fields.seller.startsWith(query)) return 600;
  if (fields.seller.includes(query)) return 550;
  if (fields.category.startsWith(query) || fields.category.includes(query)) return 450;
  if (tokens.every((token) => fields.details.split(' ').some((word) => word.startsWith(token)))) return 300;
  return 200;
}

export function paginateProductSearch<T>(items: T[], offset: number, pageSize: number) {
  const page = items.slice(offset, offset + pageSize);
  return {
    items: page,
    nextOffset: offset + page.length < items.length ? offset + page.length : null,
  };
}

export function productCategorySuggestions(
  query: string,
  categoryList: ProductSearchCategory[],
  limit = 5,
) {
  const normalized = normalizeProductSearchText(query);
  if (!normalized) return [];

  return categoryList
    .filter((category) => !category.type || category.type === 'product')
    .map((category) => ({
      id: category.id,
      name: category.name,
      parent: category.parent,
      normalized: normalizeProductSearchText(`${category.name} ${category.parent || ''}`),
    }))
    .filter((category) => category.normalized.includes(normalized) || category.normalized.split(' ').some((word) => word.startsWith(normalized)))
    .slice(0, limit)
    .map(({ id, name, parent }) => ({ id, name, parent }));
}

export function sanitizeSearchAnalyticsQuery(value: string) {
  return normalizeProductSearchText(value
    .replace(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi, '')
    .replace(/\b(?:\+?\d[\d\s().-]{6,}\d)\b/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}
