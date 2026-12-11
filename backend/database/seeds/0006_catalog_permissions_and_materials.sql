-- 0006_catalog_permissions_and_materials.sql
-- Phase 05: Granular Product & Category Permissions + Reusable Printing Configuration Definitions
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake products or prices.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('products.publish', 'product_management', 'Publish & Unpublish Products', 'পণ্য প্রকাশ ও অপ্রকাশ', 'Publish validated products to storefront or unpublish'),
  ('products.restore', 'product_management', 'Restore Archived Products', 'আর্কাইভকৃত পণ্য পুনরুদ্ধার', 'Restore archived products back to draft or inactive state'),
  ('products.manage_images', 'product_management', 'Manage Product Images', 'পণ্যের ছবি পরিচালনা', 'Upload, reorder, set primary, and remove product gallery images'),
  ('products.manage_specifications', 'product_management', 'Manage Printing Specifications', 'প্রিন্টিং স্পেসিফিকেশন পরিচালনা', 'Configure product printing dimensions, materials, and guidelines'),
  ('products.manage_options', 'product_management', 'Manage Product Options & Rules', 'পণ্যের অপশন ও শর্ত পরিচালনা', 'Configure dynamic options, option values, and conditional visibility rules'),
  ('products.manage_variants', 'product_management', 'Manage Product Variants', 'পণ্যের ভ্যারিয়েন্ট পরিচালনা', 'Create and maintain SKU variants and attribute combinations'),
  ('categories.view', 'product_management', 'View Categories', 'ক্যাটাগরি দেখা', 'View hierarchical product categories and subcategories'),
  ('categories.create', 'product_management', 'Create Categories', 'ক্যাটাগরি তৈরি', 'Create new categories and nested subcategories'),
  ('categories.update', 'product_management', 'Edit Categories & Hierarchy', 'ক্যাটাগরি ও ক্রম সম্পাদনা', 'Edit category metadata, display order, visibility, and parent assignment'),
  ('categories.archive', 'product_management', 'Archive & Restore Categories', 'ক্যাটাগরি আর্কাইভ ও পুনরুদ্ধার', 'Safely archive unused categories and restore archived categories'),
  ('categories.manage_images', 'product_management', 'Manage Category Images', 'ক্যাটাগরির ছবি পরিচালনা', 'Upload and update category showcase images')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives full catalog & category management permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.publish', 'products.restore', 'products.manage_images',
  'products.manage_specifications', 'products.manage_options', 'products.manage_variants',
  'categories.view', 'categories.create', 'categories.update',
  'categories.archive', 'categories.manage_images'
) WHERE r.role_key = 'admin';

-- Manager & Sales Executive receive read-only category view
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN ('categories.view')
WHERE r.role_key IN ('manager', 'sales_executive', 'production_manager', 'customer');

-- Designer can inspect product specs & upload/manage product images when authorized
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'products.view', 'categories.view', 'products.manage_images', 'products.manage_specifications'
) WHERE r.role_key = 'designer';

-- Reusable Printing Specification Definitions (No Fake Products)
INSERT INTO product_specification_templates (spec_key, spec_group, label_en, label_bn, placeholder_en, placeholder_bn, sort_order, is_active) VALUES
  ('finished_width', 'dimensions', 'Finished Width', 'প্রস্তুত প্রস্থ', 'e.g. 3.5 in / 8.5 in', 'যেমন ৩.৫ ইঞ্চি / ৮.৫ ইঞ্চি', 1, 1),
  ('finished_height', 'dimensions', 'Finished Height', 'প্রস্তুত উচ্চতা', 'e.g. 2.0 in / 11.0 in', 'যেমন ২.০ ইঞ্চি / ১১.০ ইঞ্চি', 2, 1),
  ('standard_paper_size', 'dimensions', 'Standard Paper Size', 'স্ট্যান্ডার্ড কাগজের মাপ', 'e.g. A4, A5, Royal, Demy', 'যেমন A4, A5, রয়্যাল, ডিমাই', 3, 1),
  ('paper_type', 'paper_material', 'Paper / Material Type', 'কাগজ বা উপকরণের ধরন', 'e.g. Art Card, Art Paper, Kraft', 'যেমন আর্ট কার্ড, আর্ট পেপার, ক্রাফট', 4, 1),
  ('paper_gsm', 'paper_material', 'Paper GSM Weight', 'কাগজের জিএসএম', 'e.g. 80 / 120 / 300 / 350 GSM', 'যেমন ৮০ / ১২০ / ৩০০ / ৩৫০ GSM', 5, 1),
  ('printing_technology', 'printing', 'Printing Process', 'প্রিন্টিং প্রযুক্তি', 'e.g. CMYK Offset / Digital Press', 'যেমন CMYK অফসেট / ডিজিটাল প্রেস', 6, 1),
  ('printing_sides', 'printing', 'Printing Sides', 'প্রিন্টের পাশ', 'e.g. Single-Sided or Double-Sided', 'যেমন একপাশ বা দুইপাশ', 7, 1),
  ('color_mode', 'printing', 'Color Mode', 'কালার মোড', 'e.g. CMYK 4-Color / Monochrome', 'যেমন CMYK ৪-রং / সাদা-কালো', 8, 1),
  ('bleed_requirements', 'artwork', 'Bleed Allowance', 'ব্লিড মাপ', 'e.g. 3 mm on all four edges', 'যেমন চারপাশে ৩ মিমি অতিরিক্ত', 9, 1),
  ('safe_area_margin', 'artwork', 'Safe Area Margin', 'নিরাপদ মার্জিন', 'e.g. Keep text 4-5 mm inside trim', 'যেমন লেখা কাটিং লাইনের ৪-৫ মিমি ভেতরে', 10, 1),
  ('resolution_dpi', 'artwork', 'Minimum Resolution', 'ন্যূনতম রেজোলিউশন', 'e.g. 300 DPI CMYK Print-Ready PDF', 'যেমন ৩০০ DPI CMYK প্রিন্ট-রেডি PDF', 11, 1),
  ('page_count', 'dimensions', 'Page Count', 'পৃষ্ঠা সংখ্যা', 'e.g. 16 / 32 / Multiples of 4', 'যেমন ১৬ / ৩২ / ৪-এর গুণিতক', 12, 1),
  ('binding_type', 'finishing', 'Binding Type', 'বাঁধাই ধরন', 'e.g. Saddle Stitch / Perfect Binding', 'যেমন স্যাডল স্টিচ / পারফেক্ট বাইন্ডিং', 13, 1),
  ('folding_type', 'finishing', 'Folding Style', 'ভাঁজের ধরন', 'e.g. Bi-Fold / Tri-Fold / Z-Fold', 'যেমন বাই-ফোল্ড / ট্রাই-ফোল্ড', 14, 1),
  ('lamination_type', 'finishing', 'Lamination / Coating', 'ল্যামিনেশন ও কোটিং', 'e.g. Matte / Gloss / Spot UV', 'যেমন ম্যাট / গ্লসি / স্পট ইউভি', 15, 1),
  ('packaging_requirements', 'packaging', 'Packaging Standard', 'প্যাকেজিং মান', 'e.g. Shrink-wrapped in 100-piece bundles', 'যেমন প্রতি ১০০ পিসে শ্রিঙ্ক-র‍্যাপ', 16, 1)
ON DUPLICATE KEY UPDATE
  spec_group = VALUES(spec_group),
  label_en = VALUES(label_en),
  label_bn = VALUES(label_bn),
  placeholder_en = VALUES(placeholder_en),
  placeholder_bn = VALUES(placeholder_bn),
  sort_order = VALUES(sort_order),
  is_active = VALUES(is_active);

-- Reusable Printing Paper Types (Configuration Definitions Only — Zero Fake Rates)
INSERT INTO paper_types (code, name_en, name_bn, description, is_active) VALUES
  ('art_paper', 'Art Paper', 'আর্ট পেপার', 'Coated gloss/matte paper for flyers, brochures, and magazines', 1),
  ('art_card', 'Art Card', 'আর্ট কার্ড', 'Heavyweight coated card stock for business cards, covers, and boxes', 1),
  ('offset_paper', 'Offset Paper', 'অফসেট কাগজ', 'Uncoated bright white sheet for letterheads, books, and pads', 1),
  ('duplex_board', 'Duplex Board', 'ডুপ্লেক্স বোর্ড', 'Rigid packaging board for retail cartons and product boxes', 1),
  ('kraft_paper', 'Kraft Paper', 'ক্রাফট পেপার', 'Eco-friendly brown kraft stock for bags, tags, and sleeves', 1),
  ('ivory_card', 'Ivory Card', 'আইভরি কার্ড', 'Smooth uncoated premium card stock for invitations and stationery', 1),
  ('adhesive_vinyl', 'Adhesive Vinyl / Sticker', 'আঠালো ভিনাইল ও স্টিকার', 'Self-adhesive indoor/outdoor sheet and label stock', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description),
  is_active = VALUES(is_active);

-- Reusable Printing Finishing Options (Configuration Definitions Only — Zero Fake Rates)
INSERT INTO finishing_options (code, category, name_en, name_bn, is_active) VALUES
  ('no_lamination', 'lamination', 'No Lamination', 'ল্যামিনেশন ছাড়া', 1),
  ('matte_lamination', 'lamination', 'Matte Lamination', 'ম্যাট ল্যামিনেশন', 1),
  ('gloss_lamination', 'lamination', 'Gloss Lamination', 'গ্লসি ল্যামিনেশন', 1),
  ('spot_uv', 'lamination', 'Spot UV Coating', 'স্পট ইউভি কোটিং', 1),
  ('die_cutting', 'cutting', 'Custom Die-Cutting', 'কাস্টম ডাই-কাটিং', 1),
  ('creasing_scoring', 'cutting', 'Creasing & Scoring', 'ক্রিজিং ও স্কোরিং', 1),
  ('saddle_stitch', 'binding', 'Saddle Stitch Binding', 'স্যাডল স্টিচ বাইন্ডিং', 1),
  ('perfect_binding', 'binding', 'Perfect Binding (Glue)', 'পারফেক্ট বাইন্ডিং', 1),
  ('spiral_wire_o', 'binding', 'Spiral / Wire-O Binding', 'স্পাইরাল ওয়্যার-ও বাইন্ডিং', 1),
  ('hardcover_binding', 'binding', 'Hardcover Case Binding', 'হার্ডকভার বাঁধাই', 1),
  ('custom_design_assist', 'design', 'Design Layout Assistance', 'ডিজাইন লেআউট সহায়তা', 1),
  ('urgent_production', 'urgent', 'Urgent Priority Production', 'জরুরি প্রোডাকশন সুবিধা', 1)
ON DUPLICATE KEY UPDATE
  category = VALUES(category),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  is_active = VALUES(is_active);
