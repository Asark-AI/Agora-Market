import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchSearchPayload,
  SearchRequestTimeoutError,
} from '../src/lib/search-request.ts';

test('retries one transient server error and returns the successful payload', async () => {
  const controller = new AbortController();
  let requests = 0;
  let retries = 0;
  const result = await fetchSearchPayload('/api/search', controller.signal, {
    retryDelayMs: 0,
    fetcher: async () => {
      requests += 1;
      return requests === 1
        ? new Response(JSON.stringify({ error: 'Unavailable' }), { status: 503 })
        : new Response(JSON.stringify({ products: [] }), { status: 200 });
    },
    onRetry: () => { retries += 1; },
  });

  assert.equal(requests, 2);
  assert.equal(retries, 1);
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.payload, { products: [] });
});

test('does not retry client errors', async () => {
  const controller = new AbortController();
  let requests = 0;
  const result = await fetchSearchPayload('/api/search', controller.signal, {
    fetcher: async () => {
      requests += 1;
      return new Response(JSON.stringify({ error: 'Invalid query' }), { status: 400 });
    },
  });

  assert.equal(requests, 1);
  assert.equal(result.response.status, 400);
});

test('aborts and reports a search request timeout', async () => {
  const controller = new AbortController();
  const fetcher: typeof fetch = async (_input, init) => new Promise((_, reject) => {
    const signal = init?.signal;
    if (!signal) throw new Error('Expected request signal.');
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });

  await assert.rejects(
    fetchSearchPayload('/api/search', controller.signal, { fetcher, timeoutMs: 10 }),
    SearchRequestTimeoutError,
  );
});
