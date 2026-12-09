/**
 * Single-instance / development sliding-window rate limiter with bounded bucket pruning.
 *
 * Deployment Note:
 * This repository does not include a configured distributed store (such as Redis).
 * In multi-instance or serverless production deployments, pair or replace this
 * single-instance limiter with a shared/edge rate limiter at the ingress layer.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  strategy: "in-memory-single-instance";
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxTrackedKeys: number;

  constructor(maxTrackedKeys = 2000) {
    this.maxTrackedKeys = maxTrackedKeys;
  }

  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs: number = Date.now()
  ): RateLimitResult {
    const windowStart = nowMs - windowMs;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    } else if (bucket.length > 0 && bucket[0] <= windowStart) {
      // Timestamps are appended chronologically; drop expired prefix in-place
      let firstActive = 0;
      while (firstActive < bucket.length && bucket[firstActive] <= windowStart) {
        firstActive += 1;
      }
      if (firstActive > 0) {
        bucket.splice(0, firstActive);
      }
    }

    if (bucket.length >= limit) {
      const oldest = bucket[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        strategy: "in-memory-single-instance",
      };
    }

    bucket.push(nowMs);

    if (this.buckets.size > this.maxTrackedKeys) {
      for (const [bucketKey, timestamps] of this.buckets.entries()) {
        const latest = timestamps[timestamps.length - 1];
        if (latest === undefined || latest <= windowStart) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - bucket.length),
      retryAfterSeconds: 0,
      strategy: "in-memory-single-instance",
    };
  }

  clear(): void {
    this.buckets.clear();
  }
}

export const planRateLimiter = new SlidingWindowRateLimiter();

export const GEMINI_RATE_LIMIT = { limit: 10, windowMs: 60_000 };
export const DETERMINISTIC_RATE_LIMIT = { limit: 30, windowMs: 60_000 };

const IPV4_OR_IPV6_LIKE = /^[0-9a-fA-F:.]{3,45}$/;

function extractValidIp(candidate: string | undefined): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!IPV4_OR_IPV6_LIKE.test(trimmed)) return null;
  return trimmed;
}

/**
 * Resolves a rate-limit client identifier without blindly trusting spoofable proxy headers.
 *
 * - `x-forwarded-for` / `x-real-ip` are ONLY honored when `TRUST_PROXY_HEADERS=true`
 *   (or `options.trustProxyHeaders === true`) behind a trusted reverse proxy.
 *   When trusting `x-forwarded-for`, uses the rightmost proxy-appended IP when multiple
 *   entries exist so client-injected left-hand entries cannot spoof identity.
 * - Platform-verified edge headers (`cf-connecting-ip`, `x-vercel-forwarded-for`) are
 *   accepted only when `TRUST_PROXY_HEADERS=true`.
 * - When proxy headers are untrusted, returns `"direct-client"` so attackers cannot
 *   bypass limits by rotating forged `X-Forwarded-For` headers.
 */
export function getClientIdentifier(
  headers: Headers,
  options: { trustProxyHeaders?: boolean } = {}
): string {
  const trustProxy =
    options.trustProxyHeaders ?? process.env.TRUST_PROXY_HEADERS === "true";

  if (!trustProxy) {
    return "direct-client";
  }

  const cfIp = extractValidIp(headers.get("cf-connecting-ip") ?? undefined);
  if (cfIp) return cfIp;

  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const parts = vercelForwarded.split(",");
    const rightMost = extractValidIp(parts[parts.length - 1]);
    if (rightMost) return rightMost;
  }

  const realIp = extractValidIp(headers.get("x-real-ip") ?? undefined);
  if (realIp) return realIp;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",");
    const rightMost = extractValidIp(parts[parts.length - 1]);
    if (rightMost) return rightMost;
  }

  return "direct-client";
}
