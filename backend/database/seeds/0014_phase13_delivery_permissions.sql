-- 0014_phase13_delivery_permissions.sql
-- Phase 13 Structural Baseline Seeder: Delivery Granular Permissions, Role Grants,
-- Bilingual Delivery Methods, Failure Reasons, Unconfigured BD Courier Provider Options,
-- Document Sequences, Accounting Event Mappings & Policy Settings.
-- ZERO synthetic shipments, tracking numbers, courier rates, COD collections, or settlements.

-- 1. 24 New Granular Delivery Permissions (existing 5 preserved: view_assigned, view_all, assign, update_status, manage)
INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('delivery.create_shipment', 'delivery_management', 'Create Shipments', 'শিপমেন্ট তৈরি', 'Create shipments and allocate order items'),
  ('delivery.allocate', 'delivery_management', 'Allocate Shipment Items', 'শিপমেন্ট আইটেম বরাদ্দ', 'Allocate production packages and finished goods to shipments'),
  ('delivery.schedule', 'delivery_management', 'Schedule Deliveries', 'ডেলিভারি সময়সূচি', 'Schedule and reschedule dispatch, courier pickup, and customer pickup'),
  ('delivery.dispatch', 'delivery_management', 'Dispatch Shipments', 'শিপমেন্ট ডিসপ্যাচ', 'Confirm dispatch gate and hand over packages to rider or courier'),
  ('delivery.cancel', 'delivery_management', 'Cancel Shipments', 'শিপমেন্ট বাতিল', 'Cancel shipments prior to dispatch and release allocations'),
  ('delivery.record_attempt', 'delivery_management', 'Record Delivery Attempts', 'ডেলিভারি চেষ্টা লিপিবদ্ধ', 'Log failed or rescheduled delivery attempts'),
  ('delivery.confirm_delivery', 'delivery_management', 'Confirm Delivery (POD)', 'ডেলিভারি নিশ্চিতকরণ', 'Confirm delivery completion with proof of delivery'),
  ('delivery.manage_methods', 'delivery_management', 'Manage Delivery Methods', 'ডেলিভারি পদ্ধতি পরিচালনা', 'Configure pickup, rider, local, courier, and transport methods'),
  ('delivery.manage_zones', 'delivery_management', 'Manage Delivery Zones', 'ডেলিভারি জোন পরিচালনা', 'Configure Bangladesh delivery zones and serviceability'),
  ('delivery.manage_pricing', 'delivery_management', 'Manage Delivery Pricing', 'ডেলিভারি চার্জ পরিচালনা', 'Configure server-side delivery charge pricing rules'),
  ('delivery.manage_couriers', 'delivery_management', 'Manage Courier Providers', 'কুরিয়ার প্রোভাইডার পরিচালনা', 'Configure courier directory, services, and manual tracking templates'),
  ('delivery.manage_courier_integrations', 'delivery_management', 'Manage Courier API Integrations', 'কুরিয়ার এপিআই ইন্টিগ্রেশন', 'Manage courier API status and webhook configuration'),
  ('delivery.manage_returns', 'delivery_management', 'Manage Shipment Returns', 'রিটার্ন ও আরটিও পরিচালনা', 'Process RTO and customer returns and inventory dispositions'),
  ('delivery.manage_incidents', 'delivery_management', 'Manage Delivery Incidents', 'ডেলিভারি দুর্ঘটনা পরিচালনা', 'Investigate damaged, missing, or lost shipment incidents'),
  ('delivery.view_evidence', 'delivery_management', 'View Delivery Evidence', 'ডেলিভারি প্রমাণ দেখা', 'Access private proof-of-delivery and handover files'),
  ('delivery.record_cod', 'delivery_management', 'Record COD Collection', 'সিওডি সংগ্রহ লিপিবদ্ধ', 'Record reported cash-on-delivery collections'),
  ('delivery.verify_cod', 'delivery_management', 'Verify COD Collection', 'সিওডি সংগ্রহ যাচাই', 'Verify reported COD collections and partial shortfalls'),
  ('delivery.manage_handovers', 'delivery_management', 'Manage Staff COD Handovers', 'স্টাফ ক্যাশ হ্যান্ডওভার', 'Receive and verify delivery staff COD cash handovers'),
  ('delivery.manage_settlements', 'delivery_management', 'Manage Courier Settlements', 'কুরিয়ার সেটেলমেন্ট', 'Record and import courier COD remittances'),
  ('delivery.reconcile_cod', 'delivery_management', 'Reconcile COD Settlements', 'সিওডি রিকনসিলিয়েশন', 'Reconcile courier settlements and post to accounting'),
  ('delivery.view_costs', 'delivery_management', 'View Delivery Costs', 'ডেলিভারি খরচ দেখা', 'View actual courier costs and delivery cost variances'),
  ('delivery.view_reports', 'delivery_management', 'View Delivery Reports', 'ডেলিভারি রিপোর্ট দেখা', 'Access operational and financial delivery reports'),
  ('delivery.export_reports', 'delivery_management', 'Export Delivery Reports', 'ডেলিভারি রিপোর্ট এক্সপোর্ট', 'Export delivery reports to CSV and printable formats'),
  ('delivery.view_audit', 'delivery_management', 'View Delivery Audit Logs', 'ডেলিভারি অডিট লগ দেখা', 'Inspect append-only delivery audit history')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- 2. Least-privilege Role Grants across existing 11 roles
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.module_key = 'delivery_management'
WHERE r.role_key IN ('super_admin', 'admin');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'manager'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.create_shipment', 'delivery.allocate', 'delivery.assign',
    'delivery.schedule', 'delivery.dispatch', 'delivery.cancel', 'delivery.update_status',
    'delivery.record_attempt', 'delivery.confirm_delivery', 'delivery.manage_methods',
    'delivery.manage_zones', 'delivery.manage_pricing', 'delivery.manage_couriers',
    'delivery.manage_returns', 'delivery.manage_incidents', 'delivery.view_evidence',
    'delivery.verify_cod', 'delivery.manage_handovers', 'delivery.manage_settlements',
    'delivery.reconcile_cod', 'delivery.view_costs', 'delivery.view_reports',
    'delivery.export_reports', 'delivery.view_audit'
  );

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'sales_executive'
  AND p.permission_key IN ('delivery.view_all', 'delivery.schedule', 'delivery.record_attempt', 'delivery.manage_returns');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'production_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.create_shipment', 'delivery.dispatch');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'inventory_manager'
  AND p.permission_key IN ('delivery.view_all', 'delivery.allocate', 'delivery.dispatch', 'delivery.manage_returns');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'accountant'
  AND p.permission_key IN (
    'delivery.view_all', 'delivery.verify_cod', 'delivery.manage_handovers',
    'delivery.manage_settlements', 'delivery.reconcile_cod', 'delivery.view_costs',
    'delivery.view_reports', 'delivery.export_reports', 'delivery.view_audit', 'delivery.view_evidence'
  );

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.role_key = 'delivery_staff'
  AND p.permission_key IN (
    'delivery.view_assigned', 'delivery.update_status', 'delivery.record_attempt',
    'delivery.confirm_delivery', 'delivery.record_cod', 'delivery.view_evidence'
  );

-- 3. Structural Delivery Methods (no invented prices or guaranteed timelines)
INSERT INTO delivery_methods (code, name_en, name_bn, method_type, description_en, description_bn, is_active, is_customer_visible, cod_allowed, tracking_enabled, requires_address, pricing_mode, fixed_charge, sort_order) VALUES
  ('store_pickup', 'Customer Pickup (Press Counter)', 'অফিস থেকে সংগ্রহ (প্রেস কাউন্টার)', 'store_pickup', 'Collect completed orders directly from Laksam Bypass, Cumilla press counter.', 'লাকসাম বাইপাস, কুমিল্লা প্রেস কাউন্টার থেকে সরাসরি অর্ডার সংগ্রহ করুন।', 1, 1, 1, 1, 0, 'fixed', 0.00, 1),
  ('in_house_rider', 'Own Delivery Staff', 'নিজস্ব ডেলিভারি কর্মী', 'in_house_rider', 'Delivered directly by authorized ColorLab Printers delivery staff.', 'কালারল্যাব প্রিন্টার্সের নিজস্ব ডেলিভারি কর্মীর মাধ্যমে সরাসরি ডেলিভারি।', 1, 1, 1, 1, 1, 'zone', NULL, 2),
  ('local_delivery', 'Local Delivery (Area-Based)', 'স্থানীয় ডেলিভারি', 'in_house_rider', 'Local dispatch for nearby commercial printing areas once configured.', 'নির্ধারিত নিকটবর্তী এলাকার জন্য স্থানীয় ডেলিভারি সেবা।', 1, 1, 1, 1, 1, 'manual_quote', NULL, 3),
  ('courier', 'Nationwide Courier Delivery', 'দেশব্যাপী কুরিয়ার সার্ভিস', 'courier', 'Dispatched via owner-configured Bangladesh courier providers.', 'মালিক-নির্ধারিত বাংলাদেশের কুরিয়ার সার্ভিসের মাধ্যমে দেশব্যাপী ডেলিভারি।', 1, 1, 1, 1, 1, 'manual_quote', NULL, 4),
  ('third_party_logistics', 'Third-Party Logistics (3PL)', 'থার্ড-পার্টি লজিস্টিকস', 'courier', 'Contracted third-party logistics dispatch (requires rate quote).', 'চুক্তিবদ্ধ থার্ড-পার্টি লজিস্টিকস সেবা (দর যাচাই প্রয়োজন)।', 1, 0, 0, 1, 1, 'manual_quote', NULL, 5),
  ('customer_transport', 'Customer-Arranged Transportation', 'কাস্টমার নির্ধারিত পরিবহন', 'transport', 'Customer arranges pickup via preferred bus, truck, or courier representative.', 'কাস্টমারের নিজস্ব বাস, ট্রাক বা প্রতিনিধি মাধ্যমে সংগ্রহ।', 1, 1, 0, 1, 0, 'fixed', 0.00, 6),
  ('bulk_transport', 'Bulk Commercial Transportation', 'বাল্ক বাণিজ্যিক পরিবহন', 'transport', 'Freight or truck transport for heavy offset/packaging orders (quoted per shipment).', 'ভারী অফসেট ও প্যাকেজিং অর্ডারের জন্য ট্রাক বা বাণিজ্যিক পরিবহন (কোটেশন ভিত্তিক)।', 1, 1, 0, 1, 1, 'manual_quote', NULL, 7)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  sort_order = VALUES(sort_order);

-- 4. 11 Bilingual Delivery Failure / Exception Reasons
INSERT INTO delivery_failure_reasons (reason_code, name_en, name_bn, category, requires_reschedule, allows_return_initiation, is_customer_visible, is_active, sort_order) VALUES
  ('customer_unavailable', 'Customer Unavailable', 'গ্রাহক অনুপস্থিত', 'customer', 1, 1, 1, 1, 1),
  ('incorrect_address', 'Incorrect or Incomplete Address', 'ভুল বা অসম্পূর্ণ ঠিকানা', 'address', 1, 1, 1, 1, 2),
  ('customer_unreachable', 'Customer Unreachable (Phone)', 'গ্রাহকের সাথে ফোনে যোগাযোগ সম্ভব হয়নি', 'customer', 1, 1, 1, 1, 3),
  ('customer_refused', 'Customer Refused Delivery', 'গ্রাহক ডেলিভারি গ্রহণ করতে অস্বীকৃতি জানিয়েছেন', 'customer', 0, 1, 1, 1, 4),
  ('payment_issue', 'COD Payment Collection Issue', 'সিওডি পেমেন্ট সংগ্রহে সমস্যা', 'payment', 1, 1, 1, 1, 5),
  ('courier_delay', 'Courier Transit Delay', 'কুরিয়ার ট্রানজিটে বিলম্ব', 'courier', 1, 0, 1, 1, 6),
  ('package_damage', 'Package Damaged in Transit', 'পথে প্যাকেজ ক্ষতিগ্রস্ত', 'package', 0, 1, 1, 1, 7),
  ('missing_package', 'Missing Package / Parcel', 'প্যাকেজ নিখোঁজ', 'package', 0, 1, 1, 1, 8),
  ('service_area_unavailable', 'Service Area Unavailable', 'এলাকায় সেবা পাওয়া যায়নি', 'service_area', 0, 1, 1, 1, 9),
  ('transportation_issue', 'Transportation / Weather Disruption', 'পরিবহন বা আবহাওয়াজনিত সমস্যা', 'transport', 1, 0, 1, 1, 10),
  ('other', 'Other Approved Reason', 'অন্যান্য অনুমোদিত কারণ', 'other', 0, 1, 1, 1, 11)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  category = VALUES(category),
  sort_order = VALUES(sort_order);

-- 5. Illustrative Bangladesh Courier Provider Profiles (UNCONFIGURED, manual-only, NO fake credentials/rates/partnerships)
INSERT INTO courier_providers (
  provider_code, name_en, name_bn, integration_mode, credentials_status, auto_booking_enabled,
  webhook_enabled, webhook_secret_env_key, cod_supported, is_active, notes
) VALUES
  ('pathao', 'Pathao Courier', 'পাঠাও কুরিয়ার', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_PATHAO', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('steadfast', 'Steadfast Courier', 'স্টেডফাস্ট কুরিয়ার', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_STEADFAST', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('redx', 'REDX', 'রেডএক্স', 'manual', 'unconfigured', 0, 0, 'COURIER_WEBHOOK_SECRET_REDX', 1, 1, 'Manual booking ready. Official merchant API requires owner credentials before enabling automatic booking.'),
  ('paperfly', 'Paperfly', 'পেপারফ্লাই', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking ready. Configure actual rates and contract terms before checkout use.'),
  ('sundarban', 'Sundarban Courier Service', 'সুন্দরবন কুরিয়ার সার্ভিস', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking and branch receipt reference supported.'),
  ('sa_paribahan', 'SA Paribahan', 'এসএ পরিবহন', 'manual', 'unconfigured', 0, 0, NULL, 1, 1, 'Manual booking and parcel receipt reference supported.')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  notes = VALUES(notes);

-- 6. Phase 13 Accounting Event Mappings (reusing Phase 12 COA codes 1010, 1020, 1060, 1100, 5140)
INSERT IGNORE INTO accounting_event_mappings (
  event_key, source_module, event_name_en, event_name_bn,
  debit_account_id, credit_account_id, secondary_account_id, clearing_account_id,
  is_active, auto_post, valuation_policy_required, notes
)
SELECT 'cod_collected_courier', 'delivery_management', 'Verified COD Collected by Courier', 'কুরিয়ার কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, fee.id, 1, 1, NULL, 'Dr 1060 COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts fee ON fee.account_code = '5140'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, source_module, event_name_en, event_name_bn,
  debit_account_id, credit_account_id, secondary_account_id, clearing_account_id,
  is_active, auto_post, valuation_policy_required, notes
)
SELECT 'cod_collected_staff', 'delivery_management', 'Verified COD Collected by Delivery Staff', 'ডেলিভারি কর্মী কর্তৃক সিওডি সংগ্রহ যাচাই',
  cod.id, ar.id, NULL, cash.id, 1, 1, NULL, 'Dr 1060 Staff/COD Clearing / Cr 1100 Accounts Receivable'
FROM accounts cod JOIN accounts ar ON ar.account_code = '1100' JOIN accounts cash ON cash.account_code = '1010'
WHERE cod.account_code = '1060';

INSERT IGNORE INTO accounting_event_mappings (
  event_key, source_module, event_name_en, event_name_bn,
  debit_account_id, credit_account_id, secondary_account_id, clearing_account_id,
  is_active, auto_post, valuation_policy_required, notes
)
SELECT 'cod_staff_handover_posted', 'delivery_management', 'Delivery Staff COD Cash Handover', 'স্টাফ সিওডি ক্যাশ হ্যান্ডওভার',
  cash.id, cod.id, NULL, NULL, 1, 1, NULL, 'Dr Cash/Bank Payment Account / Cr 1060 COD Clearing'
FROM accounts cash JOIN accounts cod ON cod.account_code = '1060'
WHERE cash.account_code = '1010';

-- 7. Structural Document Sequences for Phase 13 (Asia/Dhaka year; CLP-PKG- reused from Phase 10)
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('shipment', 'CLP-SHP-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('dispatch', 'CLP-DSP-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_challan', 'CLP-DCH-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_manifest', 'CLP-MNF-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('proof_of_delivery', 'CLP-POD-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_collection', 'CLP-COD-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_handover', 'CLP-HND-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('cod_settlement', 'CLP-SET-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_return', 'CLP-RTN-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6),
  ('delivery_incident', 'CLP-DIN-', YEAR(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+06:00')), 0, 6)
ON DUPLICATE KEY UPDATE
  prefix = VALUES(prefix),
  padding_length = VALUES(padding_length);

-- 8. Structural Delivery Policy Settings (honest unconfigured triggers for Phase 14 readiness)
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public) VALUES
  ('delivery', 'shipment_number_prefix', 'CLP-SHP-', 'string', 'Shipment document sequence prefix', 0),
  ('delivery', 'dispatch_number_prefix', 'CLP-DSP-', 'string', 'Dispatch note sequence prefix', 0),
  ('delivery', 'challan_number_prefix', 'CLP-DCH-', 'string', 'Delivery challan sequence prefix', 0),
  ('delivery', 'manifest_number_prefix', 'CLP-MNF-', 'string', 'Delivery manifest sequence prefix', 0),
  ('delivery', 'pod_number_prefix', 'CLP-POD-', 'string', 'Proof of delivery sequence prefix', 0),
  ('delivery', 'cod_collection_prefix', 'CLP-COD-', 'string', 'COD collection record prefix', 0),
  ('delivery', 'cod_handover_prefix', 'CLP-HND-', 'string', 'Staff COD handover prefix', 0),
  ('delivery', 'cod_settlement_prefix', 'CLP-SET-', 'string', 'Courier COD settlement prefix', 0),
  ('delivery', 'delivery_return_prefix', 'CLP-RTN-', 'string', 'Shipment return / RTO prefix', 0),
  ('delivery', 'delivery_incident_prefix', 'CLP-DIN-', 'string', 'Delivery incident prefix', 0),
  ('delivery', 'delivery_revenue_trigger', 'unconfigured', 'string', 'Revenue recognition trigger on fulfillment (unconfigured/dispatch/delivered/customer_pickup)', 0),
  ('delivery', 'delivery_cogs_trigger', 'unconfigured', 'string', 'COGS recognition trigger on fulfillment (unconfigured/dispatch/delivered)', 0),
  ('delivery', 'delivery_cod_enabled', 'true', 'boolean', 'Whether Cash on Delivery is enabled globally', 1),
  ('delivery', 'delivery_verification_code_enabled', 'false', 'boolean', 'Optional single-use delivery/pickup verification code (manual fallback always available)', 0),
  ('delivery', 'delivery_volumetric_divisor', '', 'string', 'Optional global volumetric weight divisor (cm3/kg). Blank means courier-specific only.', 0),
  ('delivery', 'delivery_pickup_location', 'Laksam Bypass, Cumilla, Bangladesh (Phone: 01575820538)', 'string', 'Official customer pickup location', 1)
ON DUPLICATE KEY UPDATE
  setting_group = VALUES(setting_group),
  description = VALUES(description);
