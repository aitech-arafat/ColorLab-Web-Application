-- 0012_phase11_inventory_purchase_permissions.sql
-- Phase 11: Inventory, Warehouse, Supplier & Purchase Granular Permissions, Units, Taxonomies & Document Sequences
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake inventory items, opening stock, suppliers, or POs.

-- 1. Granular Phase 11 Permissions across approved modules (inventory_management, supplier_management, purchase_management)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  -- Inventory & Warehouse Management
  ('inventory.view_costs', 'inventory_management', 'View Inventory Costs & Valuation', 'ইনভেন্টরি খরচ ও মূল্যায়ন দেখা', 'Inspect item purchase costs, FIFO/Weighted Average valuation, and ledger financial amounts'),
  ('inventory.manage_categories', 'inventory_management', 'Manage Inventory Categories & Units', 'ইনভেন্টরি ক্যাটাগরি ও একক পরিচালনা', 'Create and update inventory categories, measurement units, and unit conversions'),
  ('inventory.opening_stock', 'inventory_management', 'Enter & Approve Opening Stock', 'প্রারম্ভিক স্টক এন্ট্রি ও অনুমোদন', 'Submit and approve opening stock balances into warehouses'),
  ('inventory.reserve_materials', 'inventory_management', 'Reserve & Release Stock for Production', 'প্রোডাকশনের জন্য স্টক রিজার্ভ', 'Reserve available warehouse stock for confirmed job cards and release unused holds'),
  ('inventory.issue_materials', 'inventory_management', 'Issue Materials to Production', 'প্রোডাকশনে কাঁচামাল ইস্যু', 'Issue warehouse stock to production job cards and record material returns'),
  ('inventory.approve_adjustments', 'inventory_management', 'Approve Stock Adjustments & Counts', 'স্টক সমন্বয় ও গণনা অনুমোদন', 'Approve positive/negative stock adjustments, damage write-offs, and physical count reconciliations'),
  ('inventory.manage_transfers', 'inventory_management', 'Create & Receive Stock Transfers', 'স্টক ট্রান্সফার পরিচালনা', 'Create, approve, dispatch, and receive inter-warehouse stock transfers'),
  ('inventory.manage_warehouses', 'inventory_management', 'Manage Warehouses & Storage Bins', 'গুদাম ও লোকেশন পরিচালনা', 'Create and manage warehouses, racks, shelves, bins, and staff scope'),
  ('inventory.manage_quarantine', 'inventory_management', 'Manage Quarantine & Batch Releases', 'কোয়ারেন্টাইন ও ব্যাচ পরিচালনা', 'Release, dispose, or return quarantined inventory batches'),
  ('inventory.import', 'inventory_management', 'Import Inventory & Suppliers CSV/XLSX', 'ইনভেন্টরি ও সাপ্লায়ার ইমপোর্ট', 'Bulk import inventory catalog and supplier definitions via validated CSV/XLSX'),
  ('inventory.view_reports', 'inventory_management', 'View Inventory & Movement Reports', 'ইনভেন্টরি রিপোর্ট দেখা', 'Inspect stock summary, low-stock alerts, ageing, dead stock, and movement ledger reports'),

  -- Supplier Management
  ('suppliers.view_documents', 'supplier_management', 'View Confidential Supplier Documents', 'সাপ্লায়ার নথি দেখা', 'Download and inspect confidential supplier contracts, TIN/BIN documents, and attachments'),
  ('suppliers.manage_catalogue', 'supplier_management', 'Manage Supplier Item Catalogue & Prices', 'সাপ্লায়ার পণ্য ও দর পরিচালনা', 'Manage supplier-specific item codes, minimum order quantities, and price history'),
  ('suppliers.view_performance', 'supplier_management', 'View Supplier Performance & Lead Times', 'সাপ্লায়ার পারফরম্যান্স দেখা', 'Inspect supplier on-time delivery, rejection rates, and lead-time scorecards'),

  -- Purchase Management
  ('purchases.view_costs', 'purchase_management', 'View Purchase Costs & Invoice Amounts', 'ক্রয় খরচ ও ইনভয়েস মূল্য দেখা', 'Inspect PO unit prices, landed costs, invoice discrepancies, and supplier price comparisons'),
  ('purchases.manage_requisitions', 'purchase_management', 'Manage Purchase Requisitions', 'ক্রয় চাহিদাপত্র পরিচালনা', 'Create, submit, and approve purchase requisitions and convert to POs'),
  ('purchases.manage_quotations', 'purchase_management', 'Manage Supplier Quotations', 'সাপ্লায়ার কোটেশন পরিচালনা', 'Record and compare multi-supplier quotations'),
  ('purchases.receive_goods', 'purchase_management', 'Create & Post Goods Receipts (GRN)', 'পণ্য গ্রহণ ও জিআরএন পোস্টিং', 'Record incoming goods receipts, incoming QC inspections, and post usable stock'),
  ('purchases.approve_over_receipt', 'purchase_management', 'Approve GRN Over-Receipt Tolerance', 'অতিরিক্ত পণ্য গ্রহণ অনুমোদন', 'Authorize goods receipts exceeding ordered purchase quantities'),
  ('purchases.manage_invoices', 'purchase_management', 'Record & Match Supplier Invoices', 'সাপ্লায়ার ইনভয়েস ম্যাচিং', 'Record supplier invoices and run 3-way PO vs GRN vs Invoice matching'),
  ('purchases.approve_returns', 'purchase_management', 'Approve Purchase Returns & Claims', 'ক্রয় ফেরত ও সমন্বয় অনুমোদন', 'Approve purchase returns to suppliers and debit/price adjustments'),
  ('purchases.view_reports', 'purchase_management', 'View Purchase & Procurement Reports', 'ক্রয় ও প্রকিউরমেন্ট রিপোর্ট', 'Inspect PO fulfillment, pending GRN, landed cost, and supplier spending reports')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Ensure Super Admin holds every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin governance permissions (full inventory, warehouse, supplier, purchase oversight + costs)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.manage_categories', 'inventory.opening_stock',
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.approve_adjustments',
  'inventory.manage_transfers', 'inventory.manage_warehouses', 'inventory.manage_quarantine',
  'inventory.import', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.receive_goods', 'purchases.approve_over_receipt', 'purchases.manage_invoices',
  'purchases.approve_returns', 'purchases.view_reports', 'pricing.view_costs'
) WHERE r.role_key = 'admin';

-- Manager oversight (operational visibility + approvals; respects cost/financial separation via explicit cost perms when needed)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.opening_stock', 'inventory.reserve_materials',
  'inventory.issue_materials', 'inventory.approve_adjustments', 'inventory.manage_transfers',
  'inventory.manage_quarantine', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.approve_over_receipt', 'purchases.manage_invoices', 'purchases.approve_returns',
  'purchases.view_reports'
) WHERE r.role_key = 'manager';

-- Inventory Manager (complete store, warehouse, GRN, issue/return, transfer, supplier catalogue, requisition creation; no financial GL posting)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view_costs', 'inventory.manage_categories', 'inventory.opening_stock',
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.approve_adjustments',
  'inventory.manage_transfers', 'inventory.manage_warehouses', 'inventory.manage_quarantine',
  'inventory.import', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.manage_catalogue', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_requisitions', 'purchases.manage_quotations',
  'purchases.receive_goods', 'purchases.approve_returns', 'purchases.view_reports'
) WHERE r.role_key = 'inventory_manager';

-- Production Manager (material planning, reservations, receiving issued materials, returns; NO confidential purchase unit costs or supplier edit)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.reserve_materials', 'inventory.issue_materials', 'inventory.view_reports',
  'purchases.manage_requisitions'
) WHERE r.role_key = 'production_manager';

-- Accountant (cost & invoice matching visibility, stock valuation, reports; does NOT receive physical stock or dispatch transfers)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'inventory.view', 'inventory.view_costs', 'inventory.export', 'inventory.view_reports',
  'suppliers.view_documents', 'suppliers.view_performance',
  'purchases.view_costs', 'purchases.manage_invoices', 'purchases.approve_returns',
  'purchases.view_reports', 'pricing.view_costs'
) WHERE r.role_key = 'accountant';

-- 2. Extend & Categorize Measurement Units (all standard commercial printing units)
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'pcs';
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'sheet', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'sheet';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'sheet', base_multiplier = 500.000000, is_system = 1 WHERE unit_code = 'ream';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'pkt';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'pcs', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'box';
UPDATE measurement_units SET dimension_category = 'weight', base_reference_unit_code = 'g', base_multiplier = 1000.000000, is_system = 1 WHERE unit_code = 'kg';
UPDATE measurement_units SET dimension_category = 'weight', base_reference_unit_code = 'g', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'g';
UPDATE measurement_units SET dimension_category = 'volume', base_reference_unit_code = 'ml', base_multiplier = 1000.000000, is_system = 1 WHERE unit_code = 'ltr';
UPDATE measurement_units SET dimension_category = 'area', base_reference_unit_code = 'sqft', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'sqft';
UPDATE measurement_units SET dimension_category = 'area', base_reference_unit_code = 'sqft', base_multiplier = 0.006944, is_system = 1 WHERE unit_code = 'sqin';
UPDATE measurement_units SET dimension_category = 'pack', base_reference_unit_code = 'roll', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'roll';
UPDATE measurement_units SET dimension_category = 'count', base_reference_unit_code = 'set', base_multiplier = 1.000000, is_system = 1 WHERE unit_code = 'set';

INSERT INTO measurement_units (unit_code, name_en, name_bn, symbol, dimension_category, base_reference_unit_code, base_multiplier, is_system) VALUES
  ('ml', 'Milliliter', 'মিলিলিটার', 'ml', 'volume', 'ml', 1.000000, 1),
  ('m', 'Meter', 'মিটার', 'm', 'length', 'm', 1.000000, 1),
  ('cm', 'Centimeter', 'সেন্টিমিটার', 'cm', 'length', 'm', 0.010000, 1),
  ('mm', 'Millimeter', 'মিলিমিটার', 'mm', 'length', 'm', 0.001000, 1),
  ('ft', 'Foot', 'ফুট', 'ft', 'length', 'm', 0.304800, 1),
  ('in', 'Inch', 'ইঞ্চি', 'in', 'length', 'm', 0.025400, 1),
  ('sqm', 'Square Meter', 'বর্গমিটার', 'sq.m', 'area', 'sqft', 10.763910, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  symbol = VALUES(symbol),
  dimension_category = VALUES(dimension_category),
  base_reference_unit_code = VALUES(base_reference_unit_code),
  base_multiplier = VALUES(base_multiplier),
  is_system = VALUES(is_system);

-- Update existing baseline inventory_categories with bilingual descriptions & order (no fake data)
UPDATE inventory_categories SET sort_order = 1, description_en = 'Art card, art paper, offset paper, board, sticker sheets, NCR paper', description_bn = 'আর্ট কার্ড, আর্ট পেপার, অফসেট পেপার, বোর্ড ও স্টিকার শিট' WHERE code = 'paper';
UPDATE inventory_categories SET sort_order = 2, description_en = 'Offset CMYK & spot Pantone inks, digital inks, solvent/eco-solvent inks', description_bn = 'অফসেট সিএমওয়াইকে, প্যানটোন, ডিজিটাল ও সলভেন্ট কালি' WHERE code = 'ink';
UPDATE inventory_categories SET sort_order = 3, description_en = 'Digital press & laser printer toner cartridges and developer units', description_bn = 'ডিজিটাল প্রেস ও লেজার টোনার কার্টিজ' WHERE code = 'toner';
UPDATE inventory_categories SET sort_order = 4, description_en = 'CTP offset plates, conventional plates, plate developer & gum chemicals', description_bn = 'সিটিপি অফসেট প্লেট ও প্লেট কেমিক্যাল' WHERE code = 'plates';
UPDATE inventory_categories SET sort_order = 5, description_en = 'Thermal matte/gloss/velvet BOPP lamination rolls, UV varnish, foil stamping rolls', description_bn = 'থার্মাল ম্যাট/গ্লসি ল্যামিনেশন ফিল্ম, ইউভি ও ফয়েল রোল' WHERE code = 'lamination_materials';
UPDATE inventory_categories SET sort_order = 6, description_en = 'Spiral/wiro coils, perfect-binding EVA hot-melt glue, stitching wire, book cloth', description_bn = 'স্পাইরাল/ওয়্যারো কয়েল, পারফেক্ট বাইন্ডিং গ্লু ও স্টিচিং তার' WHERE code = 'binding_materials';
UPDATE inventory_categories SET sort_order = 7, description_en = 'Master cartons, inner boxes, kraft wrapping paper, shrink film, BOPP tape', description_bn = 'কার্টন, ইনার বক্স, র‍্যাপিং পেপার ও প্যাকেজিং টেপ' WHERE code = 'packaging_materials';
UPDATE inventory_categories SET sort_order = 8, description_en = 'Blankets, fountain solution, blanket wash, cutting sticks, spare press parts', description_bn = 'ব্ল্যাঙ্কেট, ফাউন্টেন সলিউশন, কাটিং স্টিক ও মেশিনের যন্ত্রাংশ' WHERE code = 'other_consumables';

-- 3. Reference Supplier Classifications (pure taxonomy, zero fake suppliers)
INSERT INTO supplier_classifications (code, name_en, name_bn, description, is_active) VALUES
  ('paper_mill_importer', 'Paper Mill & Importer', 'পেপার মিল ও আমদানিকারক', 'Direct paper mills and bulk sheet/board importers', 1),
  ('paper_wholesaler', 'Local Paper Wholesaler', 'স্থানীয় কাগজ পাইকারি বিক্রেতা', 'Regional paper merchants and cutting houses', 1),
  ('ink_chemical_vendor', 'Ink, Toner & Chemical Vendor', 'কালি, টোনার ও কেমিক্যাল সরবরাহকারী', 'Offset/digital inks, toners, fountain solutions, and solvents', 1),
  ('plate_prepress_vendor', 'CTP Plate & Prepress Supplier', 'সিটিপি প্লেট ও প্রি-প্রেস সরবরাহকারী', 'CTP plates, blanket, and prepress consumables', 1),
  ('finishing_lamination_vendor', 'Lamination, Foil & Binding Supplier', 'ল্যামিনেশন, ফয়েল ও বাঁধাই উপকরণ', 'BOPP thermal film, UV coatings, binding glue, wires, and dies', 1),
  ('packaging_vendor', 'Carton & Packaging Supplier', 'কার্টন ও প্যাকেজিং সরবরাহকারী', 'Corrugated cartons, boxes, tapes, and wrapping materials', 1),
  ('outsourced_print_finishing', 'Outsourced Finishing / Press Partner', 'আউটসোর্সড ফিনিশিং/প্রিন্টিং পার্টনার', 'External UV, die-cutting, embossing, or overflow print partners', 1),
  ('machinery_spare_parts', 'Machinery & Spare Parts Vendor', 'মেশিন ও যন্ত্রাংশ সরবরাহকারী', 'Press spare parts, knives, rollers, and maintenance items', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- 4. Phase 11 Document Sequences
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('inventory_item', 'CLP-ITEM-', 2026, 0, 6),
  ('supplier', 'CLP-SUP-', 2026, 0, 6),
  ('purchase_requisition', 'CLP-PRQ-', 2026, 0, 6),
  ('supplier_quotation', 'CLP-SQT-', 2026, 0, 6),
  ('purchase_order', 'CLP-PO-', 2026, 0, 6),
  ('goods_receipt', 'CLP-GRN-', 2026, 0, 6),
  ('stock_movement', 'CLP-MOV-', 2026, 0, 6),
  ('stock_count', 'CLP-CNT-', 2026, 0, 6),
  ('stock_transfer', 'CLP-TRF-', 2026, 0, 6),
  ('stock_adjustment', 'CLP-ADJ-', 2026, 0, 6),
  ('material_issue', 'CLP-MIS-', 2026, 0, 6),
  ('material_return', 'CLP-MRT-', 2026, 0, 6),
  ('purchase_return', 'CLP-PRT-', 2026, 0, 6),
  ('opening_stock', 'CLP-OPN-', 2026, 0, 6),
  ('finished_goods_receipt', 'CLP-FGR-', 2026, 0, 6),
  ('quarantine', 'CLP-QRN-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- 5. Configurable Inventory & Purchase Policy Settings
-- Note: inventory_valuation_method explicitly defaults to 'unconfigured' so reports distinguish unconfigured policy vs active weighted_average / fifo
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('inventory', 'inventory_valuation_method', 'unconfigured', 'string', 0),
  ('inventory', 'allow_negative_stock', '0', 'boolean', 0),
  ('inventory', 'grn_over_receipt_tolerance_percent', '0', 'number', 0),
  ('inventory', 'po_approval_threshold_bdt', '0', 'number', 0),
  ('inventory', 'inventory_item_code_prefix', 'CLP-ITEM-', 'string', 0),
  ('inventory', 'inv_movement_prefix', 'CLP-MOV-', 'string', 0),
  ('inventory', 'stock_count_prefix', 'CLP-CNT-', 'string', 0),
  ('inventory', 'transfer_number_prefix', 'CLP-TRF-', 'string', 0),
  ('inventory', 'stock_adjustment_prefix', 'CLP-ADJ-', 'string', 0),
  ('inventory', 'material_issue_prefix', 'CLP-MIS-', 'string', 0),
  ('inventory', 'material_return_prefix', 'CLP-MRT-', 'string', 0),
  ('inventory', 'opening_stock_prefix', 'CLP-OPN-', 'string', 0),
  ('inventory', 'finished_goods_receipt_prefix', 'CLP-FGR-', 'string', 0),
  ('inventory', 'quarantine_number_prefix', 'CLP-QRN-', 'string', 0),
  ('purchases', 'supplier_code_prefix', 'CLP-SUP-', 'string', 0),
  ('purchases', 'purchase_req_prefix', 'CLP-PRQ-', 'string', 0),
  ('purchases', 'supplier_quotation_prefix', 'CLP-SQT-', 'string', 0),
  ('purchases', 'po_number_prefix', 'CLP-PO-', 'string', 0),
  ('purchases', 'grn_number_prefix', 'CLP-GRN-', 'string', 0),
  ('purchases', 'supplier_return_prefix', 'CLP-PRT-', 'string', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
