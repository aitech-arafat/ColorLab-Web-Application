export type SeoEntityType = 'page' | 'product' | 'category' | 'service';
export type SeoLocale = 'en' | 'bn';
export type SeoRobotsIndex = 'index' | 'noindex';
export type SeoRobotsFollow = 'follow' | 'nofollow';
export type SeoTwitterCard = 'summary' | 'summary_large_image';
export type SeoSeverity = 'critical' | 'warning' | 'recommendation' | 'passed';
export type SeoAuditCategory =
  | 'content'
  | 'metadata'
  | 'technical'
  | 'image'
  | 'schema'
  | 'redirect'
  | 'hreflang';

export interface StaticPublicPageDef {
  entityType: 'page' | 'service';
  entityKey: string;
  path: string;
  schemaType:
    | 'WebPage'
    | 'CollectionPage'
    | 'AboutPage'
    | 'ContactPage'
    | 'FAQPage'
    | 'Service';
  includeInSitemap: boolean;
  priority: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  headingEn: string;
  headingBn: string;
  summaryEn: string;
  summaryBn: string;
  focusKeywordEn: string;
  focusKeywordBn: string;
  breadcrumbLabelEn: string;
  breadcrumbLabelBn: string;
}

export const DEFAULT_CANONICAL_ORIGIN = 'https://colorlabprinters.com';
export const DEFAULT_SITE_NAME_EN = 'ColorLab Printers';
export const DEFAULT_SITE_NAME_BN = 'কালারল্যাব প্রিন্টার্স';

export const PRIVATE_PATH_PREFIXES = [
  '/admin',
  '/clp-admin',
  '/my-account',
  '/customer',
  '/install',
  '/api',
  '/login',
  '/register',
  '/verify-email',
  '/resend-verification',
  '/forgot-password',
  '/reset-password',
  '/account-suspended',
  '/access-denied',
  '/session-expired',
  '/cart',
  '/checkout',
] as const;

export const REDIRECT_PROTECTED_PREFIXES = [
  '/api',
  '/install',
  '/admin',
  '/clp-admin',
  '/my-account',
  '/customer',
  '/assets',
  '/robots.txt',
  '/sitemap',
] as const;

export const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'msclkid',
  'ref',
  '_ga',
  '_gl',
]);

export const STATIC_PUBLIC_PAGES: readonly StaticPublicPageDef[] = [
  {
    entityType: 'page',
    entityKey: 'home',
    path: '/',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '1.0',
    changefreq: 'weekly',
    titleEn: 'ColorLab Printers | Commercial Printing, Packaging & Publications',
    titleBn: 'কালারল্যাব প্রিন্টার্স | বাণিজ্যিক প্রিন্টিং, প্যাকেজিং ও পাবলিকেশন',
    descriptionEn:
      'ColorLab Printers at Laksam Bypass, Cumilla, Bangladesh provides commercial offset, digital, wide-format, packaging, publication, and custom printing with bilingual EN/BN support.',
    descriptionBn:
      'কুমিল্লার লাকসাম বাইপাসে অবস্থিত কালারল্যাব প্রিন্টার্স বাণিজ্যিক অফসেট, ডিজিটাল, ওয়াইড-ফরম্যাট, প্যাকেজিং, পাবলিকেশন ও কাস্টম প্রিন্টিং সেবা প্রদান করে।',
    headingEn: 'Commercial Printing, Packaging & Publications in Cumilla',
    headingBn: 'কুমিল্লায় বাণিজ্যিক প্রিন্টিং, প্যাকেজিং ও পাবলিকেশন',
    summaryEn:
      'ColorLab Printers serves businesses, educational institutions, publishers, and organizations across Cumilla and Bangladesh with offset press printing, digital printing, custom boxes, books, magazines, banners, and promotional print materials.',
    summaryBn:
      'ব্যবসা প্রতিষ্ঠান, শিক্ষা প্রতিষ্ঠান ও প্রকাশকদের জন্য কালারল্যাব প্রিন্টার্স অফসেট, ডিজিটাল প্রিন্টিং, কাস্টম প্যাকেজিং বক্স, বই, ম্যাগাজিন ও ব্যানার প্রিন্টিং সেবা দেয়।',
    focusKeywordEn: 'commercial printing Cumilla',
    focusKeywordBn: 'কুমিল্লায় প্রিন্টিং প্রেস',
    breadcrumbLabelEn: 'Home',
    breadcrumbLabelBn: 'হোম',
  },
  {
    entityType: 'page',
    entityKey: 'products',
    path: '/products',
    schemaType: 'CollectionPage',
    includeInSitemap: true,
    priority: '0.9',
    changefreq: 'weekly',
    titleEn: 'Printing Products Catalogue | ColorLab Printers',
    titleBn: 'প্রিন্টিং পণ্যের তালিকা | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Browse commercial print products including business cards, brochures, flyers, books, packaging boxes, stickers, banners, and corporate stationery.',
    descriptionBn:
      'বিজনেস কার্ড, ব্রোশিওর, ফ্লায়ার, বই, প্যাকেজিং বক্স, স্টিকার, ব্যানার ও কর্পোরেট স্টেশনারিসহ সকল প্রিন্টিং পণ্য দেখুন।',
    headingEn: 'Printing Products Catalogue',
    headingBn: 'প্রিন্টিং পণ্যের তালিকা',
    summaryEn:
      'Explore configurable printing products produced in Cumilla with paper weight, size, lamination, binding, and finishing options tailored to your quantity and deadline.',
    summaryBn:
      'কাগজের মান, সাইজ, ল্যামিনেশন, বাইন্ডিং ও ফিনিশিং অপশনসহ কুমিল্লায় প্রস্তুতকৃত প্রিন্টিং পণ্যের সম্পূর্ণ তালিকা।',
    focusKeywordEn: 'printing products Bangladesh',
    focusKeywordBn: 'প্রিন্টিং পণ্য তালিকা',
    breadcrumbLabelEn: 'Products',
    breadcrumbLabelBn: 'পণ্যসমূহ',
  },
  {
    entityType: 'page',
    entityKey: 'categories',
    path: '/categories',
    schemaType: 'CollectionPage',
    includeInSitemap: true,
    priority: '0.8',
    changefreq: 'weekly',
    titleEn: 'Printing Categories | ColorLab Printers',
    titleBn: 'প্রিন্টিং ক্যাটাগরি | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Explore ColorLab Printers categories covering offset printing, digital printing, wide-format signage, packaging boxes, publications, and corporate gifts.',
    descriptionBn:
      'অফসেট, ডিজিটাল, ওয়াইড-ফরম্যাট সাইনেজ, প্যাকেজিং বক্স, পাবলিকেশন ও কর্পোরেট গিফট প্রিন্টিংয়ের ক্যাটাগরি দেখুন।',
    headingEn: 'Printing Categories',
    headingBn: 'প্রিন্টিং ক্যাটাগরি',
    summaryEn:
      'Find the right print category for marketing collateral, retail packaging, academic publications, event signage, and branded office stationery.',
    summaryBn:
      'মার্কেটিং উপকরণ, প্যাকেজিং, শিক্ষাগত প্রকাশনা, ইভেন্ট সাইনেজ ও অফিস স্টেশনারির জন্য উপযুক্ত ক্যাটাগরি নির্বাচন করুন।',
    focusKeywordEn: 'printing categories',
    focusKeywordBn: 'প্রিন্টিং ক্যাটাগরি',
    breadcrumbLabelEn: 'Categories',
    breadcrumbLabelBn: 'ক্যাটাগরি',
  },
  {
    entityType: 'service',
    entityKey: 'services',
    path: '/services',
    schemaType: 'Service',
    includeInSitemap: true,
    priority: '0.9',
    changefreq: 'monthly',
    titleEn: 'Commercial Printing Services in Cumilla | ColorLab Printers',
    titleBn: 'কুমিল্লায় বাণিজ্যিক প্রিন্টিং সেবা | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Full-service offset printing, digital printing, wide-format banners, custom packaging, book binding, prepress design review, and finishing services in Cumilla.',
    descriptionBn:
      'কুমিল্লায় অফসেট প্রিন্টিং, ডিজিটাল প্রিন্টিং, ওয়াইড-ফরম্যাট ব্যানার, কাস্টম প্যাকেজিং, বই বাইন্ডিং ও প্রি-প্রেস ডিজাইন রিভিউ সেবা।',
    headingEn: 'Commercial Printing Services',
    headingBn: 'বাণিজ্যিক প্রিন্টিং সেবা',
    summaryEn:
      'Dedicated print production covering prepress proofing, color-calibrated offset and digital runs, die-cutting, lamination, UV coating, foil stamping, and dependable delivery.',
    summaryBn:
      'প্রি-প্রেস প্রুফিং, কালার-ক্যালিব্রেটেড অফসেট ও ডিজিটাল প্রিন্টিং, ডাই-কাটিং, ল্যামিনেশন, ইউভি কোটিং ও নির্ভরযোগ্য ডেলিভারি সেবা।',
    focusKeywordEn: 'printing services Cumilla',
    focusKeywordBn: 'প্রিন্টিং সেবা কুমিল্লা',
    breadcrumbLabelEn: 'Services',
    breadcrumbLabelBn: 'সেবাসমূহ',
  },
  {
    entityType: 'service',
    entityKey: 'custom-printing',
    path: '/custom-printing',
    schemaType: 'Service',
    includeInSitemap: true,
    priority: '0.8',
    changefreq: 'monthly',
    titleEn: 'Custom Printing Solutions in Cumilla | ColorLab Printers',
    titleBn: 'কাস্টম প্রিন্টিং সমাধান | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Order bespoke packaging boxes, branded stationery, event kits, labels, and special-finish print jobs tailored to your exact specifications.',
    descriptionBn:
      'আপনার নির্দিষ্ট মাপ ও ডিজাইন অনুযায়ী কাস্টম প্যাকেজিং বক্স, ব্র্যান্ডেড স্টেশনারি, ইভেন্ট কিট ও লেবেল প্রিন্টিং অর্ডার করুন।',
    headingEn: 'Custom Printing Solutions',
    headingBn: 'কাস্টম প্রিন্টিং সমাধান',
    summaryEn:
      'Collaborate with our prepress and production team for custom dimensions, specialty paper stocks, Pantone-matched ink runs, and protective packaging.',
    summaryBn:
      'কাস্টম সাইজ, বিশেষ কাগজ ও নিখুঁত ফিনিশিংয়ের জন্য আমাদের প্রি-প্রেস ও প্রোডাকশন টিমের সাথে কাজ করুন।',
    focusKeywordEn: 'custom printing Cumilla',
    focusKeywordBn: 'কাস্টম প্রিন্টিং',
    breadcrumbLabelEn: 'Custom Printing',
    breadcrumbLabelBn: 'কাস্টম প্রিন্টিং',
  },
  {
    entityType: 'page',
    entityKey: 'how-it-works',
    path: '/how-it-works',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.7',
    changefreq: 'monthly',
    titleEn: 'How Printing Orders Work | ColorLab Printers',
    titleBn: 'অর্ডার প্রক্রিয়া কীভাবে কাজ করে | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Step-by-step guide to requesting a quote, uploading artwork, approving digital proofs, print production, quality inspection, and delivery.',
    descriptionBn:
      'কোটেশন অনুরোধ, আর্টওয়ার্ক আপলোড, প্রুফ অনুমোদন, প্রোডাকশন, কোয়ালিটি চেক ও ডেলিভারির ধাপে ধাপে নির্দেশিকা।',
    headingEn: 'How Our Printing Process Works',
    headingBn: 'আমাদের প্রিন্টিং প্রক্রিয়া',
    summaryEn:
      'Submit your specifications, upload print-ready artwork or request design support, approve your proof, monitor production, and receive inspected prints.',
    summaryBn:
      'স্পেসিফিকেশন জমা দিন, আর্টওয়ার্ক আপলোড করুন, প্রুফ অনুমোদন করুন, প্রোডাকশন অগ্রগতি দেখুন এবং ডেলিভারি গ্রহণ করুন।',
    focusKeywordEn: 'print order process',
    focusKeywordBn: 'প্রিন্ট অর্ডার প্রক্রিয়া',
    breadcrumbLabelEn: 'How It Works',
    breadcrumbLabelBn: 'কীভাবে কাজ করে',
  },
  {
    entityType: 'page',
    entityKey: 'request-quote',
    path: '/request-quote',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.8',
    changefreq: 'monthly',
    titleEn: 'Request a Custom Printing Quote | ColorLab Printers',
    titleBn: 'কাস্টম প্রিন্টিং কোটেশন নিন | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Share your print size, paper stock, quantity, finishing, and delivery timeline to receive a detailed custom printing quotation from ColorLab Printers.',
    descriptionBn:
      'সাইজ, কাগজ, পরিমাণ, ফিনিশিং ও সময়সীমা জানিয়ে কালারল্যাব প্রিন্টার্স থেকে বিস্তারিত প্রিন্টিং কোটেশন নিন।',
    headingEn: 'Request a Custom Printing Quote',
    headingBn: 'কাস্টম প্রিন্টিং কোটেশন অনুরোধ',
    summaryEn:
      'Fast, accurate print estimates for bulk commercial runs, custom packaging, books, corporate branding kits, and wide-format signage.',
    summaryBn:
      'বড় পরিসরের বাণিজ্যিক প্রিন্ট, কাস্টম প্যাকেজিং, বই ও কর্পোরেট ব্র্যান্ডিংয়ের জন্য নির্ভরযোগ্য মূল্য অনুমান পান।',
    focusKeywordEn: 'printing quote Cumilla',
    focusKeywordBn: 'প্রিন্টিং কোটেশন',
    breadcrumbLabelEn: 'Request Quote',
    breadcrumbLabelBn: 'কোটেশন অনুরোধ',
  },
  {
    entityType: 'page',
    entityKey: 'about',
    path: '/about',
    schemaType: 'AboutPage',
    includeInSitemap: true,
    priority: '0.7',
    changefreq: 'monthly',
    titleEn: 'About ColorLab Printers | Cumilla Printing Press',
    titleBn: 'আমাদের সম্পর্কে | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Learn about ColorLab Printers, a commercial printing press located at Laksam Bypass, Cumilla, Bangladesh serving brands, schools, and publishers.',
    descriptionBn:
      'কুমিল্লার লাকসাম বাইপাসে অবস্থিত বাণিজ্যিক প্রিন্টিং প্রেস কালারল্যাব প্রিন্টার্স সম্পর্কে বিস্তারিত জানুন।',
    headingEn: 'About ColorLab Printers',
    headingBn: 'কালারল্যাব প্রিন্টার্স সম্পর্কে',
    summaryEn:
      'Based at Laksam Bypass in Cumilla, ColorLab Printers delivers consistent print quality, transparent pricing, and dependable delivery workflows for commercial and institutional clients.',
    summaryBn:
      'কুমিল্লার লাকসাম বাইপাসে অবস্থিত কালারল্যাব প্রিন্টার্স মানসম্মত প্রিন্টিং, স্বচ্ছ মূল্য এবং নির্ভরযোগ্য ডেলিভারি নিশ্চিত করে।',
    focusKeywordEn: 'ColorLab Printers Cumilla',
    focusKeywordBn: 'কালারল্যাব প্রিন্টার্স কুমিল্লা',
    breadcrumbLabelEn: 'About',
    breadcrumbLabelBn: 'আমাদের সম্পর্কে',
  },
  {
    entityType: 'page',
    entityKey: 'contact',
    path: '/contact',
    schemaType: 'ContactPage',
    includeInSitemap: true,
    priority: '0.8',
    changefreq: 'monthly',
    titleEn: 'Contact ColorLab Printers | Laksam Bypass, Cumilla',
    titleBn: 'যোগাযোগ করুন | কালারল্যাব প্রিন্টার্স, কুমিল্লা',
    descriptionEn:
      'Reach ColorLab Printers at Laksam Bypass, Cumilla, Bangladesh. Call 01575820538 for printing quotes, order support, and commercial press inquiries.',
    descriptionBn:
      'লাকসাম বাইপাস, কুমিল্লায় কালারল্যাব প্রিন্টার্সের সাথে যোগাযোগ করুন। প্রিন্টিং কোটেশন ও সহায়তার জন্য কল করুন 01575820538।',
    headingEn: 'Contact ColorLab Printers',
    headingBn: 'যোগাযোগ করুন',
    summaryEn:
      'Visit or call our Cumilla print production office at Laksam Bypass (01575820538) for commercial print consultations, bulk quotations, and artwork assistance.',
    summaryBn:
      'প্রিন্টিং পরামর্শ, বাল্ক কোটেশন ও আর্টওয়ার্ক সহায়তার জন্য লাকসাম বাইপাস, কুমিল্লা অফিসে যোগাযোগ করুন (01575820538)।',
    focusKeywordEn: 'ColorLab Printers contact',
    focusKeywordBn: 'কালারল্যাব প্রিন্টার্স যোগাযোগ',
    breadcrumbLabelEn: 'Contact',
    breadcrumbLabelBn: 'যোগাযোগ',
  },
  {
    entityType: 'page',
    entityKey: 'faq',
    path: '/faq',
    schemaType: 'FAQPage',
    includeInSitemap: true,
    priority: '0.6',
    changefreq: 'monthly',
    titleEn: 'Frequently Asked Questions | ColorLab Printers',
    titleBn: 'সাধারণ জিজ্ঞাসা (FAQ) | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Answers to common questions about artwork formats, bleed setup, turnaround times, payments, delivery across Bangladesh, and print quality control.',
    descriptionBn:
      'আর্টওয়ার্ক ফরম্যাট, ব্লিড সেটআপ, ডেলিভারি সময়, পেমেন্ট এবং কোয়ালিটি কন্ট্রোল সম্পর্কিত সাধারণ প্রশ্নের উত্তর।',
    headingEn: 'Frequently Asked Questions',
    headingBn: 'সাধারণ জিজ্ঞাসা',
    summaryEn:
      'Review helpful guidance covering CMYK artwork preparation, proof approvals, custom packaging quantities, payment verification, and courier shipping.',
    summaryBn:
      'CMYK আর্টওয়ার্ক প্রস্তুতি, প্রুফ অনুমোদন, কাস্টম প্যাকেজিং পরিমাণ, পেমেন্ট যাচাই ও কুরিয়ার ডেলিভারি সম্পর্কে প্রয়োজনীয় তথ্য।',
    focusKeywordEn: 'printing FAQ Bangladesh',
    focusKeywordBn: 'প্রিন্টিং প্রশ্নোত্তর',
    breadcrumbLabelEn: 'FAQ',
    breadcrumbLabelBn: 'প্রশ্নোত্তর',
  },
  {
    entityType: 'page',
    entityKey: 'help',
    path: '/help',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.5',
    changefreq: 'monthly',
    titleEn: 'Help & Support | ColorLab Printers',
    titleBn: 'সাহায্য ও সহায়তা | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Customer support resources for ColorLab Printers orders, artwork uploads, proof approvals, invoices, and shipment tracking.',
    descriptionBn:
      'অর্ডার, আর্টওয়ার্ক আপলোড, প্রুফ অনুমোদন, ইনভয়েস ও ডেলিভারি ট্র্যাকিংয়ের জন্য গ্রাহক সহায়তা।',
    headingEn: 'Help & Customer Support',
    headingBn: 'সাহায্য ও গ্রাহক সহায়তা',
    summaryEn:
      'Find support channels, order tracking tools, and file preparation tips from our Cumilla customer service desk.',
    summaryBn:
      'আমাদের কুমিল্লা কাস্টমার সার্ভিস ডেস্ক থেকে সহায়তা, অর্ডার ট্র্যাকিং ও ফাইল প্রস্তুতির নির্দেশনা পান।',
    focusKeywordEn: 'ColorLab support',
    focusKeywordBn: 'কালারল্যাব সহায়তা',
    breadcrumbLabelEn: 'Help',
    breadcrumbLabelBn: 'সহায়তা',
  },
  {
    entityType: 'page',
    entityKey: 'track-order',
    path: '/track-order',
    schemaType: 'WebPage',
    includeInSitemap: false,
    priority: '0.4',
    changefreq: 'monthly',
    titleEn: 'Track Your Print Order | ColorLab Printers',
    titleBn: 'অর্ডার ট্র্যাক করুন | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Track your ColorLab Printers order status and courier shipment progress using your tracking reference.',
    descriptionBn:
      'ট্র্যাকিং নম্বর ব্যবহার করে আপনার অর্ডার ও কুরিয়ার ডেলিভারির বর্তমান অবস্থা জানুন।',
    headingEn: 'Track Your Order',
    headingBn: 'অর্ডার ট্র্যাক করুন',
    summaryEn:
      'Check live production milestones and courier delivery status for confirmed ColorLab Printers orders.',
    summaryBn:
      'নিশ্চিতকৃত অর্ডারের প্রোডাকশন অগ্রগতি ও ডেলিভারির অবস্থা দেখুন।',
    focusKeywordEn: 'track print order',
    focusKeywordBn: 'অর্ডার ট্র্যাকিং',
    breadcrumbLabelEn: 'Track Order',
    breadcrumbLabelBn: 'অর্ডার ট্র্যাক',
  },
  {
    entityType: 'page',
    entityKey: 'delivery-information',
    path: '/delivery-information',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.5',
    changefreq: 'monthly',
    titleEn: 'Delivery Information | ColorLab Printers',
    titleBn: 'ডেলিভারি তথ্য | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Local pickup in Cumilla, courier shipping policies, packaging standards, and delivery zones served by ColorLab Printers.',
    descriptionBn:
      'কুমিল্লায় লোকাল পিকআপ, কুরিয়ার ডেলিভারি নীতি, প্যাকেজিং মান ও ডেলিভারি জোন সম্পর্কিত তথ্য।',
    headingEn: 'Delivery Information',
    headingBn: 'ডেলিভারি তথ্য',
    summaryEn:
      'Details about pickup at Laksam Bypass, Cumilla, district courier dispatches, protective print packaging, and cash-on-delivery policies.',
    summaryBn:
      'লাকসাম বাইপাস, কুমিল্লা থেকে পিকআপ, জেলা পর্যায়ে কুরিয়ার ডেলিভারি ও প্যাকেজিং নীতিমালা।',
    focusKeywordEn: 'printing delivery Bangladesh',
    focusKeywordBn: 'প্রিন্টিং ডেলিভারি তথ্য',
    breadcrumbLabelEn: 'Delivery Information',
    breadcrumbLabelBn: 'ডেলিভারি তথ্য',
  },
  {
    entityType: 'page',
    entityKey: 'artwork-guidelines',
    path: '/artwork-guidelines',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.6',
    changefreq: 'monthly',
    titleEn: 'Artwork & Prepress Guidelines | ColorLab Printers',
    titleBn: 'আর্টওয়ার্ক ও প্রি-প্রেস নির্দেশিকা | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Prepare print-ready files with CMYK color profiles, 300 DPI resolution, bleed, safe margins, and outlined fonts for crisp printing.',
    descriptionBn:
      'নিখুঁত প্রিন্টিংয়ের জন্য CMYK কালার, ৩০০ DPI রেজোলিউশন, ব্লিড, সেফ মার্জিন ও ফন্ট আউটলাইন নির্দেশিকা।',
    headingEn: 'Artwork & Prepress Guidelines',
    headingBn: 'আর্টওয়ার্ক ও প্রি-প্রেস নির্দেশিকা',
    summaryEn:
      'Follow our prepress checklist for PDF/AI/PSD files, bleed allowance, color conversion, and Bengali font embedding before uploading.',
    summaryBn:
      'আপলোডের আগে PDF/AI/PSD ফাইল, ব্লিড, কালার মোড ও বাংলা ফন্ট কনভার্ট করার প্রয়োজনীয় চেকলিস্ট।',
    focusKeywordEn: 'print artwork guidelines',
    focusKeywordBn: 'আর্টওয়ার্ক নির্দেশিকা',
    breadcrumbLabelEn: 'Artwork Guidelines',
    breadcrumbLabelBn: 'আর্টওয়ার্ক নির্দেশিকা',
  },
  {
    entityType: 'page',
    entityKey: 'cancellation-refund-policy',
    path: '/cancellation-refund-policy',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.3',
    changefreq: 'monthly',
    titleEn: 'Cancellation & Refund Policy | ColorLab Printers',
    titleBn: 'বাতিলকরণ ও রিফান্ড নীতি | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Policies covering custom print order cancellations before press production, reprint reviews, and approved refund procedures.',
    descriptionBn:
      'প্রোডাকশন শুরুর আগে অর্ডার বাতিল, রিপ্রিন্ট পর্যালোচনা ও রিফান্ড প্রক্রিয়া সম্পর্কিত নীতিমালা।',
    headingEn: 'Cancellation & Refund Policy',
    headingBn: 'বাতিলকরণ ও রিফান্ড নীতি',
    summaryEn:
      'Clear terms regarding cancellation windows prior to proof approval and press setup, plus quality-defect resolution.',
    summaryBn:
      'প্রুফ অনুমোদনের আগে অর্ডার বাতিল এবং মানগত ত্রুটির সমাধান সম্পর্কিত শর্তাবলি।',
    focusKeywordEn: 'refund policy ColorLab Printers',
    focusKeywordBn: 'রিফান্ড নীতি',
    breadcrumbLabelEn: 'Refund Policy',
    breadcrumbLabelBn: 'রিফান্ড নীতি',
  },
  {
    entityType: 'page',
    entityKey: 'privacy',
    path: '/privacy',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.3',
    changefreq: 'monthly',
    titleEn: 'Privacy Policy | ColorLab Printers',
    titleBn: 'গোপনীয়তা নীতি | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'How ColorLab Printers collects, protects, and handles customer contact details, order records, and uploaded artwork files.',
    descriptionBn:
      'গ্রাহকের তথ্য, অর্ডার রেকর্ড ও আপলোডকৃত আর্টওয়ার্ক ফাইল কীভাবে সুরক্ষিত রাখা হয়।',
    headingEn: 'Privacy Policy',
    headingBn: 'গোপনীয়তা নীতি',
    summaryEn:
      'Our commitment to safeguarding customer account data, delivery information, and private design artwork.',
    summaryBn:
      'গ্রাহকের ব্যক্তিগত তথ্য, ডেলিভারি ঠিকানা ও প্রাইভেট আর্টওয়ার্কের নিরাপত্তা সংক্রান্ত প্রতিশ্রুতি।',
    focusKeywordEn: 'ColorLab Printers privacy policy',
    focusKeywordBn: 'গোপনীয়তা নীতি',
    breadcrumbLabelEn: 'Privacy Policy',
    breadcrumbLabelBn: 'গোপনীয়তা নীতি',
  },
  {
    entityType: 'page',
    entityKey: 'terms',
    path: '/terms',
    schemaType: 'WebPage',
    includeInSitemap: true,
    priority: '0.3',
    changefreq: 'monthly',
    titleEn: 'Terms & Conditions | ColorLab Printers',
    titleBn: 'শর্তাবলি | কালারল্যাব প্রিন্টার্স',
    descriptionEn:
      'Commercial printing order terms, proof approval responsibilities, payment conditions, and delivery policies for ColorLab Printers.',
    descriptionBn:
      'অর্ডার, প্রুফ অনুমোদন, পেমেন্ট এবং ডেলিভারি সম্পর্কিত বাণিজ্যিক প্রিন্টিং শর্তাবলি।',
    headingEn: 'Terms & Conditions',
    headingBn: 'শর্তাবলি',
    summaryEn:
      'General terms governing commercial printing orders, artwork licensing, proof approvals, and service delivery.',
    summaryBn:
      'বাণিজ্যিক প্রিন্টিং অর্ডার, আর্টওয়ার্ক, প্রুফ অনুমোদন ও সেবা প্রদানের সাধারণ শর্তাবলি।',
    focusKeywordEn: 'ColorLab Printers terms',
    focusKeywordBn: 'শর্তাবলি',
    breadcrumbLabelEn: 'Terms & Conditions',
    breadcrumbLabelBn: 'শর্তাবলি',
  },
];

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Safely serializes JSON-LD so user-supplied values can never break out of <script> tags.
 */
export function serializeJsonLdSafe(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export function normalizePathname(rawPath: string): string {
  const withoutQuery = rawPath.split('?')[0].split('#')[0].trim();
  if (!withoutQuery || withoutQuery === '/') return '/';
  const collapsed = withoutQuery.replace(/\/+/g, '/');
  const prefixed = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  return prefixed.length > 1 && prefixed.endsWith('/') ? prefixed.slice(0, -1) : prefixed;
}

export function parseLocalePath(rawPath: string): {
  locale: SeoLocale;
  hasLocalePrefix: boolean;
  basePath: string;
} {
  const normalized = normalizePathname(rawPath);
  if (normalized === '/en' || normalized === '/bn') {
    return {
      locale: normalized === '/bn' ? 'bn' : 'en',
      hasLocalePrefix: true,
      basePath: '/',
    };
  }
  if (normalized.startsWith('/en/')) {
    return {
      locale: 'en',
      hasLocalePrefix: true,
      basePath: normalizePathname(normalized.slice(3)),
    };
  }
  if (normalized.startsWith('/bn/')) {
    return {
      locale: 'bn',
      hasLocalePrefix: true,
      basePath: normalizePathname(normalized.slice(3)),
    };
  }
  return {
    locale: 'en',
    hasLocalePrefix: false,
    basePath: normalized,
  };
}

export function buildLocalePath(basePath: string, locale: SeoLocale, prefixEn = false): string {
  const norm = normalizePathname(basePath);
  if (locale === 'bn') {
    return norm === '/' ? '/bn' : `/bn${norm}`;
  }
  if (prefixEn) {
    return norm === '/' ? '/en' : `/en${norm}`;
  }
  return norm;
}

export function isPrivatePath(rawPath: string): boolean {
  const { basePath } = parseLocalePath(rawPath);
  const lower = basePath.toLowerCase();
  return PRIVATE_PATH_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`));
}

export function sanitizeOrigin(rawOrigin?: string | null): string {
  if (!rawOrigin) return DEFAULT_CANONICAL_ORIGIN;
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_CANONICAL_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_CANONICAL_ORIGIN;
  }
}

export function resolveCanonicalUrl(params: {
  origin?: string | null;
  path: string;
  explicitCanonical?: string | null;
  queryString?: string;
}): string {
  const origin = sanitizeOrigin(params.origin);
  if (params.explicitCanonical) {
    const trimmed = params.explicitCanonical.trim();
    try {
      const parsed = new URL(trimmed.startsWith('/') ? `${origin}${trimmed}` : trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        // Strip tracking params from explicit canonical as well
        for (const key of [...parsed.searchParams.keys()]) {
          if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
            parsed.searchParams.delete(key);
          }
        }
        const normalizedPath = normalizePathname(parsed.pathname);
        const search = parsed.searchParams.toString();
        return `${parsed.origin}${normalizedPath}${search ? `?${search}` : ''}`;
      }
    } catch {
      // Fall through to generated canonical
    }
  }

  const normalizedPath = normalizePathname(params.path);
  let cleanSearch = '';
  if (params.queryString) {
    const sp = new URLSearchParams(params.queryString.replace(/^\?/, ''));
    for (const key of [...sp.keys()]) {
      const low = key.toLowerCase();
      if (TRACKING_QUERY_PARAMS.has(low) || !['page'].includes(low)) {
        sp.delete(key);
      }
    }
    if (sp.get('page') === '1') sp.delete('page');
    const s = sp.toString();
    cleanSearch = s ? `?${s}` : '';
  }

  return `${origin}${normalizedPath}${cleanSearch}`;
}

export interface HreflangLink {
  hreflang: 'en' | 'bn' | 'x-default';
  href: string;
}

export function buildHreflangLinks(origin: string, basePath: string): HreflangLink[] {
  const safeOrigin = sanitizeOrigin(origin);
  const norm = normalizePathname(basePath);
  const enUrl = `${safeOrigin}${buildLocalePath(norm, 'en', false)}`;
  const bnUrl = `${safeOrigin}${buildLocalePath(norm, 'bn', false)}`;
  return [
    { hreflang: 'en', href: enUrl },
    { hreflang: 'bn', href: bnUrl },
    { hreflang: 'x-default', href: enUrl },
  ];
}

const ALLOWED_TEMPLATE_VARS = new Set([
  'site_name',
  'page_title',
  'product_name',
  'category_name',
  'separator',
  'page_number',
  'location',
]);

export function renderSeoTemplate(
  template: string,
  variables: Partial<Record<string, string | number | null | undefined>>,
): string {
  const sep = String(variables.separator ?? '|').trim() || '|';
  let result = template.replace(/\{([a-z_]+)\}/gi, (_match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    if (!ALLOWED_TEMPLATE_VARS.has(key)) return '';
    if (key === 'separator') return sep;
    const val = variables[key];
    return val === null || val === undefined ? '' : String(val).trim();
  });

  // Clean up duplicate separators and leading/trailing separators
  const escapedSep = sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  result = result
    .replace(/\s+/g, ' ')
    .replace(new RegExp(`(?:\\s*${escapedSep}\\s*){2,}`, 'g'), ` ${sep} `)
    .replace(new RegExp(`^\\s*${escapedSep}\\s*|\\s*${escapedSep}\\s*$`, 'g'), '')
    .trim();

  return result;
}

export function validateSafeImageUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildOrganizationJsonLd(params: {
  origin: string;
  siteNameEn: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logoUrl?: string | null;
  sameAs?: string[];
  category?: string | null;
  areaServed?: string | null;
  lat?: string | null;
  lng?: string | null;
  openingHours?: string | null;
}): Record<string, unknown> {
  const origin = sanitizeOrigin(params.origin);
  const logo = validateSafeImageUrl(params.logoUrl);
  const sameAs = (params.sameAs ?? []).filter((u) => {
    try {
      const p = new URL(u);
      return p.protocol === 'https:' || p.protocol === 'http:';
    } catch {
      return false;
    }
  });

  const VALID_LOCAL_BUSINESS_TYPES = new Set([
    'LocalBusiness',
    'Store',
    'ProfessionalService',
    'Organization',
  ]);
  const requestedType = params.category?.trim() || 'LocalBusiness';
  const validLocalType = VALID_LOCAL_BUSINESS_TYPES.has(requestedType)
    ? requestedType
    : 'LocalBusiness';

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type':
      validLocalType === 'Organization' ? 'Organization' : ['Organization', validLocalType],
    '@id': `${origin}#organization`,
    name: params.siteNameEn || DEFAULT_SITE_NAME_EN,
    url: origin,
    address: {
      '@type': 'PostalAddress',
      streetAddress: params.address?.trim() || 'Laksam Bypass',
      addressLocality: 'Cumilla',
      addressCountry: 'BD',
    },
    areaServed: {
      '@type': 'Place',
      name: params.areaServed?.trim() || 'Cumilla, Bangladesh',
    },
  };

  if (params.phone?.trim()) schema.telephone = params.phone.trim();
  if (params.email?.trim()) schema.email = params.email.trim();
  if (logo) schema.logo = logo.startsWith('/') ? `${origin}${logo}` : logo;
  if (sameAs.length > 0) schema.sameAs = sameAs;

  // Only include geo coordinates if both are valid real numbers (never fabricated defaults)
  const latNum = params.lat?.trim() ? Number(params.lat.trim()) : Number.NaN;
  const lngNum = params.lng?.trim() ? Number(params.lng.trim()) : Number.NaN;
  if (
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180
  ) {
    schema.geo = {
      '@type': 'GeoCoordinates',
      latitude: latNum,
      longitude: lngNum,
    };
  }

  if (params.openingHours?.trim()) {
    schema.openingHours = params.openingHours.trim();
  }

  return schema;
}

export function buildWebSiteJsonLd(params: {
  origin: string;
  siteNameEn: string;
  altSiteName?: string | null;
}): Record<string, unknown> {
  const origin = sanitizeOrigin(params.origin);
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${origin}#website`,
    url: origin,
    name: params.siteNameEn || DEFAULT_SITE_NAME_EN,
    inLanguage: ['en', 'bn'],
    publisher: { '@id': `${origin}#organization` },
  };
  if (params.altSiteName?.trim()) {
    schema.alternateName = params.altSiteName.trim();
  }
  return schema;
}

export function buildBreadcrumbJsonLd(
  origin: string,
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  const safeOrigin = sanitizeOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${safeOrigin}${normalizePathname(item.path)}`,
    })),
  };
}

export function buildProductJsonLd(params: {
  origin: string;
  url: string;
  name: string;
  description: string;
  sku?: string | null;
  categoryName?: string | null;
  imageUrl?: string | null;
  priceBdt?: number | string | null;
  inStock?: boolean | null;
  brandName?: string;
}): Record<string, unknown> {
  const origin = sanitizeOrigin(params.origin);
  const image = validateSafeImageUrl(params.imageUrl);
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: params.name,
    description: params.description,
    url: params.url,
    brand: {
      '@type': 'Brand',
      name: params.brandName || DEFAULT_SITE_NAME_EN,
    },
  };

  if (params.sku?.trim()) schema.sku = params.sku.trim();
  if (params.categoryName?.trim()) schema.category = params.categoryName.trim();
  if (image) schema.image = image.startsWith('/') ? `${origin}${image}` : image;

  // Never emit fake, estimated, or zero-priced Offers for custom/quote-only print products
  const parsedPrice =
    params.priceBdt === null || params.priceBdt === undefined || params.priceBdt === ''
      ? Number.NaN
      : Number(params.priceBdt);
  if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
    schema.offers = {
      '@type': 'Offer',
      url: params.url,
      priceCurrency: 'BDT',
      price: parsedPrice.toFixed(2),
      availability:
        params.inStock === false
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/InStock',
      seller: { '@id': `${origin}#organization` },
    };
  }

  return schema;
}

export interface SeoFindingInput {
  severity: SeoSeverity;
  category: SeoAuditCategory;
  checkKey: string;
  urlPath?: string;
  messageEn: string;
  messageBn: string;
  recommendationEn?: string;
  recommendationBn?: string;
}

export interface SeoAnalysisResult {
  overallScore: number;
  contentScore: number;
  metadataScore: number;
  technicalScore: number;
  imageScore: number;
  schemaScore: number;
  wordCount: number;
  titleLength: number;
  descriptionLength: number;
  findings: SeoFindingInput[];
}

function countUnicodeWords(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/**
 * Transparent, Unicode-aware EN/BN SEO analyzer & weighted scoring engine.
 * Never applies English-only readability formulas to Bengali text.
 */
export function analyzeSeoDocument(input: {
  locale: SeoLocale;
  path: string;
  title?: string | null;
  metaDescription?: string | null;
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  robotsIndex?: SeoRobotsIndex;
  heading?: string | null;
  bodyText?: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  hasSchema?: boolean;
  hasHreflang?: boolean;
}): SeoAnalysisResult {
  const findings: SeoFindingInput[] = [];
  const title = (input.title ?? '').trim();
  const desc = (input.metaDescription ?? '').trim();
  const kw = (input.focusKeyword ?? '').trim().toLowerCase();
  const heading = (input.heading ?? '').trim();
  const body = (input.bodyText ?? '').trim();
  const titleLen = [...title].length;
  const descLen = [...desc].length;
  const wordCount = countUnicodeWords(`${heading} ${body}`);

  // Metadata score (0-100)
  let metadataScore = 100;
  if (!title) {
    metadataScore -= 45;
    findings.push({
      severity: 'critical',
      category: 'metadata',
      checkKey: 'missing_title',
      urlPath: input.path,
      messageEn: 'SEO title is missing.',
      messageBn: 'এসইও টাইটেল অনুপস্থিত।',
      recommendationEn: 'Add a unique descriptive title between 30 and 60 characters.',
      recommendationBn: '৩০ থেকে ৬০ অক্ষরের মধ্যে একটি অর্থবহ টাইটেল যুক্ত করুন।',
    });
  } else if (titleLen < 20) {
    metadataScore -= 15;
    findings.push({
      severity: 'warning',
      category: 'metadata',
      checkKey: 'title_too_short',
      urlPath: input.path,
      messageEn: `SEO title is short (${titleLen} chars).`,
      messageBn: `এসইও টাইটেলটি সংক্ষিপ্ত (${titleLen} অক্ষর)।`,
      recommendationEn: 'Expand the title toward 30–60 characters with clear service intent.',
      recommendationBn: 'টাইটেলটি ৩০–৬০ অক্ষরের কাছাকাছি বিস্তারিত করুন।',
    });
  } else if (titleLen > 68) {
    metadataScore -= 12;
    findings.push({
      severity: 'warning',
      category: 'metadata',
      checkKey: 'title_too_long',
      urlPath: input.path,
      messageEn: `SEO title may truncate in search results (${titleLen} chars).`,
      messageBn: `সার্চ ফলাফলে টাইটেল কেটে যেতে পারে (${titleLen} অক্ষর)।`,
      recommendationEn: 'Keep titles under 60–65 characters for clean snippet display.',
      recommendationBn: 'টাইটেল ৬০–৬৫ অক্ষরের মধ্যে রাখার চেষ্টা করুন।',
    });
  } else {
    findings.push({
      severity: 'passed',
      category: 'metadata',
      checkKey: 'title_length_ok',
      urlPath: input.path,
      messageEn: `SEO title length is well balanced (${titleLen} chars).`,
      messageBn: `এসইও টাইটেলের দৈর্ঘ্য সঠিক আছে (${titleLen} অক্ষর)।`,
    });
  }

  if (!desc) {
    metadataScore -= 40;
    findings.push({
      severity: 'critical',
      category: 'metadata',
      checkKey: 'missing_description',
      urlPath: input.path,
      messageEn: 'Meta description is missing.',
      messageBn: 'মেটা ডেসক্রিপশন অনুপস্থিত।',
      recommendationEn: 'Write a concise summary between 100 and 160 characters.',
      recommendationBn: '১০০ থেকে ১৬০ অক্ষরের মধ্যে একটি সংক্ষিপ্ত বিবরণ লিখুন।',
    });
  } else if (descLen < 70) {
    metadataScore -= 15;
    findings.push({
      severity: 'warning',
      category: 'metadata',
      checkKey: 'description_short',
      urlPath: input.path,
      messageEn: `Meta description is short (${descLen} chars).`,
      messageBn: `মেটা ডেসক্রিপশন সংক্ষিপ্ত (${descLen} অক্ষর)।`,
      recommendationEn: 'Aim for 110–160 characters describing value and location.',
      recommendationBn: '১১0–১৬০ অক্ষরের মধ্যে সেবা ও অবস্থানের বিবরণ দিন।',
    });
  } else if (descLen > 175) {
    metadataScore -= 10;
    findings.push({
      severity: 'warning',
      category: 'metadata',
      checkKey: 'description_long',
      urlPath: input.path,
      messageEn: `Meta description exceeds typical snippet length (${descLen} chars).`,
      messageBn: `মেটা ডেসক্রিপশন সাধারণ সীমার চেয়ে দীর্ঘ (${descLen} অক্ষর)।`,
      recommendationEn: 'Trim to around 155–160 characters so key messaging stays visible.',
      recommendationBn: '১৫৫–১৬০ অক্ষরের মধ্যে সংক্ষিপ্ত করুন।',
    });
  } else {
    findings.push({
      severity: 'passed',
      category: 'metadata',
      checkKey: 'description_length_ok',
      urlPath: input.path,
      messageEn: `Meta description length is optimal (${descLen} chars).`,
      messageBn: `মেটা ডেসক্রিপশনের দৈর্ঘ্য যথাযথ আছে (${descLen} অক্ষর)।`,
    });
  }

  // Content score (0-100, Unicode-aware for EN/BN)
  let contentScore = 100;
  if (!heading) {
    contentScore -= 25;
    findings.push({
      severity: 'warning',
      category: 'content',
      checkKey: 'missing_h1',
      urlPath: input.path,
      messageEn: 'Primary page heading (H1) is missing.',
      messageBn: 'প্রধান শিরোনাম (H1) অনুপস্থিত।',
      recommendationEn: 'Provide one clear H1 heading describing the page topic.',
      recommendationBn: 'পেজের মূল বিষয়বস্তু প্রকাশকারী একটি স্পষ্ট H1 যুক্ত করুন।',
    });
  }
  if (wordCount < 20) {
    contentScore -= 30;
    findings.push({
      severity: 'warning',
      category: 'content',
      checkKey: 'thin_content',
      urlPath: input.path,
      messageEn: `Low visible text content (${wordCount} words).`,
      messageBn: `দৃশ্যমান টেক্সট কন্টেন্ট কম (${wordCount} শব্দ)।`,
      recommendationEn: 'Add clear descriptive copy covering print specifications and use cases.',
      recommendationBn: 'প্রিন্টিং স্পেসিফিকেশন ও ব্যবহার সম্পর্কে আরও বিস্তারিত লিখুন।',
    });
  } else {
    findings.push({
      severity: 'passed',
      category: 'content',
      checkKey: 'content_present',
      urlPath: input.path,
      messageEn: `Page contains ${wordCount} words of crawlable summary content.`,
      messageBn: `পেজে ${wordCount} শব্দের পাঠযোগ্য কন্টেন্ট রয়েছে।`,
    });
  }

  if (kw) {
    const inTitle = title.toLowerCase().includes(kw);
    const inDesc = desc.toLowerCase().includes(kw);
    const inBody = `${heading} ${body}`.toLowerCase().includes(kw);
    if (!inTitle) {
      contentScore -= 12;
      findings.push({
        severity: 'recommendation',
        category: 'content',
        checkKey: 'keyword_not_in_title',
        urlPath: input.path,
        messageEn: 'Focus keyword does not appear in the SEO title.',
        messageBn: 'ফোকাস কিওয়ার্ডটি এসইও টাইটেলে নেই।',
        recommendationEn: 'Include the focus keyword naturally in the title if it reads smoothly.',
        recommendationBn: 'স্বাভাবিকভাবে মানানসই হলে টাইটেলে ফোকাস কিওয়ার্ডটি যুক্ত করুন।',
      });
    }
    if (!inDesc && !inBody) {
      contentScore -= 12;
      findings.push({
        severity: 'recommendation',
        category: 'content',
        checkKey: 'keyword_not_in_copy',
        urlPath: input.path,
        messageEn: 'Focus keyword is missing from both meta description and page summary.',
        messageBn: 'ফোকাস কিওয়ার্ডটি ডেসক্রিপশন ও মূল কন্টেন্টে নেই।',
      });
    }
  } else {
    contentScore -= 8;
    findings.push({
      severity: 'recommendation',
      category: 'content',
      checkKey: 'no_focus_keyword',
      urlPath: input.path,
      messageEn: 'No focus keyword assigned for guidance checks.',
      messageBn: 'কোনো ফোকাস কিওয়ার্ড নির্ধারিত নেই।',
    });
  }

  // Technical score
  let technicalScore = 100;
  if (!input.canonicalUrl?.trim()) {
    technicalScore -= 30;
    findings.push({
      severity: 'critical',
      category: 'technical',
      checkKey: 'missing_canonical',
      urlPath: input.path,
      messageEn: 'Canonical URL is missing.',
      messageBn: 'ক্যানোনিকাল ইউআরএল অনুপস্থিত।',
    });
  } else {
    findings.push({
      severity: 'passed',
      category: 'technical',
      checkKey: 'canonical_ok',
      urlPath: input.path,
      messageEn: 'Canonical URL is configured.',
      messageBn: 'ক্যানোনিকাল ইউআরএল সেট করা আছে।',
    });
  }

  if (input.robotsIndex === 'noindex' && !isPrivatePath(input.path)) {
    technicalScore -= 35;
    findings.push({
      severity: 'warning',
      category: 'technical',
      checkKey: 'public_page_noindex',
      urlPath: input.path,
      messageEn: 'This public page is marked noindex and will be excluded from search results.',
      messageBn: 'এই পাবলিক পেজটি noindex হিসেবে চিহ্নিত আছে।',
    });
  }

  if (input.hasHreflang) {
    findings.push({
      severity: 'passed',
      category: 'hreflang',
      checkKey: 'hreflang_ok',
      urlPath: input.path,
      messageEn: 'Reciprocal EN/BN hreflang links are present.',
      messageBn: 'EN/BN hreflang লিংক সক্রিয় আছে।',
    });
  } else {
    technicalScore -= 15;
    findings.push({
      severity: 'warning',
      category: 'hreflang',
      checkKey: 'missing_hreflang',
      urlPath: input.path,
      messageEn: 'Bilingual hreflang links are missing.',
      messageBn: 'দ্বিভাষিক hreflang লিংক অনুপস্থিত।',
    });
  }

  // Image score
  let imageScore = 100;
  if (!input.imageUrl?.trim()) {
    imageScore -= 25;
    findings.push({
      severity: 'recommendation',
      category: 'image',
      checkKey: 'missing_og_image',
      urlPath: input.path,
      messageEn: 'No social preview / OpenGraph image is configured.',
      messageBn: 'সোশ্যাল প্রিভিউ / OpenGraph ছবি সেট করা নেই।',
      recommendationEn: 'Assign a crisp 1200×630 image for richer link previews.',
      recommendationBn: 'ভালো সোশ্যাল প্রিভিউয়ের জন্য ১২০০×৬৩০ মাপের ছবি যুক্ত করুন।',
    });
  } else if (!input.imageAlt?.trim()) {
    imageScore -= 35;
    findings.push({
      severity: 'warning',
      category: 'image',
      checkKey: 'missing_image_alt',
      urlPath: input.path,
      messageEn: 'Image alt text is missing.',
      messageBn: 'ছবির alt টেক্সট অনুপস্থিত।',
      recommendationEn: 'Add concise descriptive alt text explaining what the image shows.',
      recommendationBn: 'ছবিটির বিষয়বস্তু বুঝিয়ে সংক্ষিপ্ত alt টেক্সট দিন।',
    });
  } else {
    findings.push({
      severity: 'passed',
      category: 'image',
      checkKey: 'image_alt_ok',
      urlPath: input.path,
      messageEn: 'Image and descriptive alt text are configured.',
      messageBn: 'ছবি ও alt টেক্সট সঠিকভাবে যুক্ত আছে।',
    });
  }

  // Schema score
  let schemaScore = input.hasSchema ? 100 : 50;
  if (input.hasSchema) {
    findings.push({
      severity: 'passed',
      category: 'schema',
      checkKey: 'schema_ok',
      urlPath: input.path,
      messageEn: 'Valid JSON-LD structured data is enabled.',
      messageBn: 'বৈধ JSON-LD স্ট্রাকচার্ড ডেটা সক্রিয় আছে।',
    });
  } else {
    findings.push({
      severity: 'warning',
      category: 'schema',
      checkKey: 'missing_schema',
      urlPath: input.path,
      messageEn: 'No structured data schema is attached.',
      messageBn: 'কোনো স্ট্রাকচার্ড ডেটা স্কিমা যুক্ত নেই।',
    });
  }

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const m = clamp(metadataScore);
  const c = clamp(contentScore);
  const t = clamp(technicalScore);
  const i = clamp(imageScore);
  const s = clamp(schemaScore);
  const overallScore = clamp(m * 0.3 + c * 0.25 + t * 0.25 + i * 0.1 + s * 0.1);

  return {
    overallScore,
    contentScore: c,
    metadataScore: m,
    technicalScore: t,
    imageScore: i,
    schemaScore: s,
    wordCount,
    titleLength: titleLen,
    descriptionLength: descLen,
    findings,
  };
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string | null;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

export function buildSitemapIndexXml(sitemaps: Array<{ loc: string; lastmod?: string | null }>): string {
  const rows = sitemaps
    .map((s) => {
      const mod = s.lastmod ? `<lastmod>${escapeXml(s.lastmod)}</lastmod>` : '';
      return `  <sitemap><loc>${escapeXml(s.loc)}</loc>${mod}</sitemap>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</sitemapindex>\n`;
}

export function buildUrlSetSitemapXml(entries: SitemapUrlEntry[]): string {
  const seen = new Set<string>();
  const rows: string[] = [];
  for (const entry of entries) {
    if (!entry.loc || seen.has(entry.loc)) continue;
    try {
      const parsed = new URL(entry.loc);
      if (isPrivatePath(parsed.pathname)) continue;
    } catch {
      continue;
    }
    seen.add(entry.loc);
    const mod = entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '';
    const freq = entry.changefreq ? `<changefreq>${entry.changefreq}</changefreq>` : '';
    const prio = entry.priority ? `<priority>${escapeXml(entry.priority)}</priority>` : '';
    rows.push(`  <url><loc>${escapeXml(entry.loc)}</loc>${mod}${freq}${prio}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}

export function validateRobotsCustomDirectives(raw: string): {
  valid: boolean;
  sanitized: string;
  blocksAllCrawling: boolean;
  warnings: string[];
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const warnings: string[] = [];
  const safeLines: string[] = [];
  let blocksAllCrawling = false;

  const allowedLinePattern = /^(User-agent|Disallow|Allow|Crawl-delay|Sitemap)\s*:\s*.+$/i;
  for (const line of lines) {
    if (line.startsWith('#')) {
      safeLines.push(line.slice(0, 160));
      continue;
    }
    if (!allowedLinePattern.test(line)) {
      warnings.push(`Skipped unrecognized directive: "${line.slice(0, 60)}"`);
      continue;
    }
    if (/^Disallow\s*:\s*\/\s*$/i.test(line)) {
      blocksAllCrawling = true;
    }
    safeLines.push(line.slice(0, 200));
  }

  return {
    valid: true,
    sanitized: safeLines.join('\n'),
    blocksAllCrawling,
    warnings,
  };
}

export function buildRobotsTxt(params: {
  origin: string;
  sitemapEnabled?: boolean;
  customDirectives?: string | null;
}): string {
  const origin = sanitizeOrigin(params.origin);
  const baseLines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /clp-admin',
    'Disallow: /my-account',
    'Disallow: /customer',
    'Disallow: /install',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /verify-email',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
  ];

  const custom = params.customDirectives ? validateRobotsCustomDirectives(params.customDirectives) : null;
  if (custom?.sanitized) {
    baseLines.push('', '# Approved custom directives', custom.sanitized);
  }
  if (params.sitemapEnabled !== false) {
    baseLines.push('', `Sitemap: ${origin}/sitemap.xml`);
  }
  return `${baseLines.join('\n')}\n`;
}

export function validateRedirectEntry(params: {
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
}): { valid: boolean; sourcePath: string; destinationPath: string; error?: string } {
  if (params.statusCode !== 301 && params.statusCode !== 302) {
    return {
      valid: false,
      sourcePath: '',
      destinationPath: '',
      error: 'Only 301 and 302 redirect status codes are supported.',
    };
  }

  const rawSrc = params.sourcePath.trim();
  const rawDst = params.destinationPath.trim();

  if (!rawSrc.startsWith('/') || rawSrc.startsWith('//')) {
    return {
      valid: false,
      sourcePath: '',
      destinationPath: '',
      error: 'Source path must be an internal path starting with a single /.',
    };
  }

  // Strictly block open redirects (external schemes, protocol-relative URLs, backslashes)
  if (!rawDst.startsWith('/') || rawDst.startsWith('//') || rawDst.includes('\\')) {
    return {
      valid: false,
      sourcePath: '',
      destinationPath: '',
      error: 'Destination path must be a safe internal path starting with /.',
    };
  }

  const src = normalizePathname(rawSrc);
  const dst = normalizePathname(rawDst);

  if (src === dst) {
    return {
      valid: false,
      sourcePath: src,
      destinationPath: dst,
      error: 'Source and destination cannot be identical.',
    };
  }

  for (const prefix of REDIRECT_PROTECTED_PREFIXES) {
    if (src === prefix || src.startsWith(`${prefix}/`)) {
      return {
        valid: false,
        sourcePath: src,
        destinationPath: dst,
        error: `Protected path "${prefix}" cannot be intercepted by redirects.`,
      };
    }
  }

  return { valid: true, sourcePath: src, destinationPath: dst };
}

export function detectRedirectCycleOrChain(
  existing: Array<{ sourcePath: string; destinationPath: string; isActive?: boolean }>,
  candidate: { sourcePath: string; destinationPath: string },
): { hasCycle: boolean; chainWarning: string | null } {
  const map = new Map<string, string>();
  for (const r of existing) {
    if (r.isActive === false) continue;
    map.set(normalizePathname(r.sourcePath), normalizePathname(r.destinationPath));
  }
  const src = normalizePathname(candidate.sourcePath);
  const dst = normalizePathname(candidate.destinationPath);
  map.set(src, dst);

  const visited = new Set<string>([src]);
  let cursor: string | undefined = dst;
  let hops = 1;
  while (cursor) {
    if (visited.has(cursor)) {
      return { hasCycle: true, chainWarning: `Redirect loop detected involving "${cursor}".` };
    }
    visited.add(cursor);
    cursor = map.get(cursor);
    if (cursor) hops += 1;
    if (hops > 20) {
      return { hasCycle: true, chainWarning: 'Redirect chain exceeds maximum safe depth.' };
    }
  }

  if (hops > 1) {
    return {
      hasCycle: false,
      chainWarning: `Destination "${dst}" already redirects further (${hops} hops). Consider pointing directly to the final destination.`,
    };
  }

  return { hasCycle: false, chainWarning: null };
}

export function validateVerificationToken(raw: string): { valid: boolean; token: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, token: '' };
  // Allow only safe verification meta content tokens (no HTML/script/quotes)
  const ok = /^[A-Za-z0-9._\-]{8,160}$/.test(trimmed);
  return { valid: ok, token: ok ? trimmed : '' };
}

export function validateGa4MeasurementId(raw: string): { valid: boolean; id: string } {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return { valid: true, id: '' };
  const ok = /^G-[A-Z0-9]{6,14}$/.test(trimmed);
  return { valid: ok, id: ok ? trimmed : '' };
}

export function sanitizeReferrerFor404(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return `${parsed.origin}${normalizePathname(parsed.pathname)}`.slice(0, 300);
  } catch {
    return null;
  }
}

export function shouldLog404Path(rawPath: string): boolean {
  const path = normalizePathname(rawPath).toLowerCase();
  if (isPrivatePath(path)) return false;
  if (path.startsWith('/assets/') || path.startsWith('/favicon')) return false;
  if (/\.(js|css|map|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|json|xml|txt)$/i.test(path)) return false;
  if (/(\.env|wp-admin|wp-login|phpmyadmin|\.git)/i.test(path)) return false;
  return true;
}

export interface SeoImportValidationResult {
  validRows: Array<{
    kind: 'metadata' | 'redirect';
    data: Record<string, unknown>;
  }>;
  errors: string[];
}

export function validateSeoImportPayload(payload: unknown): SeoImportValidationResult {
  const validRows: SeoImportValidationResult['validRows'] = [];
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { validRows, errors: ['Import payload must be a JSON object.'] };
  }

  const obj = payload as Record<string, unknown>;

  if (Array.isArray(obj.metadata)) {
    obj.metadata.forEach((item, idx) => {
      if (!item || typeof item !== 'object') {
        errors.push(`metadata[${idx}]: must be an object.`);
        return;
      }
      const r = item as Record<string, unknown>;
      const entityType = String(r.entityType ?? r.entity_type ?? '').trim();
      const entityKey = String(r.entityKey ?? r.entity_key ?? '').trim();
      const locale = String(r.locale ?? 'en').trim();
      if (!['page', 'product', 'category', 'service'].includes(entityType)) {
        errors.push(`metadata[${idx}]: invalid entityType "${entityType}".`);
        return;
      }
      if (!entityKey || entityKey.length > 180) {
        errors.push(`metadata[${idx}]: entityKey is required (max 180 chars).`);
        return;
      }
      if (locale !== 'en' && locale !== 'bn') {
        errors.push(`metadata[${idx}]: locale must be "en" or "bn".`);
        return;
      }
      validRows.push({
        kind: 'metadata',
        data: {
          entityType,
          entityKey,
          locale,
          seoTitle: typeof r.seoTitle === 'string' ? r.seoTitle.slice(0, 200) : null,
          metaDescription:
            typeof r.metaDescription === 'string' ? r.metaDescription.slice(0, 360) : null,
          focusKeyword: typeof r.focusKeyword === 'string' ? r.focusKeyword.slice(0, 140) : null,
          robotsIndex: r.robotsIndex === 'noindex' ? 'noindex' : 'index',
          robotsFollow: r.robotsFollow === 'nofollow' ? 'nofollow' : 'follow',
        },
      });
    });
  }

  if (Array.isArray(obj.redirects)) {
    obj.redirects.forEach((item, idx) => {
      if (!item || typeof item !== 'object') {
        errors.push(`redirects[${idx}]: must be an object.`);
        return;
      }
      const r = item as Record<string, unknown>;
      const check = validateRedirectEntry({
        sourcePath: String(r.sourcePath ?? r.source_path ?? ''),
        destinationPath: String(r.destinationPath ?? r.destination_path ?? ''),
        statusCode: Number(r.statusCode ?? r.status_code ?? 301),
      });
      if (!check.valid) {
        errors.push(`redirects[${idx}]: ${check.error}`);
        return;
      }
      validRows.push({
        kind: 'redirect',
        data: {
          sourcePath: check.sourcePath,
          destinationPath: check.destinationPath,
          statusCode: Number(r.statusCode ?? r.status_code ?? 301),
          reason: typeof r.reason === 'string' ? r.reason.slice(0, 240) : null,
        },
      });
    });
  }

  return { validRows, errors };
}
