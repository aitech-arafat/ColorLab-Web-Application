import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { useLanguage } from './LanguageContext';

export interface ActiveThemePayload {
  themeId: string;
  name: string;
  displayName: { en: string; bn: string };
  version: string;
  classification: string;
  isFallback: boolean;
  isPreview: boolean;
  previewExpiresAt?: string;
  parentThemeId: string | null;
  cssVariables: Record<string, string>;
  styleBlockCss: string;
  customCss: string;
  componentVariants: Record<string, string>;
  layoutSlots: string[];
  templates: string[];
  settings: Record<string, unknown>;
  settingsVersion: number;
  previewImageUrl: string | null;
}

interface ThemeContextValue {
  theme: ActiveThemePayload | null;
  isPreview: boolean;
  loading: boolean;
  previewError: string | null;
  exitPreview: () => void;
  getVariant: (componentKey: string, fallback: string) => string;
  getSetting: <T = unknown>(key: string, fallback: T) => T;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: null,
  isPreview: false,
  loading: false,
  previewError: null,
  exitPreview: () => undefined,
  getVariant: (_k, fb) => fb,
  getSetting: (_k, fb) => fb,
});

function readPreviewTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const tok = params.get('clp_preview');
  return tok && tok.trim().length > 0 ? tok.trim() : null;
}

function applyThemeStyleToDocument(payload: ActiveThemePayload): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-clp-theme', payload.themeId);
  for (const [varName, value] of Object.entries(payload.cssVariables || {})) {
    root.style.setProperty(varName, value);
  }
  const safeCss = String(payload.styleBlockCss || '').replace(/<\/\s*style/gi, '');
  let styleEl = document.getElementById('clp-theme-tokens') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'clp-theme-tokens';
    document.head.appendChild(styleEl);
  }
  styleEl.setAttribute('data-clp-theme', payload.themeId);
  styleEl.textContent = safeCss;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [theme, setTheme] = useState<ActiveThemePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewToken, setPreviewToken] = useState<string | null>(() =>
    readPreviewTokenFromLocation(),
  );

  useEffect(() => {
    let active = true;
    const endpoint = previewToken
      ? `/api/v1/public/theme/preview/${encodeURIComponent(previewToken)}`
      : '/api/v1/public/theme/active';

    setLoading(true);
    setPreviewError(null);

    fetch(endpoint, {
      method: 'GET',
      credentials: 'omit', // Preview & public storefront never need or leak admin cookies
      cache: previewToken ? 'no-store' : 'default',
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          success?: boolean;
          data?: ActiveThemePayload;
          error?: { message?: string };
        };
        if (!active) return;
        if (res.ok && json.success && json.data) {
          setTheme(json.data);
          applyThemeStyleToDocument(json.data);
          return;
        }
        if (previewToken) {
          setPreviewError(
            json.error?.message ||
              (isBn ? 'প্রিভিউ সেশন মেয়াদোত্তীর্ণ বা অবৈধ।' : 'Preview session is invalid or expired.'),
          );
          // Fall back gracefully to active storefront theme
          const fallbackRes = await fetch('/api/v1/public/theme/active', { credentials: 'omit' });
          const fallbackJson = (await fallbackRes.json()) as { success?: boolean; data?: ActiveThemePayload };
          if (active && fallbackRes.ok && fallbackJson.success && fallbackJson.data) {
            setTheme(fallbackJson.data);
            applyThemeStyleToDocument(fallbackJson.data);
          }
        }
      })
      .catch(() => {
        // Keep SSR/index.css defaults safely on network errors
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [previewToken, isBn]);

  const exitPreview = () => {
    setPreviewToken(null);
    setPreviewError(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('clp_preview');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isPreview: Boolean(theme?.isPreview),
      loading,
      previewError,
      exitPreview,
      getVariant: (key, fallback) => theme?.componentVariants?.[key] || fallback,
      getSetting: <T,>(key: string, fallback: T): T =>
        theme && key in theme.settings ? (theme.settings[key] as T) : fallback,
    }),
    [theme, loading, previewError],
  );

  return (
    <ThemeContext.Provider value={value}>
      <div
        data-clp-surface="storefront"
        data-clp-theme={theme?.themeId || 'colorlab-classic'}
        data-clp-preview={theme?.isPreview ? 'true' : 'false'}
        className="min-h-screen"
      >
        {theme?.isPreview ? (
          <div
            role="status"
            aria-live="polite"
            className="sticky top-0 z-50 bg-[#142B4A] text-white border-b-2 border-[#F28C28] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span className="font-semibold">
                {isBn ? 'থিম প্রিভিউ মোড:' : 'Theme Preview Mode:'}
              </span>
              <span className="truncate">
                {isBn ? theme.displayName.bn : theme.displayName.en} (v{theme.version})
              </span>
              <span className="hidden md:inline text-slate-300">
                •{' '}
                {isBn
                  ? 'এটি কেবল ভিজ্যুয়াল প্রিভিউ; চেকআউট ও অর্ডার পরিবর্তন নিষ্ক্রিয়।'
                  : 'Visual preview only — live checkout & orders are unaffected.'}
              </span>
            </div>
            <button
              type="button"
              onClick={exitPreview}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F28C28] text-white font-semibold hover:opacity-90 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isBn ? 'প্রিভিউ বন্ধ করুন' : 'Exit Preview'}</span>
            </button>
          </div>
        ) : null}

        {previewError ? (
          <div
            role="alert"
            className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs flex items-center justify-between gap-2"
          >
            <span>{previewError}</span>
            <button
              type="button"
              onClick={exitPreview}
              className="underline font-semibold cursor-pointer"
            >
              {isBn ? 'সক্রিয় থিমে ফিরুন' : 'Dismiss'}
            </button>
          </div>
        ) : null}

        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
