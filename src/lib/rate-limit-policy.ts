export function getRateLimitRetryAfterSeconds(input: {
  count: number;
  limit: number;
  windowStart: number;
  windowMs: number;
  now: number;
}) {
  if (input.count < input.limit) return null;
  return Math.max(1, Math.ceil((input.windowStart + input.windowMs - input.now) / 1000));
}
