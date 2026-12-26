-- 0002_workflow_definitions.sql
-- Essential Baseline Seeder: Order Statuses, Artwork Stages, Production Stages, Stock Movement Types, Delivery Statuses

INSERT INTO order_statuses (status_key, name_en, name_bn, phase_group, sort_order, is_customer_visible, is_terminal) VALUES
  ('pending', 'Pending', 'অপেক্ষমাণ', 'intake', 1, 1, 0),
  ('confirmed', 'Confirmed', 'নিশ্চিতকৃত', 'intake', 2, 1, 0),
  ('awaiting_artwork', 'Awaiting Artwork', 'আর্টওয়ার্কের অপেক্ষায়', 'artwork', 3, 1, 0),
  ('artwork_review', 'Artwork Review', 'আর্টওয়ার্ক পর্যালোচনা', 'artwork', 4, 1, 0),
  ('artwork_approved', 'Artwork Approved', 'আর্টওয়ার্ক অনুমোদিত', 'artwork', 5, 1, 0),
  ('payment_pending', 'Payment Pending', 'পেমেন্ট বাকি', 'payment', 6, 1, 0),
  ('paid_verified', 'Paid / Verified', 'পরিশোধিত ও যাচাইকৃত', 'payment', 7, 1, 0),
  ('production_queued', 'Production Queued', 'প্রোডাকশন সারিতে', 'production', 8, 1, 0),
  ('printing', 'Printing', 'প্রিন্টিং চলছে', 'production', 9, 1, 0),
  ('finishing', 'Finishing', 'ফিনিশিং চলছে', 'production', 10, 1, 0),
  ('quality_check', 'Quality Check', 'মান যাচাই', 'production', 11, 1, 0),
  ('ready_for_delivery', 'Ready for Delivery', 'ডেলিভারির জন্য প্রস্তুত', 'delivery', 12, 1, 0),
  ('dispatched', 'Dispatched', 'পাঠানো হয়েছে', 'delivery', 13, 1, 0),
  ('delivered', 'Delivered', 'ডেলিভারি সম্পন্ন', 'delivery', 14, 1, 0),
  ('completed', 'Completed', 'সম্পূর্ণ', 'terminal', 15, 1, 1),
  ('cancelled', 'Cancelled', 'বাতিলকৃত', 'terminal', 16, 1, 1),
  ('rejected', 'Rejected', 'প্রত্যাখ্যাত', 'terminal', 17, 1, 1),
  ('on_hold', 'On Hold', 'স্থগিত', 'intake', 18, 1, 0),
  ('refunded', 'Refunded', 'ফেরতকৃত', 'terminal', 19, 1, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  phase_group = VALUES(phase_group),
  sort_order = VALUES(sort_order),
  is_customer_visible = VALUES(is_customer_visible),
  is_terminal = VALUES(is_terminal);

INSERT INTO artwork_stages (stage_key, name_en, name_bn, sort_order) VALUES
  ('customer_upload', 'Customer Upload', 'কাস্টমার আপলোড', 1),
  ('designer_review', 'Designer Review', 'ডিজাইনার পর্যালোচনা', 2),
  ('design_revision', 'Design Revision', 'ডিজাইন সংশোধন', 3),
  ('customer_preview', 'Customer Preview', 'কাস্টমার প্রিভিউ', 4),
  ('customer_approval', 'Customer Approval', 'কাস্টমার অনুমোদন', 5),
  ('production_approval', 'Production Approval', 'প্রোডাকশন অনুমোদন', 6)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);

INSERT INTO production_stages (stage_key, name_en, name_bn, sort_order) VALUES
  ('pre_press', 'Pre-Press', 'প্রি-প্রেস', 1),
  ('design_approval', 'Design Approval', 'ডিজাইন অনুমোদন', 2),
  ('plate_setup', 'Plate / Setup', 'প্লেট ও সেটআপ', 3),
  ('printing', 'Printing', 'প্রিন্টিং', 4),
  ('cutting', 'Cutting', 'কাটিং', 5),
  ('lamination', 'Lamination', 'ল্যামিনেশন', 6),
  ('binding_finishing', 'Binding / Finishing', 'বাঁধাই ও ফিনিশিং', 7),
  ('quality_check', 'Quality Check', 'মান যাচাই', 8),
  ('packaging', 'Packaging', 'প্যাকেজিং', 9),
  ('ready_for_dispatch', 'Ready for Dispatch', 'ডেলিভারির জন্য প্রস্তুত', 10)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);

INSERT INTO stock_movement_types (type_key, name_en, name_bn, direction) VALUES
  ('purchase_in', 'Purchase In', 'ক্রয় স্টক ইন', 'in'),
  ('production_consumption', 'Production Consumption', 'প্রোডাকশন ব্যবহার', 'out'),
  ('wastage', 'Wastage', 'অপচয়', 'out'),
  ('stock_adjustment', 'Stock Adjustment', 'স্টক সমন্বয়', 'neutral'),
  ('return', 'Return', 'ফেরত', 'neutral'),
  ('transfer', 'Transfer', 'স্থানান্তর', 'neutral')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  direction = VALUES(direction);

INSERT INTO delivery_statuses (status_key, name_en, name_bn, sort_order) VALUES
  ('pending', 'Pending', 'অপেক্ষমাণ', 1),
  ('ready_for_dispatch', 'Ready for Dispatch', 'পাঠানোর জন্য প্রস্তুত', 2),
  ('dispatched', 'Dispatched', 'পাঠানো হয়েছে', 3),
  ('in_transit', 'In Transit', 'পথে আছে', 4),
  ('delivered', 'Delivered', 'ডেলিভারি সম্পন্ন', 5),
  ('failed_delivery', 'Failed Delivery', 'ডেলিভারি ব্যর্থ', 6),
  ('returned', 'Returned', 'ফেরত এসেছে', 7)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  sort_order = VALUES(sort_order);
