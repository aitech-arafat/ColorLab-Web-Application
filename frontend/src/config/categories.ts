import heroCommercialPrintingImg from '../assets/images/hero-commercial-printing.webp';
import catBusinessCorporateImg from '../assets/images/cat-business-corporate.webp';
import catMarketingPromotionalImg from '../assets/images/cat-marketing-promotional.webp';
import catElectionPrintingImg from '../assets/images/cat-election-printing.webp';
import catPublicationBooksImg from '../assets/images/cat-publication-books.webp';
import catPackagingBoxesImg from '../assets/images/cat-packaging-boxes.webp';
import catCustomizedGiftsImg from '../assets/images/cat-customized-gifts.webp';
import catOutdoorPrintingImg from '../assets/images/cat-outdoor-printing.webp';
import catGeneralPrintingImg from '../assets/images/cat-general-printing.webp';
import serviceOffsetPressImg from '../assets/images/service-offset-press.webp';
import type { Language } from '../types/system';

export type CategoryDivisionSlug =
  | 'business-corporate-printing'
  | 'marketing-promotional-printing'
  | 'election-printing'
  | 'publication-printing'
  | 'packaging-printing'
  | 'customized-gifts'
  | 'outdoor-printing'
  | 'general-printing';

export interface CategoryDivisionMeta {
  slug: CategoryDivisionSlug;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  itemsEn: string[];
  itemsBn: string[];
  photo: string;
}

export const STUDIO_MEDIA = {
  heroCommercialPrinting: heroCommercialPrintingImg,
  serviceOffsetPress: serviceOffsetPressImg,
} as const;

export const CATEGORY_DIVISIONS: CategoryDivisionMeta[] = [
  {
    slug: 'business-corporate-printing',
    titleEn: 'Business & Corporate Printing',
    titleBn: 'ব্যবসা ও কর্পোরেট প্রিন্টিং',
    subtitleEn: 'Stationery, cards & office print identity',
    subtitleBn: 'স্টেশনারি, বিজনেস কার্ড ও অফিস ডকুমেন্টস',
    descriptionEn:
      'Consistent color and crisp paper stock for business cards, corporate letterheads, matching envelopes, office stationery, and administrative documents.',
    descriptionBn:
      'বিজনেস কার্ড, কর্পোরেট লেটারহেড, এনভেলপ, অফিস স্টেশনারি এবং অফিসিয়াল ডকুমেন্টের জন্য নিখুঁত রঙ ও মানসম্মত কাগজের প্রিন্ট।',
    itemsEn: ['Business Card', 'Letterhead', 'Envelope', 'Corporate Stationery', 'Office Documents'],
    itemsBn: ['বিজনেস কার্ড', 'লেটারহেড', 'এনভেলপ', 'কর্পোরেট স্টেশনারি', 'অফিস ডকুমেন্টস'],
    photo: catBusinessCorporateImg,
  },
  {
    slug: 'marketing-promotional-printing',
    titleEn: 'Marketing & Promotional Printing',
    titleBn: 'মার্কেটিং ও প্রোমোশনাল প্রিন্টিং',
    subtitleEn: 'Campaign flyers, brochures & event posters',
    subtitleBn: 'ফ্লায়ার, ব্রোশিউর ও প্রচারণামূলক পোস্টার',
    descriptionEn:
      'Vibrant offset and digital promotional prints engineered for retail campaigns, product launches, restaurant menus, and brand outreach.',
    descriptionBn:
      'রিটেইল ক্যাম্পেইন, পণ্য প্রচারণা ও ব্র্যান্ডিংয়ের জন্য আকর্ষণীয় অফসেট এবং ডিজিটাল ফ্লায়ার, লিফলেট, পোস্টার ও ব্রোশিউর প্রিন্টিং।',
    itemsEn: ['Flyer', 'Leaflet', 'Poster', 'Brochure', 'Promotional Materials'],
    itemsBn: ['ফ্লায়ার', 'লিফলেট', 'পোস্টার', 'ব্রোশিউর', 'প্রোমোশনাল সামগ্রী'],
    photo: catMarketingPromotionalImg,
  },
  {
    slug: 'election-printing',
    titleEn: 'Election Printing',
    titleBn: 'নির্বাচনী প্রিন্টিং',
    subtitleEn: 'High-volume posters, handbills & voter slips',
    subtitleBn: 'নির্বাচনী পোস্টার, হ্যান্ডবিল ও ভোটার স্লিপ',
    descriptionEn:
      'Dedicated high-capacity production workflows for election posters, campaign handbills, voter slips, and candidate publicity runs.',
    descriptionBn:
      'নির্বাচনী পোস্টার, হ্যান্ডবিল, ভোটার স্লিপ ও প্রচারণা সামগ্রীর জন্য উচ্চ-সক্ষমতার প্রিন্টিং সল্যুশন।',
    itemsEn: ['Election Poster', 'Election Handbill', 'Voter Slip', 'Campaign Materials'],
    itemsBn: ['নির্বাচনী পোস্টার', 'হ্যান্ডবিল', 'ভোটার স্লিপ', 'প্রচারণা সামগ্রী'],
    photo: catElectionPrintingImg,
  },
  {
    slug: 'publication-printing',
    titleEn: 'Publication Printing',
    titleBn: 'প্রকাশনা প্রিন্টিং',
    subtitleEn: 'Books, magazines, calendars & diaries',
    subtitleBn: 'বই, ম্যাগাজিন, ক্যালেন্ডার ও ডায়েরি',
    descriptionEn:
      'Clean spine finishing, precise folding, and multi-page collation for books, corporate magazines, annual calendars, notebooks, and diaries.',
    descriptionBn:
      'বই, ম্যাগাজিন, বার্ষিক ক্যালেন্ডার, নোটবুক ও ডায়েরির জন্য নিখুঁত বাইন্ডিং, কাটিং ও পেজ কোলেশন।',
    itemsEn: ['Book', 'Magazine', 'Calendar', 'Notebook', 'Diary'],
    itemsBn: ['বই', 'ম্যাগাজিন', 'ক্যালেন্ডার', 'নোটবুক', 'ডায়েরি'],
    photo: catPublicationBooksImg,
  },
  {
    slug: 'packaging-printing',
    titleEn: 'Packaging Printing',
    titleBn: 'প্যাকেজিং প্রিন্টিং',
    subtitleEn: 'Retail product boxes, bags & adhesive labels',
    subtitleBn: 'শপিং ব্যাগ, প্রোডাক্ট বক্স, লেবেল ও স্টিকার',
    descriptionEn:
      'Die-cut retail product boxes, branded paper shopping bags, product labels, and custom stickers built for physical shelf presentation.',
    descriptionBn:
      'ডাই-কাট প্রোডাক্ট বক্স, ব্র্যান্ডেড শপিং ব্যাগ, পণ্যের লেবেল ও স্টিকারের জন্য নির্ভরযোগ্য প্যাকেজিং প্রিন্ট।',
    itemsEn: ['Shopping Bag', 'Product Box', 'Label', 'Sticker', 'Packaging Materials'],
    itemsBn: ['শপিং ব্যাগ', 'প্রোডাক্ট বক্স', 'লেবেল', 'স্টিকার', 'প্যাকেজিং উপকরণ'],
    photo: catPackagingBoxesImg,
  },
  {
    slug: 'customized-gifts',
    titleEn: 'Customized Gifts',
    titleBn: 'কাস্টমাইজড গিফট',
    subtitleEn: 'Mugs, apparel, frames & corporate gifting',
    subtitleBn: 'মগ, টি-শার্ট, ফটো ফ্রেম ও কাস্টম গিফট',
    descriptionEn:
      'Personalized corporate and event merchandise including printed mugs, custom t-shirts, framed prints, and commemorative gift items.',
    descriptionBn:
      'ইভেন্ট ও কর্পোরেট উপহারের জন্য প্রিন্টেড মগ, টি-শার্ট, ফটো ফ্রেম ও কাস্টমাইজড গিফট আইটেম।',
    itemsEn: ['Mug', 'T-Shirt', 'Photo Frame', 'Customized Gift Items'],
    itemsBn: ['মগ', 'টি-শার্ট', 'ফটো ফ্রেম', 'কাস্টমাইজড গিফট আইটেম'],
    photo: catCustomizedGiftsImg,
  },
  {
    slug: 'outdoor-printing',
    titleEn: 'Outdoor Printing',
    titleBn: 'আউটডোর প্রিন্টিং',
    subtitleEn: 'Banners, signboards & wide-format display',
    subtitleBn: 'ব্যানার, সাইনবোর্ড ও লার্জ ফরম্যাট প্রিন্ট',
    descriptionEn:
      'Wide-format outdoor banners, commercial shop signboards, event backdrops, and weather-resistant vinyl sticker graphics.',
    descriptionBn:
      'লার্জ ফরম্যাট ব্যানার, দোকানের সাইনবোর্ড, ইভেন্ট ব্যাকড্রপ এবং আবহাওয়া-প্রতিরোধী আউটডোর স্টিকার প্রিন্টিং।',
    itemsEn: ['Banner', 'Signboard', 'Large Format Printing', 'Outdoor Sticker'],
    itemsBn: ['ব্যানার', 'সাইনবোর্ড', 'লার্জ ফরম্যাট প্রিন্টিং', 'আউটডোর স্টিকার'],
    photo: catOutdoorPrintingImg,
  },
  {
    slug: 'general-printing',
    titleEn: 'General Printing',
    titleBn: 'সাধারণ প্রিন্টিং',
    subtitleEn: 'Color & monochrome documents and custom jobs',
    subtitleBn: 'রঙিন ও সাদা-কালো ডকুমেন্ট ও কাস্টম প্রিন্ট',
    descriptionEn:
      'Everyday color document printing, crisp black-and-white runs, high-speed photocopying, and custom sheet printing services.',
    descriptionBn:
      'রঙিন ডকুমেন্ট প্রিন্টিং, সাদা-কালো প্রিন্ট, ডকুমেন্ট ফটোকপি এবং চাহিদামতো অন্যান্য কাস্টম প্রিন্টিং কাজ।',
    itemsEn: [
      'Color Document Printing',
      'Black & White Printing',
      'Document Photocopy',
      'Custom Printing',
    ],
    itemsBn: ['রঙিন ডকুমেন্ট প্রিন্টিং', 'সাদা-কালো প্রিন্টিং', 'ফটোকপি', 'অন্যান্য কাস্টম প্রিন্ট'],
    photo: catGeneralPrintingImg,
  },
];

export function findCategoryDivision(slug: string | undefined): CategoryDivisionMeta | undefined {
  if (!slug) return undefined;
  return CATEGORY_DIVISIONS.find((cat) => cat.slug === slug);
}

export function getCategoryTitle(cat: CategoryDivisionMeta, language: Language): string {
  return language === 'bn' ? cat.titleBn : cat.titleEn;
}
