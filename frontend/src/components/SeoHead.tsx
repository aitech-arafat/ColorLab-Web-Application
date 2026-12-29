import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../app/LanguageContext';
import { isAdminPath, isCustomerPortalPath } from '../applications/shared/adminPath';
import { VERIFIED_BUSINESS_PROFILE } from '../config/business';

interface SeoHeadProps {
  title: string;
  description: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noIndex?: boolean;
  imageUrl?: string | null;
  imageAlt?: string | null;
  ogType?: 'website' | 'product';
  canonicalPath?: string;
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attribute, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string) {
  if (typeof document === 'undefined') return;
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function stripLocalePrefix(pathname: string): string {
  if (pathname === '/en' || pathname === '/bn') return '/';
  if (pathname.startsWith('/en/')) return pathname.slice(3) || '/';
  if (pathname.startsWith('/bn/')) return pathname.slice(3) || '/';
  return pathname || '/';
}

function serializeJsonLdSafe(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

const SERVER_ENFORCED_NOINDEX = (() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const p = stripLocalePrefix(window.location.pathname);
  const isPrivateClient =
    p === '/login' ||
    p === '/register' ||
    p === '/verify-email' ||
    p === '/forgot-password' ||
    p === '/reset-password' ||
    p === '/cart' ||
    p === '/checkout' ||
    p === '/install' ||
    p.startsWith('/admin') ||
    isAdminPath(p) ||
    isCustomerPortalPath(p);
  if (isPrivateClient) return true;
  const robots = document.head.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
  return robots.toLowerCase().includes('noindex');
})();

export function SeoHead({
  title,
  description,
  jsonLd,
  noIndex = false,
  imageUrl,
  imageAlt,
  ogType = 'website',
  canonicalPath,
}: SeoHeadProps) {
  const location = useLocation();
  const { language } = useLanguage();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const isBn = language === 'bn';
    document.documentElement.lang = isBn ? 'bn' : 'en';

    const brand = isBn ? 'কালারল্যাব প্রিন্টার্স' : 'ColorLab Printers';
    const fullTitle =
      title.includes('ColorLab Printers') || title.includes('কালারল্যাব প্রিন্টার্স')
        ? title
        : `${title} | ${brand}`;
    document.title = fullTitle;

    const origin = VERIFIED_BUSINESS_PROFILE.website.replace(/\/+$/, '');
    const rawPath = canonicalPath || location.pathname;
    const basePath = stripLocalePrefix(rawPath);
    const isBnRoute = rawPath === '/bn' || rawPath.startsWith('/bn/');
    const canonicalPathNormalized = isBnRoute
      ? basePath === '/'
        ? '/bn'
        : `/bn${basePath}`
      : basePath;
    const canonicalUrl = `${origin}${canonicalPathNormalized}`;
    const effectiveNoIndex = noIndex || SERVER_ENFORCED_NOINDEX;

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', effectiveNoIndex ? 'noindex,nofollow' : 'index,follow');
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:site_name', brand);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:locale', isBn ? 'bn_BD' : 'en_US');
    upsertMeta('property', 'og:locale:alternate', isBn ? 'en_US' : 'bn_BD');
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);

    if (imageUrl) {
      const resolvedImg = imageUrl.startsWith('/') ? `${origin}${imageUrl}` : imageUrl;
      upsertMeta('property', 'og:image', resolvedImg);
      upsertMeta('name', 'twitter:image', resolvedImg);
      if (imageAlt) upsertMeta('property', 'og:image:alt', imageAlt);
    }

    upsertLink('canonical', canonicalUrl);

    if (!effectiveNoIndex) {
      const enHref = `${origin}${basePath}`;
      const bnHref = `${origin}${basePath === '/' ? '/bn' : `/bn${basePath}`}`;
      upsertLink('alternate', enHref, 'en');
      upsertLink('alternate', bnHref, 'bn');
      upsertLink('alternate', enHref, 'x-default');
    }

    const existingScript = document.head.querySelector('script[data-colorlab-seo="true"]');
    if (jsonLd) {
      const script = existingScript ?? document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-colorlab-seo', 'true');
      script.textContent = serializeJsonLdSafe(jsonLd);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [title, description, jsonLd, noIndex, imageUrl, imageAlt, ogType, canonicalPath, location.pathname, language]);

  return null;
}
