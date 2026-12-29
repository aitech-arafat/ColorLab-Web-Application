import { BUILTIN_MODULES } from '../extensions/builtinModules.js';
import { CORE_ADMIN_NAVIGATION_ITEMS } from '../navigation/adminNavigation.js';
import { CORE_VERSION_INFO } from '../versioning/version.js';
import type {
  ModuleClassification,
  ModuleManifestV2,
  ModuleSettingFieldSchema,
} from './types.js';

/**
 * Authoritative classification for all 19 existing ColorLab Printers built-in domains.
 * Based strictly on actual source dependencies and operational criticality:
 *   - protected_core (3): authentication, user_management, system_settings
 *   - required_business (5): customer_management, product_management, pricing_engine,
 *                            ecommerce_orders, payment_management
 *   - optional_business (11): shopping_cart, artwork_management, production_management,
 *                             inventory_management, supplier_management, purchase_management,
 *                             accounting, delivery_management, notification_management,
 *                             reports, seo_management
 */
const DOMAIN_CLASSIFICATION_MAP: Readonly<Record<string, ModuleClassification>> = Object.freeze({
  authentication: 'protected_core',
  user_management: 'protected_core',
  system_settings: 'protected_core',
  customer_management: 'required_business',
  product_management: 'required_business',
  pricing_engine: 'required_business',
  ecommerce_orders: 'required_business',
  payment_management: 'required_business',
  shopping_cart: 'optional_business',
  artwork_management: 'optional_business',
  production_management: 'optional_business',
  inventory_management: 'optional_business',
  supplier_management: 'optional_business',
  purchase_management: 'optional_business',
  accounting: 'optional_business',
  delivery_management: 'optional_business',
  notification_management: 'optional_business',
  reports: 'optional_business',
  seo_management: 'optional_business',
});

const DOMAIN_ICON_MAP: Readonly<Record<string, string>> = Object.freeze({
  authentication: 'ShieldCheck',
  user_management: 'UserCog',
  system_settings: 'Settings',
  customer_management: 'Users',
  product_management: 'Package',
  pricing_engine: 'Calculator',
  shopping_cart: 'ShoppingCart',
  ecommerce_orders: 'ShoppingBag',
  artwork_management: 'FileImage',
  production_management: 'Factory',
  inventory_management: 'Boxes',
  supplier_management: 'Building2',
  purchase_management: 'ClipboardList',
  payment_management: 'CreditCard',
  accounting: 'Landmark',
  delivery_management: 'Truck',
  notification_management: 'Bell',
  reports: 'BarChart3',
  seo_management: 'SearchCheck',
});

const DOMAIN_SETTINGS_SCHEMA_MAP: Readonly<Record<string, readonly ModuleSettingFieldSchema[]>> = Object.freeze({
  seo_management: [
    {
      key: 'sitemap_enabled',
      type: 'boolean',
      label: { en: 'Enable XML Sitemap', bn: 'XML সাইটম্যাপ চালু করুন' },
      description: {
        en: 'Serve dynamic /sitemap.xml for search engines.',
        bn: 'সার্চ ইঞ্জিনের জন্য ডায়নামিক /sitemap.xml প্রকাশ করুন।',
      },
      defaultValue: true,
    },
    {
      key: 'canonical_enforce',
      type: 'boolean',
      label: { en: 'Enforce Canonical URLs', bn: 'ক্যানোনিকাল URL প্রয়োগ করুন' },
      defaultValue: true,
    },
  ],
  delivery_management: [
    {
      key: 'cod_enabled',
      type: 'boolean',
      label: { en: 'Enable Cash on Delivery (COD)', bn: 'ক্যাশ অন ডেলিভারি (COD) চালু করুন' },
      defaultValue: true,
    },
    {
      key: 'default_courier',
      type: 'select',
      label: { en: 'Default Courier Partner', bn: 'ডিফল্ট কুরিয়ার পার্টনার' },
      defaultValue: 'in_house',
      options: [
        { value: 'in_house', label: { en: 'In-House Rider', bn: 'নিজস্ব রাইডার' } },
        { value: 'pathao', label: { en: 'Pathao Courier', bn: 'পাঠাও কুরিয়ার' } },
        { value: 'steadfast', label: { en: 'Steadfast Courier', bn: 'স্টেডফাস্ট কুরিয়ার' } },
        { value: 'redx', label: { en: 'RedX', bn: 'রেডএক্স' } },
      ],
    },
  ],
  notification_management: [
    {
      key: 'queue_batch_size',
      type: 'number',
      label: { en: 'Queue Batch Size', bn: 'কিউ ব্যাচ সাইজ' },
      defaultValue: 25,
      min: 1,
      max: 200,
    },
  ],
  artwork_management: [
    {
      key: 'max_revisions_free',
      type: 'number',
      label: { en: 'Complimentary Proof Revisions', bn: 'বিনামূল্যে প্রুফ রিভিশন সংখ্যা' },
      defaultValue: 2,
      min: 0,
      max: 20,
    },
  ],
  production_management: [
    {
      key: 'require_qc_signoff',
      type: 'boolean',
      label: { en: 'Require QC Sign-off Before Dispatch', bn: 'ডেলিভারির আগে কিউসি অনুমোদন আবশ্যক' },
      defaultValue: true,
    },
  ],
  reports: [
    {
      key: 'default_export_format',
      type: 'select',
      label: { en: 'Default Export Format', bn: 'ডিফল্ট এক্সপোর্ট ফরম্যাট' },
      defaultValue: 'xlsx',
      options: [
        { value: 'csv', label: { en: 'CSV', bn: 'সিএসভি (CSV)' } },
        { value: 'xlsx', label: { en: 'Excel (XLSX)', bn: 'এক্সেল (XLSX)' } },
      ],
    },
  ],
});

const DOMAIN_CAPABILITIES_MAP: Readonly<Record<string, readonly string[]>> = Object.freeze({
  authentication: ['auth.sessions', 'auth.csrf', 'auth.lockout'],
  user_management: ['rbac.roles', 'rbac.permissions', 'staff.management'],
  system_settings: ['settings.core', 'system.health', 'system.modules'],
  customer_management: ['crm.directory', 'crm.groups', 'crm.tickets'],
  product_management: ['catalog.products', 'catalog.categories', 'catalog.media'],
  pricing_engine: ['pricing.rules', 'pricing.imposition', 'pricing.tiers'],
  shopping_cart: ['storefront.cart', 'storefront.checkout', 'promotions.coupons'],
  ecommerce_orders: ['orders.lifecycle', 'quotations.custom'],
  artwork_management: ['artwork.upload', 'artwork.proofing'],
  production_management: ['production.job_cards', 'production.qc'],
  inventory_management: ['inventory.ledger', 'warehouses.bins'],
  supplier_management: ['suppliers.directory', 'suppliers.scorecards'],
  purchase_management: ['purchases.orders', 'purchases.grn'],
  payment_management: ['payments.records', 'payments.webhooks'],
  accounting: ['accounting.double_entry', 'accounting.invoices'],
  delivery_management: ['delivery.shipments', 'delivery.cod', 'delivery.couriers'],
  notification_management: ['notifications.email', 'notifications.templates'],
  reports: ['reports.operational', 'reports.exports'],
  seo_management: ['seo.metadata', 'seo.sitemaps', 'seo.redirects'],
});

export function buildBuiltinModuleManifestsV2(): ModuleManifestV2[] {
  return BUILTIN_MODULES.map((legacy) => {
    const classification = DOMAIN_CLASSIFICATION_MAP[legacy.id] ?? 'optional_business';
    const isProtected = classification === 'protected_core';
    const navItems = CORE_ADMIN_NAVIGATION_ITEMS.filter((n) => n.moduleId === legacy.id).map((n) => ({
      id: n.id,
      groupId: n.groupId,
      sectionKey: n.sectionKey,
      relativePath: n.relativePath,
      iconKey: n.iconKey,
      label: n.label,
      order: n.order,
      requiredAnyPermissions: [...n.requiredAnyPermissions],
    }));

    return {
      manifestVersion: '2.0',
      id: legacy.id,
      slug: legacy.id.replace(/_/g, '-'),
      name: legacy.name,
      displayName: legacy.displayName,
      description: legacy.description,
      author: legacy.author,
      version: legacy.version,
      classification,
      iconKey: DOMAIN_ICON_MAP[legacy.id] ?? 'Boxes',
      essential: isProtected,
      uninstallable: false, // Built-in domains are integrated into the monolith and retained safely
      compatibility: {
        extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
        minCoreVersion: legacy.compatibility.minCoreVersion,
        minNodeVersion: CORE_VERSION_INFO.minNodeVersion,
        schemaVersion: CORE_VERSION_INFO.schemaVersion,
      },
      dependencies: {
        required: legacy.dependencies.map((depId) => ({
          id: depId,
          versionRange: `>=${CORE_VERSION_INFO.coreVersion}`,
        })),
        optional: [],
        conflicts: [],
      },
      capabilities: [...(DOMAIN_CAPABILITIES_MAP[legacy.id] ?? [])],
      permissions: legacy.permissions.map((key) => ({
        key,
        name: { en: key, bn: key },
      })),
      routePrefixes: [...legacy.routePrefixes],
      entryPoints: {},
      navigation: navItems,
      settingsSchema: [...(DOMAIN_SETTINGS_SCHEMA_MAP[legacy.id] ?? [])],
      settingsNamespace: legacy.settingsNamespace ?? `mod_${legacy.id}`,
      migrations: [],
      seeders: [],
      locales: {},
      assets: [],
      hooksProvided: [...(legacy.hooksProvided ?? [])],
      lifecycle: {
        requiresRestartOnInstall: false,
        requiresRestartOnUpdate: true,
        supportsHotToggle: !isProtected && classification !== 'required_business',
      },
      integrity: {
        signatureAlgorithm: 'none',
        publisherId: 'colorlab-core',
      },
      update: {
        providerId: 'colorlab-update-center',
        channel: CORE_VERSION_INFO.releaseChannel,
        rollbackSupported: true,
        requiresBackup: true,
      },
      dataRetentionPolicy: 'retain_all',
      changelogSummary: `Integrated built-in ${legacy.name} domain (Phase 18 Module Engine).`,
    };
  });
}

export const BUILTIN_MODULE_MANIFESTS_V2: readonly ModuleManifestV2[] = Object.freeze(
  buildBuiltinModuleManifestsV2(),
);

export function getBuiltinModuleCounts() {
  const counts = {
    total: BUILTIN_MODULE_MANIFESTS_V2.length,
    protected_core: 0,
    required_business: 0,
    optional_business: 0,
    external_extension: 0,
  };
  for (const m of BUILTIN_MODULE_MANIFESTS_V2) {
    counts[m.classification] += 1;
  }
  return counts;
}
