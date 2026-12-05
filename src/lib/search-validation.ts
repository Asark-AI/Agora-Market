import { z } from 'zod';
import { MAX_PRODUCT_SEARCH_SCAN } from './product-search.ts';

export const productSearchCursorSchema = z.object({
  offset: z.number().int().min(0).max(MAX_PRODUCT_SEARCH_SCAN),
  queryKey: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const productSearchClickSchema = z.object({
  event: z.literal('click'),
  query: z.string().trim().min(2).max(80),
  sellerId: z.string().min(1).max(128).regex(/^[^/]+$/),
  productId: z.string().min(1).max(128).regex(/^[^/]+$/),
}).strict();
