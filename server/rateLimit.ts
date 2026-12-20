import type { Request, Response, NextFunction } from 'express';
import { AppError } from './errors.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, Bucket>();

// Periodically prune expired buckets so memory stays bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of memoryBuckets.entries()) {
    if (bucket.resetAt <= now) {
      memoryBuckets.delete(key);
    }
  }
}, 60_000).unref?.();

async function incrementUpstash(key: string, windowSeconds: number): Promise<{ count: number; ttl: number } | null> {
  const url = process.env['UPSTASH_REDIS_REST_URL'];
  const token = process.env['UPSTASH_REDIS_REST_TOKEN'];
  if (!url || !token) return null;

  try {
    const response = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, windowSeconds, 'NX'],
        ['TTL', key],
      ]),
    });
    if (!response.ok) return null;
    const results = (await response.json()) as { result: number }[];
    return {
      count: Number(results[0]?.result ?? 1),
      ttl: Math.max(1, Number(results[2]?.result ?? windowSeconds)),
    };
  } catch {
    return null;
  }
}

export function createRateLimit(options: {
  name: string;
  max: number;
  windowSeconds: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const suffix = options.keyGenerator ? options.keyGenerator(req) : ip;
    const key = `rl:${options.name}:${suffix}`;

    let count = 0;
    let retryAfter = options.windowSeconds;

    const redisResult = await incrementUpstash(key, options.windowSeconds);
    if (redisResult) {
      count = redisResult.count;
      retryAfter = redisResult.ttl;
    } else {
      const now = Date.now();
      const existing = memoryBuckets.get(key);
      if (!existing || existing.resetAt <= now) {
        memoryBuckets.set(key, { count: 1, resetAt: now + options.windowSeconds * 1000 });
        count = 1;
        retryAfter = options.windowSeconds;
      } else {
        existing.count += 1;
        count = existing.count;
        retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      }
    }

    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.max - count)));

    if (count > options.max) {
      if (count > options.max + 3) {
        console.warn(`[RateLimit] Repeated limit breach for ${options.name} (${ip})`);
      }
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          options.message ?? `Too many attempts. Please try again in ${retryAfter} seconds.`,
          { retryAfter },
        ),
      );
      return;
    }

    next();
  };
}

export function getRateLimitConfig(envName: string, fallback: number): number {
  const raw = process.env[envName];
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
