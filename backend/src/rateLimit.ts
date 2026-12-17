type Bucket = { startedAt: number; count: number };

const buckets = new Map<string, Bucket>();
let lastCleanup = Date.now();

/** A small per-process fixed-window limiter for sensitive API actions. */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  let bucket = buckets.get(key);

  if (!bucket || now - bucket.startedAt >= windowMs) {
    bucket = { startedAt: now, count: 0 };
    buckets.set(key, bucket);
  }

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowMs - (now - bucket.startedAt)) / 1000),
  );
  if (bucket.count >= limit) return { allowed: false, retryAfterSeconds };

  bucket.count += 1;
  if (now - lastCleanup >= windowMs) {
    for (const [bucketKey, value] of buckets) {
      if (now - value.startedAt >= windowMs) buckets.delete(bucketKey);
    }
    lastCleanup = now;
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
