import { CORE_VERSION_INFO } from '../versioning/version.js';
import { CORE_COMPONENT_VARIANTS, CORE_LAYOUT_SLOTS, CORE_STOREFRONT_TEMPLATES } from './templates.js';
import { COLORLAB_CLASSIC_DEFAULT_TOKENS } from './tokens.js';
import type { ThemeManifestV2, ThemeSettingFieldSchema } from './types.js';

export const COLORLAB_CLASSIC_THEME_ID = 'colorlab-classic';

export const CLASSIC_THEME_SETTINGS_SCHEMA: readonly ThemeSettingFieldSchema[] = Object.freeze([
  // Identity
  {
    key: 'announcement_enabled',
    section: 'identity',
    type: 'boolean',
    label: { en: 'Show Announcement Bar', bn: 'ঘোষণা বার দেখান' },
    description: {
      en: 'Displays the top announcement ribbon on the storefront.',
      bn: 'স্টোরফ্রন্টের উপরে ঘোষণা বার প্রদর্শন করে।',
    },
    defaultValue: true,
  },
  {
    key: 'announcement_text_en',
    section: 'identity',
    type: 'string',
    label: { en: 'Announcement Text (EN)', bn: 'ঘোষণা বার্তা (ইংরেজি)' },
    maxLength: 160,
    defaultValue: 'Laksam Bypass, Cumilla • Commercial Offset & Digital Printing',
  },
  {
    key: 'announcement_text_bn',
    section: 'identity',
    type: 'string',
    label: { en: 'Announcement Text (BN)', bn: 'ঘোষণা বার্তা (বাংলা)' },
    maxLength: 160,
    defaultValue: 'লাকসাম বাইপাস, কুমিল্লা • কমার্শিয়াল অফসেট ও ডিজিটাল প্রিন্টিং',
  },
  // Colors
  {
    key: 'color_primary',
    section: 'colors',
    type: 'color',
    label: { en: 'Primary Brand Color', bn: 'প্রধান ব্র্যান্ড রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.primary,
    tokenVar: 'colors.primary',
  },
  {
    key: 'color_secondary',
    section: 'colors',
    type: 'color',
    label: { en: 'Secondary Deep Color', bn: 'সেকেন্ডারি গাঢ় রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.secondary,
    tokenVar: 'colors.secondary',
  },
  {
    key: 'color_accent',
    section: 'colors',
    type: 'color',
    label: { en: 'Accent Highlight Color', bn: 'অ্যাকসেন্ট হাইলাইট রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.accent,
    tokenVar: 'colors.accent',
  },
  {
    key: 'color_background',
    section: 'colors',
    type: 'color',
    label: { en: 'Page Background Color', bn: 'পৃষ্ঠার ব্যাকগ্রাউন্ড রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.background,
    tokenVar: 'colors.background',
  },
  {
    key: 'color_surface',
    section: 'colors',
    type: 'color',
    label: { en: 'Card & Surface Color', bn: 'কার্ড ও সারফেস রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.surface,
    tokenVar: 'colors.surface',
  },
  {
    key: 'color_text',
    section: 'colors',
    type: 'color',
    label: { en: 'Primary Text Color', bn: 'প্রধান টেক্সট রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.text,
    tokenVar: 'colors.text',
  },
  {
    key: 'color_border',
    section: 'colors',
    type: 'color',
    label: { en: 'Border Color', bn: 'বর্ডার রঙ' },
    defaultValue: COLORLAB_CLASSIC_DEFAULT_TOKENS.colors.border,
    tokenVar: 'colors.border',
  },
  // Typography
  {
    key: 'typography_base_size',
    section: 'typography',
    type: 'select',
    label: { en: 'Base Font Size', bn: 'মূল ফন্ট সাইজ' },
    defaultValue: '16px',
    tokenVar: 'typography.baseFontSize',
    options: [
      { value: '15px', label: { en: 'Compact (15px)', bn: 'কম্প্যাক্ট (15px)' } },
      { value: '16px', label: { en: 'Standard (16px)', bn: 'স্ট্যান্ডার্ড (16px)' } },
      { value: '17px', label: { en: 'Comfortable (17px)', bn: 'আরামদায়ক (17px)' } },
    ],
  },
  {
    key: 'typography_line_height',
    section: 'typography',
    type: 'select',
    label: { en: 'Body Line Height', bn: 'বডি লাইন হাইট' },
    defaultValue: '1.5',
    tokenVar: 'typography.lineHeight',
    options: [
      { value: '1.4', label: { en: 'Tight (1.4)', bn: 'ঘন (1.4)' } },
      { value: '1.5', label: { en: 'Balanced (1.5)', bn: 'সুষম (1.5)' } },
      { value: '1.65', label: { en: 'Relaxed (1.65)', bn: 'প্রশস্ত (1.65)' } },
    ],
  },
  // Layout
  {
    key: 'layout_container_width',
    section: 'layout',
    type: 'select',
    label: { en: 'Container Max Width', bn: 'কন্টেইনারের সর্বোচ্চ প্রস্থ' },
    defaultValue: '1280px',
    tokenVar: 'layout.containerWidth',
    options: [
      { value: '1200px', label: { en: 'Standard (1200px)', bn: 'স্ট্যান্ডার্ড (1200px)' } },
      { value: '1280px', label: { en: 'Wide (1280px)', bn: 'প্রশস্ত (1280px)' } },
      { value: '1400px', label: { en: 'Full Wide (1400px)', bn: 'অতিরিক্ত প্রশস্ত (1400px)' } },
    ],
  },
  {
    key: 'layout_section_spacing',
    section: 'layout',
    type: 'select',
    label: { en: 'Section Vertical Spacing', bn: 'সেকশনের মধ্যবর্তী দূরত্ব' },
    defaultValue: '64px',
    tokenVar: 'layout.sectionSpacing',
    options: [
      { value: '48px', label: { en: 'Compact (48px)', bn: 'কম্প্যাক্ট (48px)' } },
      { value: '64px', label: { en: 'Standard (64px)', bn: 'স্ট্যান্ডার্ড (64px)' } },
      { value: '80px', label: { en: 'Spacious (80px)', bn: 'প্রশস্ত (80px)' } },
    ],
  },
  // Header
  {
    key: 'header_sticky',
    section: 'header',
    type: 'boolean',
    label: { en: 'Sticky Header Navigation', bn: 'স্টিকি হেডার নেভিগেশন' },
    defaultValue: true,
  },
  {
    key: 'header_show_phone',
    section: 'header',
    type: 'boolean',
    label: { en: 'Show Phone in Top Bar', bn: 'টপ বারে ফোন নম্বর দেখান' },
    defaultValue: true,
  },
  // Footer
  {
    key: 'footer_show_whatsapp',
    section: 'footer',
    type: 'boolean',
    label: { en: 'Show WhatsApp Quick Link', bn: 'হোয়াটসঅ্যাপ কুইক লিংক দেখান' },
    defaultValue: true,
  },
  // Cards
  {
    key: 'cards_style',
    section: 'cards',
    type: 'select',
    label: { en: 'Card Style', bn: 'কার্ডের ধরন' },
    defaultValue: 'bordered',
    tokenVar: 'components.cardStyle',
    options: [
      { value: 'bordered', label: { en: 'Bordered', bn: 'বর্ডারযুক্ত' } },
      { value: 'elevated', label: { en: 'Elevated Shadow', bn: 'শ্যাডোযুক্ত' } },
      { value: 'flat', label: { en: 'Flat Minimal', bn: 'ফ্ল্যাট মিনিমাল' } },
    ],
  },
  {
    key: 'cards_border_radius',
    section: 'cards',
    type: 'select',
    label: { en: 'Corner Radius', bn: 'কোনার গোলাকারত্ব' },
    defaultValue: '12px',
    tokenVar: 'components.borderRadius',
    options: [
      { value: '4px', label: { en: 'Sharp (4px)', bn: 'তীক্ষ্ণ (4px)' } },
      { value: '8px', label: { en: 'Soft (8px)', bn: 'নরম (8px)' } },
      { value: '12px', label: { en: 'Rounded (12px)', bn: 'গোলাকার (12px)' } },
      { value: '16px', label: { en: 'Extra Rounded (16px)', bn: 'বেশি গোলাকার (16px)' } },
    ],
  },
  // Buttons
  {
    key: 'buttons_style',
    section: 'buttons',
    type: 'select',
    label: { en: 'Button Style', bn: 'বাটনের ধরন' },
    defaultValue: 'solid',
    tokenVar: 'components.buttonStyle',
    options: [
      { value: 'solid', label: { en: 'Solid Fill', bn: 'সলিড ফিল' } },
      { value: 'soft', label: { en: 'Soft Tint', bn: 'সফট টিন্ট' } },
      { value: 'outline', label: { en: 'Outlined', bn: 'আউটলাইন' } },
    ],
  },
  // Spacing
  {
    key: 'spacing_grid_gap',
    section: 'spacing',
    type: 'select',
    label: { en: 'Product Grid Gap', bn: 'পণ্য গ্রিড গ্যাপ' },
    defaultValue: '24px',
    tokenVar: 'layout.gridGap',
    options: [
      { value: '16px', label: { en: 'Tight (16px)', bn: 'ঘন (16px)' } },
      { value: '24px', label: { en: 'Standard (24px)', bn: 'স্ট্যান্ডার্ড (24px)' } },
      { value: '32px', label: { en: 'Spacious (32px)', bn: 'প্রশস্ত (32px)' } },
    ],
  },
  // Scoped Custom CSS
  {
    key: 'custom_css',
    section: 'custom_css',
    type: 'css',
    label: { en: 'Additional Storefront CSS', bn: 'অতিরিক্ত স্টোরফ্রন্ট সিএসএস' },
    description: {
      en: 'Safely scoped to [data-clp-surface="storefront"]. External @import, javascript:, and admin selectors are blocked.',
      bn: 'নিরাপদভাবে শুধুমাত্র স্টোরফ্রন্টে প্রযোজ্য। বহিরাগত @import ও অ্যাডমিন সিলেক্টর নিষিদ্ধ।',
    },
    maxLength: 16384,
    defaultValue: '',
  },
]);

export const COLORLAB_CLASSIC_THEME_MANIFEST_V2: ThemeManifestV2 = Object.freeze({
  manifestVersion: '2.0',
  id: COLORLAB_CLASSIC_THEME_ID,
  slug: COLORLAB_CLASSIC_THEME_ID,
  name: 'ColorLab Classic',
  displayName: {
    en: 'ColorLab Classic',
    bn: 'কালারল্যাব ক্লাসিক',
  },
  description:
    'Protected default storefront theme for ColorLab Printers preserving the approved bilingual Navy (#142B4A) and Amber (#F28C28) visual identity.',
  descriptionBn:
    'কালারল্যাব প্রিন্টার্সের অনুমোদিত দ্বিভাষিক নেভি (#142B4A) ও অ্যাম্বার (#F28C28) ডিজাইন সংরক্ষণকারী সুরক্ষিত ডিফল্ট স্টোরফ্রন্ট থিম।',
  author: 'ColorLab Printers',
  version: CORE_VERSION_INFO.coreVersion,
  classification: 'protected_fallback',
  surface: 'storefront',
  bundled: true,
  uninstallable: false,
  supportsLanguages: ['en', 'bn'] as const,
  supportsRtl: false,
  compatibility: {
    extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
    minCoreVersion: CORE_VERSION_INFO.coreVersion,
    minNodeVersion: CORE_VERSION_INFO.minNodeVersion,
    schemaVersion: CORE_VERSION_INFO.schemaVersion,
  },
  moduleDependencies: {
    required: [],
    optional: [
      { id: 'product_management', versionRange: '>=1.0.0', optional: true },
      { id: 'pricing_engine', versionRange: '>=1.0.0', optional: true },
      { id: 'shopping_cart', versionRange: '>=1.0.0', optional: true },
      { id: 'seo_management', versionRange: '>=1.0.0', optional: true },
    ],
  },
  templates: [...CORE_STOREFRONT_TEMPLATES],
  layoutSlots: [...CORE_LAYOUT_SLOTS],
  componentVariants: Object.fromEntries(
    Object.entries(CORE_COMPONENT_VARIANTS).map(([k, vals]) => [k, vals[0]]),
  ),
  tokens: COLORLAB_CLASSIC_DEFAULT_TOKENS,
  settingsSchema: CLASSIC_THEME_SETTINGS_SCHEMA,
  settingsNamespace: 'theme_colorlab_classic',
  assetsNamespace: 'colorlab-classic',
  assets: ['tokens/defaults.json', 'locales/en.json', 'locales/bn.json'],
  locales: {
    en: 'locales/en.json',
    bn: 'locales/bn.json',
  },
  runtime: {
    strategy: 'declarative_tokens' as const,
    requiresRebuild: false,
    requiresRestart: false,
  },
  integrity: {
    signatureAlgorithm: 'none' as const,
    publisherId: 'colorlab-printers-core',
  },
  update: {
    providerId: 'colorlab-core',
    channel: CORE_VERSION_INFO.releaseChannel,
    rollbackSupported: true,
    requiresBackup: false,
  },
  dataRetentionPolicy: 'retain_all' as const,
  changelogSummary: 'Registered ColorLab Classic as protected fallback theme for Phase 19 Theme Engine.',
});
