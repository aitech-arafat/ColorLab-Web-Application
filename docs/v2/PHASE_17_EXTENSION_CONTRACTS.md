# ColorLab Printers V2.0 — Phase 17 Extension Contracts

## Scope Boundary
Phase 17 defines **validated contracts and metadata catalogs only** to prepare for:
- **Phase 18:** Modular Architecture & Module Engine
- **Phase 19:** Theme Architecture & Theme Engine
- **Phase 20:** Centralized Core, Theme & Module Update Center

No dynamic runtime plugin installation, theme switching, or package execution is enabled in Phase 17.

## Zod-Validated Schemas (`backend/src/core/extensions/extensionContracts.ts`)
- `moduleManifestSchema` / `validateModuleManifest()` — enforces ID format, semver, core compatibility, permissions, dependencies, and prevents essential modules from being marked `uninstallable: true`.
- `themeManifestSchema` / `validateThemeManifest()` — enforces storefront surface, EN/BN language support, layout slots, asset namespace, and core compatibility.
- `updatePackageManifestSchema` / `validateUpdatePackageManifest()` — enforces target type (`core` | `module` | `theme`), SHA-256 checksum format, signature algorithm, migration flag, and rollback flag.

## Built-In Module Catalog (`backend/src/core/extensions/builtinModules.ts`)
Metadata descriptors for all **19** existing ColorLab Printers domains:
`authentication`, `user_management`, `system_settings`, `customer_management`, `product_management`, `pricing_engine`, `shopping_cart`, `ecommerce_orders`, `artwork_management`, `production_management`, `inventory_management`, `supplier_management`, `purchase_management`, `payment_management`, `accounting`, `delivery_management`, `notification_management`, `reports`, `seo_management`.

## Bundled Storefront Theme (`backend/src/core/extensions/bundledTheme.ts`)
- ID: `colorlab-classic`
- Languages: `['en', 'bn']`
- Preserves the existing Navy (`#142B4A`) and Amber (`#F28C28`) storefront design unchanged.
