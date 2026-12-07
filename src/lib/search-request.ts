export const SEARCH_REQUEST_TIMEOUT_MS = 8_000;
export const SEARCH_RETRY_DELAY_MS = 600;

export class SearchRequestTimeoutError extends Error {
  constructor() {
    super('Search timed out. Check your connection and try again.');
    this.name = 'SearchRequestTimeoutError';
  }
}

export class SearchConnectionError extends Error {
  constructor() {
    super('Search could not connect. Check your connection and try again.');
    this.name = 'SearchConnectionError';
  }
}

type SearchRequestOptions = {
  onRetry?: () => void;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  retryDelayMs?: number;
};

function abortError() {
  return new DOMException('The search request was cancelled.', 'AbortError');
}

function waitBeforeRetry(signal: AbortSignal, delayMs: number) {
  if (signal.aborted) return Promise.reject(abortError());

  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, delayMs);
    const cancel = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      reject(abortError());
    };
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export async function fetchSearchPayload(
  url: string,
  signal: AbortSignal,
  options: SearchRequestOptions = {},
): Promise<{ response: Response; payload: unknown }> {
  const fetcher = options.fetcher || fetch;
  const timeoutMs = options.timeoutMs ?? SEARCH_REQUEST_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs
    ?? Math.floor(SEARCH_RETRY_DELAY_MS * (0.5 + Math.random()));

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal.aborted) throw abortError();

    const controller = new AbortController();
    const forwardAbort = () => controller.abort();
    signal.addEventListener('abort', forwardAbort, { once: true });
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetcher(url, {
        cache: 'no-store',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (response.status >= 500 && attempt === 0) {
        clearTimeout(timeout);
        options.onRetry?.();
        await waitBeforeRetry(signal, retryDelayMs);
        continue;
      }

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch (error) {
        if (signal.aborted) throw error;
        if (timedOut) throw new SearchRequestTimeoutError();
        payload = null;
      }
      return { response, payload };
    } catch (error) {
      if (signal.aborted) throw error;
      if (timedOut) throw new SearchRequestTimeoutError();
      if (attempt === 0 && error instanceof TypeError) {
        clearTimeout(timeout);
        options.onRetry?.();
        await waitBeforeRetry(signal, retryDelayMs);
        continue;
      }
      if (error instanceof TypeError) throw new SearchConnectionError();
      throw error;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', forwardAbort);
    }
  }

  throw new SearchConnectionError();
}
