export const DEFAULT_ADMIN_BASE_PATH = '/clp-admin';
export const CUSTOMER_PORTAL_BASE_PATH = '/my-account';
export const LEGACY_CUSTOMER_PORTAL_PATH = '/customer';
export const LEGACY_ADMIN_PATH = '/admin';
export const INSTALLER_BASE_PATH = '/install';
export const API_BASE_PATH = '/api/v1';

/**
 * Reserved top-level route prefixes that cannot be used as ADMIN_BASE_PATH
 * to prevent collisions with public storefront pages, customer portal, APIs,
 * SEO endpoints, or installer routes.
 */
export const RESERVED_ADMIN_PATH_PREFIXES = [
  '/',
  '/api',
  '/assets',
  '/install',
  '/my-account',
  '/customer',
  '/admin',
  '/login',
  '/register',
  '/verify-email',
  '/resend-verification',
  '/forgot-password',
  '/reset-password',
  '/account-suspended',
  '/access-denied',
  '/session-expired',
  '/products',
  '/categories',
  '/services',
  '/custom-printing',
  '/how-it-works',
  '/request-quote',
  '/cart',
  '/checkout',
  '/about',
  '/contact',
  '/faq',
  '/help',
  '/track-order',
  '/delivery-information',
  '/cancellation-refund-policy',
  '/artwork-guidelines',
  '/privacy',
  '/terms',
  '/en',
  '/bn',
  '/robots.txt',
  '/sitemap.xml',
  '/sitemap',
  '/health',
  '/ready',
  '/static',
  '/media',
  '/uploads',
  '/storage',
] as const;

export interface AdminPathValidationResult {
  valid: boolean;
  normalized: string;
  usedFallback: boolean;
  warnings: string[];
  error?: string;
}

const ADMIN_PATH_SEGMENT_RE = /^[a-z0-9][a-z0-9-_]{2,47}$/;

/**
 * Normalizes a raw admin base path into a leading-slash, lowercase,
 * single-segment or multi-segment path without trailing slashes.
 */
export function normalizeAdminBasePath(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_ADMIN_BASE_PATH;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return DEFAULT_ADMIN_BASE_PATH;
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const collapsed = withLeading.replace(/\/{2,}/g, '/');
  const withoutTrailing = collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed;
  return withoutTrailing;
}

/**
 * Validates ADMIN_BASE_PATH against formatting rules and reserved storefront/API prefixes.
 * Falls back safely to DEFAULT_ADMIN_BASE_PATH when invalid so startup remains recoverable.
 *
 * Recovery note: If an administrator forgets a custom ADMIN_BASE_PATH, inspect or unset
 * the `ADMIN_BASE_PATH` environment variable in cPanel Node.js App Manager and restart
 * the process; it will revert to `/clp-admin`.
 */
export function validateAdminBasePath(raw: string | undefined | null): AdminPathValidationResult {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return {
      valid: true,
      normalized: DEFAULT_ADMIN_BASE_PATH,
      usedFallback: false,
      warnings: [],
    };
  }

  const normalized = normalizeAdminBasePath(raw);
  const warnings: string[] = [];

  if (
    normalized.includes('..') ||
    normalized.includes('\\') ||
    normalized.includes('?') ||
    normalized.includes('#') ||
    normalized.includes('%') ||
    normalized.includes(':')
  ) {
    return {
      valid: false,
      normalized: DEFAULT_ADMIN_BASE_PATH,
      usedFallback: true,
      warnings: ['Invalid characters detected in ADMIN_BASE_PATH; reverted to default /clp-admin.'],
      error: 'ADMIN_BASE_PATH must not contain traversal, encoding, query, or scheme characters.',
    };
  }

  if (normalized === '/' || !normalized.startsWith('/')) {
    return {
      valid: false,
      normalized: DEFAULT_ADMIN_BASE_PATH,
      usedFallback: true,
      warnings: ['ADMIN_BASE_PATH cannot be root "/"; reverted to default /clp-admin.'],
      error: 'ADMIN_BASE_PATH cannot be root "/".',
    };
  }

  const segments = normalized.slice(1).split('/');
  if (segments.length > 2) {
    return {
      valid: false,
      normalized: DEFAULT_ADMIN_BASE_PATH,
      usedFallback: true,
      warnings: ['ADMIN_BASE_PATH supports at most 2 path segments; reverted to default /clp-admin.'],
      error: 'ADMIN_BASE_PATH supports at most 2 path segments.',
    };
  }

  for (const seg of segments) {
    if (!ADMIN_PATH_SEGMENT_RE.test(seg)) {
      return {
        valid: false,
        normalized: DEFAULT_ADMIN_BASE_PATH,
        usedFallback: true,
        warnings: [
          `Invalid ADMIN_BASE_PATH segment "${seg}"; reverted to default /clp-admin.`,
        ],
        error:
          'Each ADMIN_BASE_PATH segment must be 3-48 characters using lowercase letters, numbers, hyphens, or underscores.',
      };
    }
  }

  const firstSegmentPath = `/${segments[0]}`;
  if (
    RESERVED_ADMIN_PATH_PREFIXES.some(
      (reserved) =>
        reserved !== '/' &&
        (normalized === reserved ||
          firstSegmentPath === reserved ||
          normalized.startsWith(`${reserved}/`)),
    )
  ) {
    return {
      valid: false,
      normalized: DEFAULT_ADMIN_BASE_PATH,
      usedFallback: true,
      warnings: [
        `ADMIN_BASE_PATH "${normalized}" collides with a reserved route; reverted to default /clp-admin.`,
      ],
      error: `ADMIN_BASE_PATH "${normalized}" conflicts with a reserved storefront, portal, or API route.`,
    };
  }

  return {
    valid: true,
    normalized,
    usedFallback: false,
    warnings,
  };
}

/**
 * Checks whether a given HTTP/SPA pathname belongs to the configured admin surface.
 */
export function isAdminRoutePath(pathname: string, adminBasePath: string): boolean {
  const cleanBase = normalizeAdminBasePath(adminBasePath);
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath === cleanBase) return true;
  return cleanPath.startsWith(`${cleanBase}/`);
}

/**
 * Checks whether a pathname belongs to the customer portal surface (`/my-account` or legacy `/customer`).
 */
export function isCustomerPortalRoutePath(pathname: string): boolean {
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  return (
    cleanPath === CUSTOMER_PORTAL_BASE_PATH ||
    cleanPath.startsWith(`${CUSTOMER_PORTAL_BASE_PATH}/`) ||
    cleanPath === LEGACY_CUSTOMER_PORTAL_PATH ||
    cleanPath.startsWith(`${LEGACY_CUSTOMER_PORTAL_PATH}/`)
  );
}

/**
 * Resolves a relative admin route (e.g. "/orders" or "orders") against the configured admin base path.
 */
export function resolveAdminRouteUrl(adminBasePath: string, relativePath = ''): string {
  const cleanBase = normalizeAdminBasePath(adminBasePath);
  const trimmed = (relativePath || '').trim();
  if (!trimmed || trimmed === '/') return cleanBase;
  const suffix = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${cleanBase}${suffix}`.replace(/\/{2,}/g, '/');
}

/**
 * Validates post-login redirect targets to strictly block open redirects,
 * protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`),
 * and mismatched surface escapes.
 */
export function resolveSafeInternalRedirect(
  candidate: string | null | undefined,
  fallbackPath: string,
  options: { requiredPrefix?: string; disallowedPaths?: readonly string[] } = {},
): string {
  if (!candidate || typeof candidate !== 'string') return fallbackPath;
  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('\r') ||
    trimmed.includes('\n') ||
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
  ) {
    return fallbackPath;
  }

  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (options.disallowedPaths?.some((p) => pathOnly === p || pathOnly.startsWith(`${p}/`))) {
    return fallbackPath;
  }

  if (options.requiredPrefix) {
    const cleanPrefix = normalizeAdminBasePath(options.requiredPrefix);
    if (pathOnly !== cleanPrefix && !pathOnly.startsWith(`${cleanPrefix}/`)) {
      return fallbackPath;
    }
  }

  return trimmed;
}
