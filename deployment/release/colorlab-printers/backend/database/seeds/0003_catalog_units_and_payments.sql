-- 0003_catalog_units_and_payments.sql
-- Essential Baseline Seeder: 8 Initial Product Categories, Inventory Categories, Measurement Units, Default Warehouse, Payment & Delivery Methods

INSERT INTO categories (slug, name_en, name_bn, description_en, description_bn, sort_order, is_active) VALUES
  ('business-corporate-printing', 'Business & Corporate Printing', 'ব্যবসা ও কর্পোরেট প্রিন্টিং', 'Business Card, Letterhead, Envelope, Corporate Stationery, Office Documents', 'বিজনেস কার্ড, লেটারহেড, এনভেলপ, কর্পোরেট স্টেশনারি ও অফিস ডকুমেন্টস', 1, 1),
  ('marketing-promotional-printing', 'Marketing & Promotional Printing', 'মার্কেটিং ও প্রোমোশনাল প্রিন্টিং', 'Flyer, Leaflet, Poster, Brochure, Promotional Materials', 'ফ্লায়ার, লিফলেট, পোস্টার, ব্রোশিউর ও প্রোমোশনাল সামগ্রী', 2, 1),
  ('election-printing', 'Election Printing', 'নির্বাচনী প্রিন্টিং', 'Election Poster, Election Handbill, Voter Slip, Campaign Materials', 'নির্বাচনী পোস্টার, হ্যান্ডবিল, ভোটার স্লিপ ও প্রচারণা সামগ্রী', 3, 1),
  ('publication-printing', 'Publication Printing', 'প্রকাশনা প্রিন্টিং', 'Book, Magazine, Calendar, Notebook, Diary', 'বই, ম্যাগাজিন, ক্যালেন্ডার, নোটবুক ও ডায়েরি', 4, 1),
  ('packaging-printing', 'Packaging Printing', 'প্যাকেজিং প্রিন্টিং', 'Shopping Bag, Product Box, Label, Sticker, Packaging Materials', 'শপিং ব্যাগ, প্রোডাক্ট বক্স, লেবেল, স্টিকার ও প্যাকেজিং উপকরণ', 5, 1),
  ('customized-gifts', 'Customized Gifts', 'কাস্টমাইজড গিফট', 'Mug, T-Shirt, Photo Frame, Customized Gift Items', 'মগ, টি-শার্ট, ফটো ফ্রেম ও কাস্টমাইজড গিফট আইটেম', 6, 1),
  ('outdoor-printing', 'Outdoor Printing', 'আউটডোর প্রিন্টিং', 'Banner, Signboard, Large Format Printing, Outdoor Sticker', 'ব্যানার, সাইনবোর্ড, লার্জ ফরম্যাট প্রিন্টিং ও আউটডোর স্টিকার', 7, 1),
  ('general-printing', 'General Printing', 'সাধারণ প্রিন্টিং', 'Color Document Printing, Black & White Printing, Document Photocopy, Custom Printing', 'রঙিন ডকুমেন্ট প্রিন্টিং, সাদা-কালো প্রিন্টিং, ফটোকপি ও অন্যান্য কাস্টম প্রিন্ট', 8, 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  description_en = VALUES(description_en),
  description_bn = VALUES(description_bn),
  sort_order = VALUES(sort_order);

INSERT INTO inventory_categories (code, name_en, name_bn) VALUES
  ('paper', 'Paper', 'কাগজ'),
  ('ink', 'Ink', 'কালি'),
  ('toner', 'Toner', 'টোনার'),
  ('plates', 'Plates', 'প্লেট'),
  ('lamination_materials', 'Lamination Materials', 'ল্যামিনেশন উপকরণ'),
  ('binding_materials', 'Binding Materials', 'বাঁধাই উপকরণ'),
  ('packaging_materials', 'Packaging Materials', 'প্যাকেজিং উপকরণ'),
  ('other_consumables', 'Other Consumables', 'অন্যান্য উপকরণ')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn);

INSERT INTO measurement_units (unit_code, name_en, name_bn, symbol) VALUES
  ('pcs', 'Piece', 'পিস', 'pcs'),
  ('sheet', 'Sheet', 'শিট', 'sheet'),
  ('ream', 'Ream', 'রিম', 'ream'),
  ('pkt', 'Packet', 'প্যাকেট', 'pkt'),
  ('box', 'Box', 'বক্স', 'box'),
  ('kg', 'Kilogram', 'কেজি', 'kg'),
  ('g', 'Gram', 'গ্রাম', 'g'),
  ('ltr', 'Liter', 'লিটার', 'L'),
  ('sqft', 'Square Foot', 'বর্গফুট', 'sq.ft'),
  ('sqin', 'Square Inch', 'বর্গইঞ্চি', 'sq.in'),
  ('roll', 'Roll', 'রোল', 'roll'),
  ('set', 'Set', 'সেট', 'set')
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  symbol = VALUES(symbol);

INSERT INTO warehouses (code, name, location, is_default, is_active) VALUES
  ('MAIN', 'Main Press Store', 'Laksam Bypass, Cumilla, Bangladesh', 1, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  location = VALUES(location);

INSERT INTO payment_methods (method_key, name_en, name_bn, method_type, requires_manual_verification, is_active, sort_order) VALUES
  ('cash', 'Cash', 'নগদ', 'cash', 1, 1, 1),
  ('bank_transfer', 'Bank Transfer', 'ব্যাংক ট্রান্সফার', 'bank_transfer', 1, 1, 2),
  ('bkash', 'bKash', 'বিকাশ', 'mobile_wallet', 1, 1, 3),
  ('nagad', 'Nagad', 'নগদ (মোবাইল)', 'mobile_wallet', 1, 1, 4),
  ('rocket', 'Rocket', 'রকেট', 'mobile_wallet', 1, 1, 5)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  method_type = VALUES(method_type),
  sort_order = VALUES(sort_order);

INSERT INTO delivery_methods (code, name_en, name_bn, method_type, is_active) VALUES
  ('store_pickup', 'Press Counter Pickup', 'অফিস থেকে সংগ্রহ', 'store_pickup', 1),
  ('in_house_rider', 'In-House Delivery', 'নিজস্ব ডেলিভারি', 'in_house_rider', 1),
  ('courier', 'Courier Service', 'কুরিয়ার সার্ভিস', 'courier', 1)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_bn = VALUES(name_bn),
  method_type = VALUES(method_type);
