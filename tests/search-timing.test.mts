import assert from 'node:assert/strict';
import test from 'node:test';
import { createDebouncedTask, isLatestSearchRequest } from '../src/lib/search-timing.ts';

test('resets the debounce timer and runs only the most recent task', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const calls: string[] = [];
  const debouncer = createDebouncedTask(400);

  debouncer.schedule(() => calls.push('stale'));
  context.mock.timers.tick(250);
  debouncer.schedule(() => calls.push('latest'));
  context.mock.timers.tick(399);
  assert.deepEqual(calls, []);
  context.mock.timers.tick(1);
  assert.deepEqual(calls, ['latest']);
  debouncer.cancel();
});

test('cancels a pending debounce task on cleanup', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const calls: number[] = [];
  const debouncer = createDebouncedTask(400);

  debouncer.schedule(() => calls.push(1));
  context.mock.timers.tick(200);
  debouncer.cancel();
  context.mock.timers.tick(500);
  assert.deepEqual(calls, []);
});

test('ignores stale and aborted search responses', () => {
  const currentRequest = new AbortController();
  const staleRequest = new AbortController();
  const abortedRequest = new AbortController();
  abortedRequest.abort();

  assert.equal(isLatestSearchRequest(3, 3, currentRequest.signal), true);
  assert.equal(isLatestSearchRequest(2, 3, staleRequest.signal), false);
  assert.equal(isLatestSearchRequest(3, 3, abortedRequest.signal), false);
});
