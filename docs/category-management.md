# ColorLab Printers — Hierarchical Category Management (Phase 05)

## Hierarchy & Baseline Divisions
- Categories support parent-child hierarchies (`categories.parent_id`) built into nested trees by `buildCategoryTree()` (`backend/src/modules/categories/categories.repository.ts`).
- Essential seed `0003_catalog_units_and_payments.sql` creates the 8 core bilingual ColorLab Printers divisions (`business-corporate-printing`, `marketing-promotional-printing`, `election-printing`, `publication-printing`, `packaging-printing`, `customized-gifts`, `outdoor-printing`, `general-printing`).

## Integrity & Anti-Cycle Guarantees
- **Slug Uniqueness:** Slugs are normalized via `normalizeSlug()` and enforced unique across `categories`.
- **Circular Hierarchy Prevention:** `assertNoCategoryCycle()` blocks assigning a category as its own parent (`CIRCULAR_CATEGORY_HIERARCHY`), assigning any descendant as parent, or linking to archived parents (`INVALID_PARENT_CATEGORY`).
- **Safe Archival (`DELETE /api/v1/admin/categories/:id`):** Refuses to archive categories that still have active/draft subcategories (`409 CATEGORY_HAS_SUBCATEGORIES`) or non-archived products (`409 CATEGORY_HAS_PRODUCTS`).
- **Storefront Visibility:** Independent toggles (`is_active`, `is_featured`, `show_in_nav`, `show_in_home`, `sort_order`, `seo_title`, `seo_description`) govern navigation mega-menu, homepage grid, and `/categories/:slug` pages.
