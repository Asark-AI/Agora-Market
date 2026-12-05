export const DEFAULT_SEARCH_DEBOUNCE_MS = 400;

export function createDebouncedTask(delayMs = DEFAULT_SEARCH_DEBOUNCE_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  return {
    schedule(task: () => void | Promise<void>) {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        void task();
      }, delayMs);
    },
    cancel,
  };
}

export function isLatestSearchRequest(requestId: number, latestRequestId: number, signal: AbortSignal) {
  return requestId === latestRequestId && !signal.aborted;
}
