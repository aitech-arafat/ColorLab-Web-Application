import type { ThemeManifest } from '../contracts/index.js';
import { CORE_VERSION_INFO } from '../versioning/version.js';

/**
 * Metadata contract describing the existing ColorLab Printers public storefront
 * design as the initial bundled presentation theme.
 * No storefront redesign or dynamic theme switching is introduced in Phase 17.
 */
export const BUNDLED_STOREFRONT_THEME: ThemeManifest = Object.freeze({
  id: 'colorlab-classic',
  name: 'ColorLab Classic',
  displayName: {
    en: 'ColorLab Classic Storefront',
    bn: 'কালারল্যাব ক্লাসিক স্টোরফ্রন্ট',
  },
  version: CORE_VERSION_INFO.coreVersion,
  type: 'theme',
  description:
    'Default bilingual (EN/BN) commercial printing storefront theme featuring Navy (#142B4A) and Amber (#F28C28) design tokens.',
  author: 'ColorLab Printers',
  surface: 'storefront',
  bundled: true,
  supportsLanguages: ['en', 'bn'] as const,
  supportsRtl: false,
  assetsNamespace: 'colorlab-classic',
  settingsNamespace: 'theme_colorlab_classic',
  layoutSlots: [
    'top_info_bar',
    'header_brand',
    'header_search',
    'primary_nav',
    'hero_banner',
    'featured_categories',
    'featured_products',
    'footer_columns',
  ],
  compatibility: {
    minCoreVersion: CORE_VERSION_INFO.coreVersion,
    extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
    minNodeVersion: CORE_VERSION_INFO.minNodeVersion,
    schemaVersion: CORE_VERSION_INFO.schemaVersion,
  },
});
