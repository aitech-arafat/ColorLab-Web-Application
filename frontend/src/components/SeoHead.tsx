import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { VERIFIED_BUSINESS_PROFILE } from '../config/business';

interface SeoHeadProps {
  title: string;
  description: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noIndex?: boolean;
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

export function SeoHead({ title, description, jsonLd, noIndex = false }: SeoHeadProps) {
  const location = useLocation();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const fullTitle = title.includes('ColorLab Printers')
      ? title
      : `${title} | ColorLab Printers`;
    document.title = fullTitle;

    const canonicalUrl = `${VERIFIED_BUSINESS_PROFILE.website}${location.pathname}`;

    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'robots', noIndex ? 'noindex,nofollow' : 'index,follow');

    let canonicalEl = document.head.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const existingScript = document.head.querySelector('script[data-colorlab-seo="true"]');
    if (jsonLd) {
      const script = existingScript ?? document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-colorlab-seo', 'true');
      script.textContent = JSON.stringify(jsonLd);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [title, description, jsonLd, noIndex, location.pathname]);

  return null;
}
