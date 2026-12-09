import { useState } from 'react';
import { useLanguage } from '../app/LanguageContext';

/**
 * TEMPORARY BRAND MARK NOTICE:
 * Official ColorLab Printers logo raster/vector file has not yet been uploaded to project assets.
 * Until configured by the store owner in Admin ERP System Settings (Phase 18),
 * this component renders a bespoke temporary geometric print emblem in Navy (#142B4A) and Orange (#F28C28).
 */
export const BRAND_LOGO_STATUS = {
  isTemporaryMark: true,
  configurableViaSettings: true,
} as const;

export interface BrandLogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
  hideSubtitleOnMobile?: boolean;
  logoUrl?: string | null;
  brandNameOverride?: string;
  taglineOverride?: string;
}

export function BrandLogo({
  variant = 'dark',
  compact = false,
  hideSubtitleOnMobile = false,
  logoUrl,
  brandNameOverride,
  taglineOverride,
}: BrandLogoProps) {
  const { language } = useLanguage();
  const [customLogoError, setCustomLogoError] = useState(false);

  const textColor = variant === 'light' ? 'text-white' : 'text-[#142B4A]';
  const subColor = variant === 'light' ? 'text-slate-300' : 'text-slate-500';
  const brandTitle =
    brandNameOverride || (language === 'bn' ? 'কালারল্যাব প্রিন্টার্স' : 'ColorLab Printers');
  const brandTagline =
    taglineOverride ||
    (language === 'bn'
      ? 'অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্ট'
      : 'Offset, Digital & Packaging');

  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0">
      {logoUrl && !customLogoError ? (
        <img
          src={logoUrl}
          alt={brandTitle}
          onError={() => setCustomLogoError(true)}
          className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-md object-contain"
        />
      ) : (
        <svg
          width="36"
          height="36"
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          data-brand-mark="temporary"
          className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-md"
        >
          <rect width="48" height="48" rx="8" fill={variant === 'light' ? '#1E3D66' : '#142B4A'} />
          <path d="M12 14h16v10H12z" fill="#F28C28" />
          <path d="M22 18h14v16H22z" fill="#FFFFFF" fillOpacity="0.95" />
          <path d="M12 24h10v10H12z" fill="#FFFFFF" fillOpacity="0.22" />
          <circle cx="29" cy="26" r="3" fill="#142B4A" />
        </svg>
      )}
      <span className="flex flex-col leading-tight min-w-0">
        <span
          className={`font-extrabold text-[15px] sm:text-[17px] tracking-tight truncate ${textColor}`}
        >
          {brandTitle}
        </span>
        {!compact && (
          <span
            className={`${hideSubtitleOnMobile ? 'hidden lg:block' : 'block'} text-[11px] font-medium truncate ${subColor}`}
          >
            {brandTagline}
          </span>
        )}
      </span>
    </span>
  );
}
