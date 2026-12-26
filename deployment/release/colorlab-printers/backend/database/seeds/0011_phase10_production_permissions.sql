-- 0011_phase10_production_permissions.sql
-- Phase 10: Commercial Printing Production Management, Job Cards, Scheduling & Quality Control Permissions & Reference Templates
-- Repeat-safe (ON DUPLICATE KEY UPDATE / INSERT IGNORE). Zero fake production jobs, machines, orders, or inspections.

INSERT INTO permissions (permission_key, module_key, name_en, name_bn, description) VALUES
  ('production.view_all', 'production_management', 'View All Production Jobs & KPIs', 'সব প্রোডাকশন জব দেখা', 'Inspect all production jobs, job cards, schedules, and manufacturing dashboard metrics'),
  ('production.release', 'production_management', 'Verify Eligibility & Release Production Jobs', 'প্রোডাকশন জব রিলিজ করা', 'Verify production eligibility and release confirmed jobs into active manufacturing'),
  ('production.manage_job_cards', 'production_management', 'Manage Job Cards & Revisions', 'জব কার্ড পরিচালনা', 'Generate, update, version, and print production job cards'),
  ('production.manage_schedules', 'production_management', 'Manage Production Schedules', 'প্রোডাকশন সময়সূচি পরিচালনা', 'Schedule machines and staff on the production calendar with conflict control'),
  ('production.manage_machines', 'production_management', 'Manage Machines & Availability', 'মেশিন ও প্রাপ্যতা পরিচালনা', 'Update printing/finishing machine availability, maintenance windows, and downtime'),
  ('production.execute_tasks', 'production_management', 'Execute Assigned Production Tasks', 'নির্ধারিত প্রোডাকশন কাজ সম্পাদন', 'Start, pause, resume, log output quantities, and complete assigned production operations'),
  ('production.manage_materials', 'production_management', 'Manage Production Material Requirements', 'কাঁচামাল চাহিদা পরিচালনা', 'Manage planned material requirements and Phase 11 reservation/issue requests'),
  ('production.manage_holds', 'production_management', 'Place & Resume Production Holds', 'প্রোডাকশন স্থগিত ও পুনরায় চালু', 'Place production jobs on hold and validate blocking condition resolution before resume'),
  ('production.inspect_qc', 'production_management', 'Perform Quality Control Inspections', 'মান যাচাই ও ত্রুটি নথিভুক্তি', 'Record printing quality checklists, inspection evidence, and structured defect logs'),
  ('production.approve_qc', 'production_management', 'Finalize QC & Quality Release Gate', 'চূড়ান্ত মান অনুমোদন', 'Finalize quality inspections and clear the Quality Release Gate'),
  ('production.manage_rework', 'production_management', 'Manage Rework & Reprint Requests', 'রিওয়ার্ক ও রিপ্রিন্ট পরিচালনা', 'Create, assign, and resolve production rework tasks and authorized reprint requests'),
  ('production.record_wastage', 'production_management', 'Record Production Wastage', 'প্রোডাকশন অপচয় লিপিবদ্ধ করা', 'Record setup, printing, cutting, and finishing wastage observations'),
  ('production.approve_corrections', 'production_management', 'Approve Production Overrides & Change Control', 'প্রোডাকশন সংশোধন অনুমোদন', 'Approve imposition overrides, schedule exception overrides, and controlled changes'),
  ('production.view_costs', 'production_management', 'View Confidential Production Costs', 'গোপনীয় উৎপাদন খরচ দেখা', 'Inspect quoted, planned, and recorded operational production costs and variances'),
  ('production.complete', 'production_management', 'Complete Production & Handover Readiness', 'প্রোডাকশন সমাপ্তি ও হ্যান্ডওভার', 'Complete packaging, finalize production completion, and confirm delivery handover readiness'),
  ('production.view_reports', 'production_management', 'View Production Operational Reports', 'প্রোডাকশন রিপোর্ট দেখা', 'Inspect machine workload, defect, rework, wastage, and on-time production reports'),
  ('production.view_audit', 'production_management', 'View Production Audit History', 'প্রোডাকশন অডিট ইতিহাস দেখা', 'Inspect append-only stage transitions, change logs, and production audit trails')
ON DUPLICATE KEY UPDATE
  module_key = VALUES(module_key),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description = VALUES(description);

-- Super Admin receives every permission
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_key = 'super_admin';

-- Admin receives complete production governance permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.manage_materials',
  'production.manage_holds', 'production.inspect_qc', 'production.approve_qc',
  'production.manage_rework', 'production.record_wastage', 'production.approve_corrections',
  'production.view_costs', 'production.complete', 'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'admin';

-- Manager receives production oversight, scheduling, holds, rework, reports, and audit
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.manage_holds',
  'production.inspect_qc', 'production.manage_rework', 'production.approve_corrections',
  'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'manager';

-- Production Manager receives complete manufacturing leadership permissions
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.release', 'production.manage_job_cards',
  'production.manage_schedules', 'production.manage_machines', 'production.execute_tasks',
  'production.manage_materials', 'production.manage_holds', 'production.inspect_qc',
  'production.approve_qc', 'production.manage_rework', 'production.record_wastage',
  'production.approve_corrections', 'production.view_costs', 'production.complete',
  'production.view_reports', 'production.view_audit'
) WHERE r.role_key = 'production_manager';

-- Production Staff receives task execution, wastage reporting, and scoped job card access (no confidential costs, no completion release)
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.execute_tasks', 'production.record_wastage'
) WHERE r.role_key = 'production_staff';

-- Inventory Manager coordinates material availability & wastage summaries
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_all', 'production.manage_materials', 'production.record_wastage', 'production.view_reports'
) WHERE r.role_key = 'inventory_manager';

-- Accountant inspects production cost tracking & variances
INSERT IGNORE INTO permission_role (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.permission_key IN (
  'production.view_costs', 'production.view_reports'
) WHERE r.role_key = 'accountant';

-- Document sequence keys for Phase 10 Production documents
INSERT INTO document_sequences (sequence_key, prefix, current_year, last_number, padding_length) VALUES
  ('production_job', 'CLP-JOB-', 2026, 0, 6),
  ('job_card', 'CLP-JC-', 2026, 0, 6),
  ('qc_inspection', 'CLP-QC-', 2026, 0, 6),
  ('rework', 'CLP-RWK-', 2026, 0, 6),
  ('reprint', 'CLP-RPR-', 2026, 0, 6),
  ('production_package', 'CLP-PKG-', 2026, 0, 6)
ON DUPLICATE KEY UPDATE prefix = VALUES(prefix);

-- Configurable Phase 10 Production & Quality Control Settings
INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public) VALUES
  ('production', 'production_job_prefix', 'CLP-JOB-', 'string', 0),
  ('production', 'job_card_prefix', 'CLP-JC-', 'string', 0),
  ('production', 'qc_inspection_prefix', 'CLP-QC-', 'string', 0),
  ('production', 'rework_number_prefix', 'CLP-RWK-', 'string', 0),
  ('production', 'reprint_number_prefix', 'CLP-RPR-', 'string', 0),
  ('production', 'production_package_prefix', 'CLP-PKG-', 'string', 0),
  ('production', 'shop_operating_start_hour', '09:00', 'string', 0),
  ('production', 'shop_operating_end_hour', '21:00', 'string', 0),
  ('production', 'qc_evidence_max_bytes', '10485760', 'number', 0),
  ('production', 'max_overproduction_percent', '0', 'number', 0)
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

-- Reference Product-Specific Routing & QC Checklist Templates (pure blueprint templates, zero fake jobs)
INSERT INTO production_routing_templates (
  template_code, printing_technology, name_en, name_bn, operations_json, qc_checklist_json, is_active
) VALUES
  (
    'TPL-BUSINESS-CARD',
    'offset',
    'Business Card & Corporate Stationery Routing',
    'বিজনেস কার্ড ও কর্পোরেট স্টেশনারি রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Material & Sheet Preparation', 'nameBn', 'কাগজ ও শিট প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'CTP Plate & Press Setup', 'nameBn', 'প্লেট ও প্রেস সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Card Printing', 'nameBn', 'কার্ড প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Matte / Gloss Lamination', 'nameBn', 'ম্যাট/গ্লসি ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Precision Card Trimming', 'nameBn', 'কার্ড কাটিং ও ট্রিমিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Quality Inspection', 'nameBn', 'মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Box & Carton Packaging', 'nameBn', 'বক্স ও প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-PUBLICATION-BOOK',
    'offset',
    'Book, Magazine & Publication Routing',
    'বই, ম্যাগাজিন ও প্রকাশনা রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'prepress_preparation', 'stageKey', 'pre_press', 'nameEn', 'Cover & Inner Signature Imposition', 'nameBn', 'কভার ও ভেতরের ফর্মা সেটিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'Cover & Inner Plate Preparation', 'nameBn', 'কভার ও ভেতরের প্লেট প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Cover & Inner Page Printing', 'nameBn', 'কভার ও ভেতরের পাতা প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Cover Lamination / Coating', 'nameBn', 'কভার ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'folding', 'stageKey', 'binding_finishing', 'nameEn', 'Signature Folding & Gathering', 'nameBn', 'ফর্মা ভাঁজ ও গ্যাদারিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'binding', 'stageKey', 'binding_finishing', 'nameEn', 'Book Binding & Spine Finishing', 'nameBn', 'বই বাঁধাই ও স্পাইন ফিনিশিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', '3-Side Publication Trimming', 'nameBn', 'তিন পাশ ট্রিমিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Page Sequence & Binding QC', 'nameBn', 'পৃষ্ঠা ক্রম ও বাঁধাই মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Bundle & Carton Packaging', 'nameBn', 'বান্ডিল ও প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'print_clarity', 'page_sequence', 'page_count', 'binding_quality', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-PACKAGING-BOX',
    'offset',
    'Packaging Box, Bag & Label Routing',
    'প্যাকেজিং বক্স, শপিং ব্যাগ ও লেবেল রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Board & Dieline Preparation', 'nameBn', 'বোর্ড ও ডাইলাইন প্রস্তুতি', 'mandatory', true),
      JSON_OBJECT('operationType', 'plate_preparation', 'stageKey', 'plate_setup', 'nameEn', 'Plate & Die Form Setup', 'nameBn', 'প্লেট ও ডাই-কাট সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'offset_printing', 'stageKey', 'printing', 'nameEn', 'Packaging Sheet Printing', 'nameBn', 'প্যাকেজিং শিট প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Protective Coating / Lamination', 'nameBn', 'প্রোটেক্টিভ ল্যামিনেশন ও কোটিং', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'die_cutting', 'stageKey', 'cutting', 'nameEn', 'Die Cutting & Creasing', 'nameBn', 'ডাই-কাটিং ও ক্রিজিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'gluing', 'stageKey', 'binding_finishing', 'nameEn', 'Folding, Gluing & Assembly', 'nameBn', 'ভাঁজ, গ্লুইং ও অ্যাসেম্বলি', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Dieline & Structural QC', 'nameBn', 'ডাইলাইন ও স্ট্রাকচারাল মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Master Carton Packaging', 'nameBn', 'মাস্টার কার্টন প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'dieline_accuracy', 'color_consistency', 'folding_accuracy', 'lamination_quality', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-LARGE-FORMAT',
    'large_format',
    'Large-Format Banner & Signboard Routing',
    'লার্জ-ফরম্যাট ব্যানার ও সাইনবোর্ড রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'paper_preparation', 'stageKey', 'pre_press', 'nameEn', 'Roll & Rip Prepress Setup', 'nameBn', 'রোল ও রিপ প্রি-প্রেস সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'large_format_printing', 'stageKey', 'printing', 'nameEn', 'Wide-Format Printing', 'nameBn', 'ওয়াইড-ফরম্যাট প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Protective Vinyl Lamination', 'nameBn', 'ভিনাইল ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Edge Trimming, Hemming & Eyelets', 'nameBn', 'ট্রিমিং, হেমিং ও আইলেট', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Dimension & Print Quality Check', 'nameBn', 'মাপ ও প্রিন্ট মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Roll / Protective Wrapping', 'nameBn', 'রোল বা সুরক্ষা প্যাকিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_artwork_version', 'print_clarity', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  ),
  (
    'TPL-DIGITAL-PRINT',
    'digital',
    'On-Demand Digital Printing Routing',
    'অন-ডিমান্ড ডিজিটাল প্রিন্টিং রাউটিং',
    JSON_ARRAY(
      JSON_OBJECT('operationType', 'prepress_preparation', 'stageKey', 'pre_press', 'nameEn', 'Digital Prepress & Stock Setup', 'nameBn', 'ডিজিটাল প্রি-প্রেস ও কাগজ সেটআপ', 'mandatory', true),
      JSON_OBJECT('operationType', 'digital_printing', 'stageKey', 'printing', 'nameEn', 'Digital Press Printing', 'nameBn', 'ডিজিটাল প্রেস প্রিন্টিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'lamination', 'stageKey', 'lamination', 'nameEn', 'Optional Lamination', 'nameBn', 'ল্যামিনেশন', 'conditionalOnFinishing', 'lamination', 'mandatory', false),
      JSON_OBJECT('operationType', 'cutting', 'stageKey', 'cutting', 'nameEn', 'Trimming & Finishing', 'nameBn', 'ট্রিমিং ও ফিনিশিং', 'mandatory', true),
      JSON_OBJECT('operationType', 'quality_inspection', 'stageKey', 'quality_check', 'nameEn', 'Quality Inspection', 'nameBn', 'মান যাচাই', 'mandatory', true),
      JSON_OBJECT('operationType', 'packaging', 'stageKey', 'packaging', 'nameEn', 'Packaging', 'nameBn', 'প্যাকেজিং', 'mandatory', true)
    ),
    JSON_ARRAY('correct_dimensions', 'correct_material', 'correct_gsm', 'correct_artwork_version', 'print_clarity', 'color_consistency', 'cutting_accuracy', 'quantity_accuracy', 'packaging_quality'),
    1
  )
ON DUPLICATE KEY UPDATE
  printing_technology = VALUES(printing_technology),
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  operations_json = VALUES(operations_json),
  qc_checklist_json = VALUES(qc_checklist_json),
  is_active = VALUES(is_active);
