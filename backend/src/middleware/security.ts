import crypto from 'node:crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

interface RateBucket {
  count: number;
  resetAt: number;
}

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export function getSigningSecret(): string {
  return env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 16
    ? env.SESSION_SECRET
    : RUNTIME_FALLBACK_SECRET;
}

export function isRequestSecure(req: Request): boolean {
  if (env.COOKIE_SECURE === 'true') {
    return true;
  }
  if (env.COOKIE_SECURE === 'false') {
    return false;
  }
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

export function getSessionCookieOptions(req: Request, maxAgeMs?: number): CookieOptions {
  const secure = isRequestSecure(req);
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    ...(typeof maxAgeMs === 'number' ? { maxAge: maxAgeMs } : {}),
  };
}

/**
 * Lightweight bounded in-memory rate limiter suitable for single-process cPanel Node.js hosting
 * (no Redis dependency required).
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
  keyGenerator?: (req: Request) => string;
}) {
  const buckets = new Map<string, RateBucket>();
  const MAX_TRACKED_KEYS = 5000;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const rawKey = options.keyGenerator ? options.keyGenerator(req) : req.ip || 'unknown';
    const key = `${options.keyPrefix ?? 'global'}:${rawKey}`;

    if (buckets.size > MAX_TRACKED_KEYS) {
      for (const [entryKey, bucket] of buckets.entries()) {
        if (bucket.resetAt <= now) {
          buckets.delete(entryKey);
        }
      }
    }

    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again shortly.',
        },
      });
      return;
    }

    current.count += 1;
    next();
  };
}

export function getRequestMeta(req: Request): { ipAddress: string; userAgent: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : undefined;
  return {
    ipAddress: firstForwarded || req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}
