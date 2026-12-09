import type { Language } from '../types/system';

export function formatBdt(amount: string | number, language: Language = 'en'): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) {
    return '৳0.00';
  }

  const locale = language === 'bn' ? 'bn-BD' : 'en-BD';
  return `৳${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric)}`;
}

export function formatDisplayDate(isoDate: string | Date, language: Language = 'en'): string {
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const locale = language === 'bn' ? 'bn-BD' : 'en-BD';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
