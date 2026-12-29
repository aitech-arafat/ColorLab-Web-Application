export const DEFAULT_ADMIN_BASE_PATH = '/clp-admin';
export const CUSTOMER_PORTAL_BASE_PATH = '/my-account';
export const LEGACY_CUSTOMER_PORTAL_PATH = '/customer';

function normalizePath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_ADMIN_BASE_PATH;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return DEFAULT_ADMIN_BASE_PATH;
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const collapsed = withSlash.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed;
}

/**
 * Resolves the active administration base path.
 * In production, the Express server injects `<meta name="clp-admin-base">` ONLY when
 * serving a request that already matches ADMIN_BASE_PATH, preventing custom paths
 * from ever leaking to public storefront visitors.
 */
export function getAdminBasePath(): string {
  if (typeof document !== 'undefined') {
    const meta = document.head.querySelector('meta[name="clp-admin-base"]');
    const content = meta?.getAttribute('content');
    if (content && content.startsWith('/')) {
      return normalizePath(content);
    }
  }
  return DEFAULT_ADMIN_BASE_PATH;
}

export function resolveAdminUrl(relativePath = ''): string {
  const base = getAdminBasePath();
  const trimmed = (relativePath || '').trim();
  if (!trimmed || trimmed === '/') return base;
  const suffix = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${suffix}`.replace(/\/{2,}/g, '/');
}

export function isAdminPath(pathname: string): boolean {
  const base = getAdminBasePath();
  const clean = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  return clean === base || clean.startsWith(`${base}/`);
}

export function isCustomerPortalPath(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  return (
    clean === CUSTOMER_PORTAL_BASE_PATH ||
    clean.startsWith(`${CUSTOMER_PORTAL_BASE_PATH}/`) ||
    clean === LEGACY_CUSTOMER_PORTAL_PATH ||
    clean.startsWith(`${LEGACY_CUSTOMER_PORTAL_PATH}/`)
  );
}

/**
 * Validates post-login redirects to strictly block open redirects,
 * protocol-relative URLs, and cross-surface escapes.
 */
export function resolveSafeRedirect(
  candidate: string | null | undefined,
  fallbackPath: string,
  options: { requiredPrefix?: string } = {},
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
  if (options.requiredPrefix) {
    const cleanPrefix = normalizePath(options.requiredPrefix);
    if (pathOnly !== cleanPrefix && !pathOnly.startsWith(`${cleanPrefix}/`)) {
      return fallbackPath;
    }
  }
  return trimmed;
}
