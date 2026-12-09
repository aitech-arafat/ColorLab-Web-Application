import type { Language } from '../types/system';

export interface VerifiedBusinessProfile {
  nameEn: string;
  nameBn: string;
  addressEn: string;
  addressBn: string;
  phone: string;
  phoneHref: string;
  whatsappHref: string;
  website: string;
  currency: string;
  currencySymbol: string;
}

export const VERIFIED_BUSINESS_PROFILE: VerifiedBusinessProfile = {
  nameEn: 'ColorLab Printers',
  nameBn: 'কালারল্যাব প্রিন্টার্স',
  addressEn: 'Laksam Bypass, Cumilla, Bangladesh',
  addressBn: 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ',
  phone: '01575820538',
  phoneHref: 'tel:01575820538',
  whatsappHref: 'https://wa.me/8801575820538',
  website: 'https://colorlabprinters.com',
  currency: 'BDT',
  currencySymbol: '৳',
};

export function getBusinessLocation(language: Language, customAddress?: string): string {
  if (language === 'bn') {
    return VERIFIED_BUSINESS_PROFILE.addressBn;
  }
  return customAddress || VERIFIED_BUSINESS_PROFILE.addressEn;
}
