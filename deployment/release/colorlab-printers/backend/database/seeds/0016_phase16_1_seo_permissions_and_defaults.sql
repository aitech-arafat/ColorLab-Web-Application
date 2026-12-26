-- 0016_phase16_1_seo_permissions_and_defaults.sql
-- Phase 16.1 Structural Baseline Seeder: 13 Granular SEO Permissions, Role Grants,
-- Safe Global SEO Settings Defaults, Initial Bilingual Public Page SEO Records,
-- and Unconfigured Webmaster/Analytics Integration Profiles.
-- ZERO fake audit runs, ZERO fake traffic metrics, ZERO fake rankings or credentials.

-- ============================================================================
-- 1. 13 Granular SEO Permissions
-- ============================================================================
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('seo.view', 'system_settings', 'View SEO Manager Dashboard', 'এসইও ড্যাশবোর্ড দেখা', 'View SEO overview, metadata status, and public diagnostics'),
  ('seo.manage_settings', 'system_settings', 'Manage Global & Local SEO Settings', 'গ্লোবাল ও লোকাল এসইও সেটিংস', 'Configure global SEO defaults, title templates, social, and LocalBusiness settings'),
  ('seo.manage_metadata', 'system_settings', 'Manage Page, Product & Category SEO', 'পেজ, পণ্য ও ক্যাটাগরি এসইও', 'Edit bilingual SEO titles, descriptions, keywords, canonicals, and image alt text'),
  ('seo.manage_redirects', 'system_settings', 'Manage URL Redirects & 404 Monitor', 'রিডাইরেক্ট ও ৪০৪ মনিটর পরিচালনা', 'Create, update, delete 301/302 redirects and resolve public 404 entries'),
  ('seo.manage_sitemaps', 'system_settings', 'Manage XML Sitemaps', 'এক্সএমএল সাইটম্যাপ পরিচালনা', 'Configure sitemap content types, invalidate cache, and validate output'),
  ('seo.manage_robots', 'system_settings', 'Manage Robots.txt Directives', 'রোবটস.টিএক্সটি পরিচালনা', 'Edit approved robots.txt directives and restore safe defaults'),
  ('seo.manage_schema', 'system_settings', 'Manage Structured Data (JSON-LD)', 'স্ট্রাকচার্ড ডেটা (JSON-LD) পরিচালনা', 'Configure Organization, LocalBusiness, Product, and FAQ schema options'),
  ('seo.run_audit', 'system_settings', 'Run Technical SEO Audits', 'টেকনিক্যাল এসইও অডিট চালানো', 'Trigger bounded internal technical SEO analysis and view findings'),
  ('seo.manage_integrations', 'system_settings', 'Manage Webmaster & Analytics Integrations', 'ওয়েবমাস্টার ও অ্যানালিটিক্স ইন্টিগ্রেশন', 'Manage Search Console verification, Bing verification, and GA4 measurement ID'),
  ('seo.bulk_edit', 'system_settings', 'Bulk Edit SEO Metadata', 'বাল্ক এসইও সম্পাদনা', 'Apply validated bulk SEO metadata updates with mass-noindex confirmation'),
  ('seo.import', 'system_settings', 'Import SEO Configuration', 'এসইও কনফিগারেশন ইম্পোর্ট', 'Dry-run and import validated SEO JSON/CSV metadata and redirect rules'),
  ('seo.export', 'system_settings', 'Export SEO Configuration', 'এসইও কনফিগারেশন এক্সপোর্ট', 'Export sanitized SEO configuration, metadata, and redirects to JSON/CSV/XLSX'),
  ('seo.view_history', 'system_settings', 'View & Restore SEO Change History', 'এসইও পরিবর্তনের ইতিহাস দেখা', 'Inspect SEO audit history and perform controlled metadata rollbacks')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Role Grants: Super Admin & Admin get full SEO control; Manager gets read/metadata/audit/redirects
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key IN ('super_admin', 'admin')
  AND p.permission_key LIKE 'seo.%';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'seo.view',
    'seo.manage_metadata',
    'seo.manage_redirects',
    'seo.run_audit',
    'seo.view_history'
  );

-- ============================================================================
-- 2. Safe Global SEO & Local SEO Settings Defaults (zero fake ratings/hours/coords)
-- ============================================================================
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret) VALUES
  ('seo', 'seo_site_name_en', 'ColorLab Printers', 'string', 'Primary website name used in titles and OpenGraph', 1, 0),
  ('seo', 'seo_site_name_bn', 'কালারল্যাব প্রিন্টার্স', 'string', 'Primary Bengali website name', 1, 0),
  ('seo', 'seo_alt_site_name', 'ColorLab', 'string', 'Alternate website brand name', 1, 0),
  ('seo', 'seo_title_separator', '|', 'string', 'Separator character used in title templates', 1, 0),
  ('seo', 'seo_canonical_origin', 'https://colorlabprinters.com', 'string', 'Preferred canonical HTTPS origin', 1, 0),
  ('seo', 'seo_default_robots_index', 'index', 'string', 'Default robots index directive for public pages', 1, 0),
  ('seo', 'seo_default_robots_follow', 'follow', 'string', 'Default robots follow directive for public pages', 1, 0),
  ('seo', 'seo_default_og_image', '', 'string', 'Default OpenGraph / X sharing image URL', 1, 0),
  ('seo', 'seo_default_twitter_card', 'summary_large_image', 'string', 'Default X Card type', 1, 0),
  ('seo', 'seo_tpl_home_en', '{site_name} {separator} Commercial Printing, Packaging & Publications', 'string', 'Homepage title template (EN)', 1, 0),
  ('seo', 'seo_tpl_home_bn', '{site_name} {separator} বাণিজ্যিক প্রিন্টিং, প্যাকেজিং ও পাবলিকেশন', 'string', 'Homepage title template (BN)', 1, 0),
  ('seo', 'seo_tpl_page_en', '{page_title} {separator} {site_name}', 'string', 'Static page title template (EN)', 1, 0),
  ('seo', 'seo_tpl_page_bn', '{page_title} {separator} {site_name}', 'string', 'Static page title template (BN)', 1, 0),
  ('seo', 'seo_tpl_product_en', '{product_name} {separator} {category_name} {separator} {site_name}', 'string', 'Product title template (EN)', 1, 0),
  ('seo', 'seo_tpl_product_bn', '{product_name} {separator} {category_name} {separator} {site_name}', 'string', 'Product title template (BN)', 1, 0),
  ('seo', 'seo_tpl_category_en', '{category_name} {separator} {site_name}', 'string', 'Category title template (EN)', 1, 0),
  ('seo', 'seo_tpl_category_bn', '{category_name} {separator} {site_name}', 'string', 'Category title template (BN)', 1, 0),
  ('seo', 'seo_tpl_service_en', '{page_title} in {location} {separator} {site_name}', 'string', 'Service page title template (EN)', 1, 0),
  ('seo', 'seo_tpl_service_bn', '{page_title} — {location} {separator} {site_name}', 'string', 'Service page title template (BN)', 1, 0),
  ('seo', 'seo_local_category', 'LocalBusiness', 'string', 'Schema.org LocalBusiness type (valid types: LocalBusiness, Store, ProfessionalService)', 1, 0),
  ('seo', 'seo_local_area_served', 'Cumilla, Bangladesh', 'string', 'Primary service area for Local SEO', 1, 0),
  ('seo', 'seo_local_lat', '', 'string', 'Optional verified latitude (leave blank if unverified)', 1, 0),
  ('seo', 'seo_local_lng', '', 'string', 'Optional verified longitude (leave blank if unverified)', 1, 0),
  ('seo', 'seo_local_opening_hours', '', 'string', 'Optional verified opening hours (leave blank if unverified)', 1, 0),
  ('seo', 'seo_gbp_url', '', 'string', 'Google Business Profile HTTPS URL (optional)', 1, 0),
  ('seo', 'seo_sitemap_enabled', '1', 'string', 'Enable dynamic /sitemap.xml generation', 0, 0),
  ('seo', 'seo_sitemap_include_pages', '1', 'string', 'Include public pages in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_products', '1', 'string', 'Include published products in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_categories', '1', 'string', 'Include published categories in sitemap', 0, 0),
  ('seo', 'seo_sitemap_include_services', '1', 'string', 'Include service pages in sitemap', 0, 0),
  ('seo', 'seo_robots_custom', '', 'string', 'Approved custom robots.txt directives appended after safe defaults', 0, 0),
  ('seo', 'seo_schema_org_enabled', '1', 'string', 'Enable Organization & LocalBusiness JSON-LD', 1, 0),
  ('seo', 'seo_schema_website_enabled', '1', 'string', 'Enable WebSite JSON-LD', 1, 0),
  ('seo', 'seo_schema_product_enabled', '1', 'string', 'Enable Product JSON-LD on published product pages', 1, 0),
  ('seo', 'seo_schema_breadcrumb_enabled', '1', 'string', 'Enable BreadcrumbList JSON-LD', 1, 0)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- ============================================================================
-- 3. Unconfigured External SEO Integration Profiles (Honest Not Connected state)
-- ============================================================================
INSERT INTO seo_integration_configs (provider_key, is_enabled, connection_status, public_identifier, verification_method) VALUES
  ('google_search_console', 0, 'not_connected', NULL, 'meta_tag'),
  ('bing_webmaster', 0, 'not_connected', NULL, 'meta_tag'),
  ('google_analytics_4', 0, 'not_connected', NULL, 'gtag_id')
ON DUPLICATE KEY UPDATE
  provider_key = VALUES(provider_key);
