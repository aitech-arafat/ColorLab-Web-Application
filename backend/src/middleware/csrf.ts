import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import { getSessionCookieOptions, getSigningSecret } from './security.js';
import { timingSafeEqualString } from '../utils/password.js';

export const CSRF_COOKIE_NAME = 'cl_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function signCsrfToken(token: string): string {
  return crypto.createHmac('sha256', getSigningSecret()).update(token, 'utf8').digest('hex');
}

function parseSignedCookie(cookieValue: unknown): { token: string; signature: string } | null {
  if (typeof cookieValue !== 'string') {
    return null;
  }
  const parts = cookieValue.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [token, signature] = parts;
  if (!token || !signature || token.length < 32) {
    return null;
  }
  return { token, signature };
}

export function issueCsrfToken(req: Request, res: Response): string {
  const existing = parseSignedCookie(req.cookies?.[CSRF_COOKIE_NAME]);
  if (existing && timingSafeEqualString(signCsrfToken(existing.token), existing.signature)) {
    return existing.token;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const signature = signCsrfToken(token);
  res.cookie(CSRF_COOKIE_NAME, `${token}.${signature}`, {
    ...getSessionCookieOptions(req),
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
}

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const parsedCookie = parseSignedCookie(req.cookies?.[CSRF_COOKIE_NAME]);
  const headerToken = req.get(CSRF_HEADER_NAME);

  if (!parsedCookie || !headerToken) {
    next(
      new AppError(
        'Missing or invalid CSRF security token. Refresh the page and retry.',
        403,
        'CSRF_TOKEN_INVALID',
      ),
    );
    return;
  }

  const expectedSignature = signCsrfToken(parsedCookie.token);
  const signatureMatches = timingSafeEqualString(expectedSignature, parsedCookie.signature);
  const headerMatches = timingSafeEqualString(parsedCookie.token, headerToken.trim());

  if (!signatureMatches || !headerMatches) {
    next(
      new AppError(
        'CSRF security validation failed. Refresh the page and retry.',
        403,
        'CSRF_TOKEN_INVALID',
      ),
    );
    return;
  }

  next();
}
