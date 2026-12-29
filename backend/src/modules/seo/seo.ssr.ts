import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import {
  isAdminRoutePath,
  isCustomerPortalRoutePath,
} from '../../core/configuration/adminPath.js';
import { escapeHtml, isPrivatePath, serializeJsonLdSafe } from './seo.pure.js';
import { seoService, type ResolvedSeoPayload } from './seo.service.js';

/**
 * Generates server-rendered <head> SEO tags with safe HTML/JSON-LD escaping.
 */
export function buildServerSeoHeadMarkup(seo: ResolvedSeoPayload): string {
  const tags: string[] = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`,
  ];

  if (seo.keywords) {
    tags.push(`<meta name="keywords" content="${escapeHtml(seo.keywords)}" />`);
  }

  for (const h of seo.hreflang) {
    tags.push(`<link rel="alternate" hreflang="${escapeHtml(h.hreflang)}" href="${escapeHtml(h.href)}" />`);
  }

  if (seo.verification.google) {
    tags.push(`<meta name="google-site-verification" content="${escapeHtml(seo.verification.google)}" />`);
  }
  if (seo.verification.bing) {
    tags.push(`<meta name="msvalidate.01" content="${escapeHtml(seo.verification.bing)}" />`);
  }

  tags.push(
    `<meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(seo.ogSiteName)}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.ogDescription)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}" />`,
    `<meta property="og:locale" content="${escapeHtml(seo.ogLocale)}" />`,
    `<meta property="og:locale:alternate" content="${escapeHtml(seo.ogLocaleAlternate)}" />`,
  );

  if (seo.ogImage) {
    tags.push(`<meta property="og:image" content="${escapeHtml(seo.ogImage)}" />`);
    if (seo.ogImageAlt) {
      tags.push(`<meta property="og:image:alt" content="${escapeHtml(seo.ogImageAlt)}" />`);
    }
  }

  tags.push(
    `<meta name="twitter:card" content="${escapeHtml(seo.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.twitterTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.twitterDescription)}" />`,
  );

  if (seo.twitterImage) {
    tags.push(`<meta name="twitter:image" content="${escapeHtml(seo.twitterImage)}" />`);
  }

  for (const block of seo.jsonLd) {
    tags.push(`<script type="application/ld+json">${serializeJsonLdSafe(block)}</script>`);
  }

  return tags.join('\n    ');
}

/**
 * Generates meaningful crawlable HTML inside <div id="root"> so crawlers and
 * non-JS clients receive real headings, descriptions, and internal links.
 * React hydrates/replaces #root immediately on boot.
 */
export function buildServerCrawlableBody(seo: ResolvedSeoPayload): string {
  if (seo.isPrivate) return '';
  const breadcrumbHtml =
    seo.crawlable.breadcrumbs && seo.crawlable.breadcrumbs.length > 0
      ? `<nav aria-label="Breadcrumb">${seo.crawlable.breadcrumbs
          .map((b) => `<a href="${escapeHtml(b.href)}">${escapeHtml(b.label)}</a>`)
          .join(' / ')}</nav>`
      : '';
  const imageHtml = seo.crawlable.image?.url
    ? `<figure><img src="${escapeHtml(seo.crawlable.image.url)}" alt="${escapeHtml(seo.crawlable.image.alt)}" style="max-width:100%;height:auto" /></figure>`
    : '';
  const navLinks = seo.crawlable.links
    .map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`)
    .join(' · ');
  return `<div data-seo-ssr="true" style="max-width:960px;margin:0 auto;padding:24px;font-family:sans-serif;color:#142B4A">
      ${breadcrumbHtml}
      <h1>${escapeHtml(seo.crawlable.heading)}</h1>
      <p>${escapeHtml(seo.crawlable.summary)}</p>
      ${imageHtml}
      <nav aria-label="Primary links">${navLinks}</nav>
    </div>`;
}

/**
 * Injects dynamic SEO metadata, <html lang>, and crawlable content into the compiled SPA index.html.
 */
export function injectSeoIntoHtmlTemplate(templateHtml: string, seo: ResolvedSeoPayload): string {
  let html = templateHtml;

  // Update <html lang="...">
  html = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${seo.locale}"`);

  // Strip static default SEO tags so there are zero duplicates
  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="(?:description|robots|keywords|google-site-verification|msvalidate\.01|twitter:[^"]*)"[^>]*\/?>/gi, '')
    .replace(/<meta\s+property="og:[^"]*"[^>]*\/?>/gi, '')
    .replace(/<link\s+rel="(?:canonical|alternate)"[^>]*\/?>/gi, '')
    .replace(/<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');

  const headMarkup = buildServerSeoHeadMarkup(seo);
  html = html.replace(/<\/head>/i, `    ${headMarkup}\n  </head>`);

  const ssrBody = buildServerCrawlableBody(seo);
  if (ssrBody) {
    html = html.replace(/<div id="root"><\/div>/i, `<div id="root">${ssrBody}</div>`);
  }

  return html;
}

/**
 * Injects the server-configured admin base path into the HTML response.
 * SECURITY: Must ONLY be called when the request path already matches ADMIN_BASE_PATH
 * so hidden custom admin paths are never leaked to public storefront visitors.
 */
export function injectAdminBasePathMeta(templateHtml: string, adminBasePath: string): string {
  const safeValue = escapeHtml(adminBasePath);
  const tag = `<meta name="clp-admin-base" content="${safeValue}" />`;
  const cleaned = templateHtml.replace(/<meta\s+name="clp-admin-base"[^>]*\/?>/gi, '');
  return cleaned.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

/**
 * Injects validated theme CSS custom properties and scoped Custom CSS into the
 * initial storefront HTML so the first paint has zero theme flash.
 * Guards strictly against closing </style> tag breakouts.
 */
export function injectThemeStyleIntoHtml(
  templateHtml: string,
  styleBlockCss: string,
  themeId: string,
): string {
  const safeThemeId = escapeHtml(themeId);
  const safeCss = String(styleBlockCss || '').replace(/<\/\s*style/gi, '');
  const styleTag = `<style id="clp-theme-tokens" data-clp-theme="${safeThemeId}">\n${safeCss}\n</style>`;
  const cleaned = templateHtml.replace(/<style\s+id="clp-theme-tokens"[^>]*>[\s\S]*?<\/style>/gi, '');
  return cleaned.replace(/<\/head>/i, `    ${styleTag}\n  </head>`);
}

/**
 * Express middleware that applies persistent 301/302 internal redirects before SPA fallback.
 * Never intercepts /api/*, /install, /admin/*, /customer/*, /assets/*, /robots.txt, or /sitemap*.
 */
export async function seoRedirectMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }
  const reqPath = req.path || '/';
  if (
    reqPath.startsWith('/api/') ||
    reqPath.startsWith('/assets/') ||
    reqPath === '/robots.txt' ||
    reqPath.startsWith('/sitemap') ||
    isPrivatePath(reqPath) ||
    isAdminRoutePath(reqPath, env.ADMIN_BASE_PATH) ||
    isCustomerPortalRoutePath(reqPath)
  ) {
    next();
    return;
  }

  // Single canonical English URL strategy: permanently redirect /en and /en/* to unprefixed path
  if (reqPath === '/en' || reqPath.startsWith('/en/')) {
    const targetPath = reqPath === '/en' ? '/' : reqPath.slice(3) || '/';
    const qsIndex = req.originalUrl.indexOf('?');
    const qs = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : '';
    res.redirect(301, `${targetPath}${qs}`);
    return;
  }

  try {
    const match = await seoService.resolveActiveRedirect(reqPath);
    if (match) {
      res.redirect(match.statusCode, match.destinationPath);
      return;
    }
  } catch {
    // Non-blocking
  }
  next();
}
