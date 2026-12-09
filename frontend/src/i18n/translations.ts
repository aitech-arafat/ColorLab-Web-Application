import type { Language } from '../types/system';

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface ServiceDivisionEntry {
  id: string;
  title: string;
  summary: string;
  capabilities: string[];
}

export interface TranslationContent {
  brandName: string;
  tagline: string;
  location: string;
  phone: string;
  topBar: {
    deliverySummary: string;
    helpSupport: string;
    switchLangLabel: string;
  };
  nav: {
    home: string;
    allProducts: string;
    categories: string;
    services: string;
    customPrinting: string;
    requestQuote: string;
    howItWorks: string;
    about: string;
    contact: string;
    faq: string;
    help: string;
    privacy: string;
    terms: string;
    deliveryInfo: string;
    cancellationRefund: string;
    artworkGuidelines: string;
    orderTracking: string;
    searchPlaceholder: string;
    searchSubmit: string;
    viewAllCategories: string;
    megaMenuTitle: string;
    megaMenuSubtitle: string;
    cartLabel: string;
    signIn: string;
    register: string;
    myAccount: string;
    customerPortal: string;
    adminErp: string;
    signOut: string;
    openSearchLabel: string;
    closeSearchLabel: string;
  };
  cartDrawer: {
    title: string;
    emptyTitle: string;
    emptyMessage: string;
    phaseNotice: string;
    browseProducts: string;
    requestQuote: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    whatsappCta: string;
    imageAlt: string;
    highlightsBar: string[];
  };
  highlightsSection: {
    items: { title: string; description: string }[];
  };
  categoriesSection: {
    heading: string;
    subheading: string;
    exploreLabel: string;
    viewAllCta: string;
  };
  featuredSection: {
    heading: string;
    subheading: string;
    viewCatalogCta: string;
    pendingTitle: string;
    pendingMessage: string;
    emptyTitle: string;
    emptyMessage: string;
    errorTitle: string;
    errorMessage: string;
    retryLabel: string;
    minQtyLabel: string;
    configureCta: string;
    manualQuoteBadge: string;
    calculatedBadge: string;
    hybridBadge: string;
  };
  servicesSection: {
    heading: string;
    subheading: string;
    pressImageAlt: string;
    exploreServicesCta: string;
    items: ServiceDivisionEntry[];
  };
  processSection: {
    heading: string;
    subheading: string;
    steps: { number: string; title: string; description: string }[];
  };
  customCtaSection: {
    heading: string;
    subheading: string;
    primaryCta: string;
    secondaryCta: string;
  };
  corporateSection: {
    heading: string;
    subheading: string;
    sectors: { title: string; description: string }[];
  };
  faqSection: {
    heading: string;
    subheading: string;
    viewAllFaqCta: string;
    items: FaqEntry[];
  };
  contactSection: {
    heading: string;
    subheading: string;
    addressLabel: string;
    phoneLabel: string;
    whatsappLabel: string;
    whatsappAction: string;
    callNow: string;
    verifiedDeskNote: string;
    noFakeChannelsNote: string;
  };
  productsPage: {
    title: string;
    subtitle: string;
    filterHeading: string;
    allCategoriesOption: string;
    searchLabel: string;
    searchPlaceholder: string;
    sortLabel: string;
    sortNewest: string;
    sortNameAsc: string;
    sortNameDesc: string;
    clearFilters: string;
    mobileFilterButton: string;
    resultsCount: string;
    prevPage: string;
    nextPage: string;
  };
  productDetailPage: {
    breadcrumbProducts: string;
    skuLabel: string;
    minimumOrderLabel: string;
    sidesLabel: string;
    artworkLabel: string;
    artworkRequiredYes: string;
    artworkRequiredOptional: string;
    singleAndDoubleSides: string;
    singleSideOnly: string;
    specificationsHeading: string;
    guidelinesHeading: string;
    optionsPreviewHeading: string;
    pricingNoticeTitle: string;
    pricingNoticeBody: string;
    addToCartDisabledCta: string;
    addToCartNotice: string;
    requestQuoteCta: string;
    notFoundTitle: string;
    notFoundMessage: string;
    catalogPendingTitle: string;
    catalogPendingMessage: string;
    samplePreviewTitle: string;
    samplePreviewDescription: string;
    decreaseQtyLabel: string;
    increaseQtyLabel: string;
  };
  quotePage: {
    title: string;
    subtitle: string;
    fullNameLabel: string;
    phoneLabel: string;
    companyLabel: string;
    categoryLabel: string;
    quantityLabel: string;
    sizeSpecLabel: string;
    paperFinishLabel: string;
    notesLabel: string;
    submitButton: string;
    resetButton: string;
    backendNoticeTitle: string;
    backendNoticeBody: string;
    preparedSummaryTitle: string;
    preparedSummaryNote: string;
    sendViaWhatsapp: string;
    validationRequired: string;
  };
  aboutPage: {
    title: string;
    subtitle: string;
    storyHeading: string;
    storyParagraphs: string[];
    standardsHeading: string;
    standards: { title: string; description: string }[];
  };
  policyPages: {
    draftNoticeTitle: string;
    draftNoticeBody: string;
    deliveryTitle: string;
    deliverySections: { heading: string; body: string }[];
    refundTitle: string;
    refundSections: { heading: string; body: string }[];
    artworkTitle: string;
    artworkSections: { heading: string; body: string }[];
    privacyTitle: string;
    privacySections: { heading: string; body: string }[];
    termsTitle: string;
    termsSections: { heading: string; body: string }[];
  };
  helpPage: {
    title: string;
    subtitle: string;
    cards: { title: string; description: string; to: string; actionLabel: string }[];
  };
  notFoundPage: {
    code: string;
    title: string;
    message: string;
    backHome: string;
    browseProducts: string;
  };
  footer: {
    summary: string;
    categoriesCol: string;
    quickLinksCol: string;
    supportPoliciesCol: string;
    contactCol: string;
    copyright: string;
    currencyNote: string;
  };
  common: {
    backHome: string;
    learnMore: string;
    bdtLabel: string;
  };
}

export const translations: Record<Language, TranslationContent> = {
  en: {
    brandName: 'ColorLab Printers',
    tagline: 'Commercial Offset, Digital & Packaging Printing',
    location: 'Laksam Bypass, Cumilla, Bangladesh',
    phone: '01575820538',
    topBar: {
      deliverySummary: 'Store Pickup, In-House & Courier Delivery',
      helpSupport: 'Help & Support',
      switchLangLabel: 'Switch language',
    },
    nav: {
      home: 'Home',
      allProducts: 'All Products',
      categories: 'Categories',
      services: 'Services',
      customPrinting: 'Custom Printing',
      requestQuote: 'Request a Quote',
      howItWorks: 'How It Works',
      about: 'About Us',
      contact: 'Contact',
      faq: 'FAQ',
      help: 'Help & Support',
      privacy: 'Privacy Policy',
      terms: 'Terms & Conditions',
      deliveryInfo: 'Delivery Information',
      cancellationRefund: 'Cancellation & Refund Policy',
      artworkGuidelines: 'Artwork Guidelines',
      orderTracking: 'Order Tracking',
      searchPlaceholder: 'Search cards, brochures, boxes, banners...',
      searchSubmit: 'Search',
      viewAllCategories: 'View All 8 Printing Divisions',
      megaMenuTitle: 'Commercial Printing Divisions',
      megaMenuSubtitle: 'Select a division to view print items or browse the product catalog.',
      cartLabel: 'Cart',
      signIn: 'Sign In',
      register: 'Create Account',
      myAccount: 'My Account',
      customerPortal: 'Customer Portal',
      adminErp: 'Admin ERP',
      signOut: 'Sign Out',
      openSearchLabel: 'Open product search',
      closeSearchLabel: 'Close product search',
    },
    cartDrawer: {
      title: 'Shopping Cart',
      emptyTitle: 'Your shopping cart is empty',
      emptyMessage: 'No items are currently in your cart.',
      phaseNotice:
        'Live cart persistence, dynamic BDT pricing calculation, and online checkout are scheduled for activation in Phases 06 and 07.',
      browseProducts: 'Browse Products',
      requestQuote: 'Request a Quote',
    },
    hero: {
      eyebrow: 'Laksam Bypass, Cumilla · Commercial Print House',
      title: 'Professional Printing. Exceptional Quality.',
      description:
        'From business cards to custom packaging, discover professional printing solutions for your business, brand, and everyday needs.',
      primaryCta: 'Explore Products',
      secondaryCta: 'Request a Quote',
      whatsappCta: 'Contact via WhatsApp',
      imageAlt:
        'Commercial printing collection featuring navy and orange geometric business cards, brochures, letterheads, packaging boxes, book, stickers, and CMYK color swatches',
      highlightsBar: ['CMYK Offset & Digital', 'Pre-Press Proof Review', 'BDT (৳) Quotations'],
    },
    highlightsSection: {
      items: [
        {
          title: 'Offset & Digital Presses',
          description: 'Matched print methods for short-run digital jobs and high-volume offset runs.',
        },
        {
          title: 'Verified Paper GSM Stock',
          description: 'Art card, art paper, offset sheets, and kraft boards measured to specification.',
        },
        {
          title: 'Pre-Press Proofing',
          description: 'Customer artwork inspection and proof approval before plates enter production.',
        },
        {
          title: 'Finishing & Binding',
          description: 'Matte/gloss lamination, creasing, die-cutting, saddle stitch, and perfect binding.',
        },
        {
          title: 'Flexible Delivery',
          description: 'Press counter pickup at Laksam Bypass, in-house dispatch, or nationwide courier.',
        },
      ],
    },
    categoriesSection: {
      heading: 'Shop by Printing Category',
      subheading:
        'Eight core printing divisions covering corporate stationery, marketing campaigns, election materials, publications, packaging, gifts, outdoor signage, and general documents.',
      exploreLabel: 'Explore Division',
      viewAllCta: 'View All Categories',
    },
    featuredSection: {
      heading: 'Featured Printing Products',
      subheading:
        'Live active items loaded directly from the MySQL product catalog when populated.',
      viewCatalogCta: 'Browse Full Catalog',
      pendingTitle: 'Live Product Catalog Not Yet Connected',
      pendingMessage:
        'Products in this storefront load from the MySQL database once configured and populated during Phase 05 (Catalog & Categories). You can explore all 8 printing divisions or submit a custom specification quote below.',
      emptyTitle: 'No Active Catalog Products Yet',
      emptyMessage:
        'The catalog is connected cleanly, and no active products have been published yet. Request a custom quotation for immediate print inquiries.',
      errorTitle: 'Catalog Temporarily Unavailable',
      errorMessage:
        'We could not retrieve live product records right now. Please try again or contact our Cumilla print desk.',
      retryLabel: 'Retry',
      minQtyLabel: 'Min Qty',
      configureCta: 'View Specifications',
      manualQuoteBadge: 'Custom Quote',
      calculatedBadge: 'Configurable Specs',
      hybridBadge: 'Specs + Quote',
    },
    servicesSection: {
      heading: 'Commercial Printing Capabilities',
      subheading:
        'Built to handle both everyday business stationery and complex commercial packaging or multi-page publications under one roof.',
      pressImageAlt:
        'Commercial four-color offset press and pre-press color proof inspection table',
      exploreServicesCta: 'Explore Printing Services',
      items: [
        {
          id: 'offset',
          title: 'Commercial Offset Printing',
          summary: 'Cost-effective bulk production with consistent ink density across long runs.',
          capabilities: ['Brochures & Catalogs', 'Business Stationery', 'Books & Magazines', 'Election Campaigns'],
        },
        {
          id: 'digital',
          title: 'On-Demand Digital Printing',
          summary: 'Crisp short runs, rapid proofing, and variable document printing.',
          capabilities: ['Short-Run Business Cards', 'Document Printing', 'Presentation Folders', 'Sample Proofs'],
        },
        {
          id: 'large-format',
          title: 'Wide-Format & Outdoor Signage',
          summary: 'Weather-resistant display prints for storefronts, events, and outdoor visibility.',
          capabilities: ['Vinyl Banners', 'Shop Signboards', 'Outdoor Stickers', 'Display Backdrops'],
        },
        {
          id: 'packaging-finishing',
          title: 'Packaging & Post-Press Finishing',
          summary: 'Structural finishing that turns printed sheets into shelf-ready retail goods.',
          capabilities: ['Product Boxes & Bags', 'Die-Cutting & Creasing', 'Matte/Gloss Lamination', 'Label Rolls & Stickers'],
        },
      ],
    },
    processSection: {
      heading: 'How Ordering Works',
      subheading:
        'A transparent 5-step commercial print workflow from specification selection to delivery confirmation.',
      steps: [
        {
          number: '01',
          title: 'Choose Product & Specs',
          description: 'Select paper type, GSM weight, trim dimensions, print sides, quantity, and finishing.',
        },
        {
          number: '02',
          title: 'Upload Print Artwork',
          description: 'Provide print-ready PDF, AI, or high-resolution image files matching bleed guidelines.',
        },
        {
          number: '03',
          title: 'Approve Pre-Press Proof',
          description: 'Review color, margins, and layout proofs before production plates are prepared.',
        },
        {
          number: '04',
          title: 'Print & Quality Check',
          description: 'Jobs pass through offset or digital press, lamination, cutting, binding, and inspection.',
        },
        {
          number: '05',
          title: 'Pickup or Delivery',
          description: 'Collect at Laksam Bypass, Cumilla or receive dispatched parcels via rider or courier.',
        },
      ],
    },
    customCtaSection: {
      heading: 'Need Custom Dimensions, Die-Cuts, or Bulk Print Pricing?',
      subheading:
        'For specialized paper stocks, packaging box prototypes, or institutional runs, share your print specifications for a tailored BDT quotation.',
      primaryCta: 'Request a Custom Quote',
      secondaryCta: 'View Custom Printing',
    },
    corporateSection: {
      heading: 'Institutional, Retail & Campaign Solutions',
      subheading:
        'Structured printing support tailored for organizations with recurring stationery, packaging, and publication requirements.',
      sectors: [
        {
          title: 'Corporate Offices & Banks',
          description: 'Standardized letterheads, envelopes, ID cards, receipt books, and presentation folders.',
        },
        {
          title: 'Educational Institutions',
          description: 'Prospectuses, exam booklets, certificates, academic diaries, notebooks, and annual magazines.',
        },
        {
          title: 'Retail & Consumer Brands',
          description: 'Custom product boxes, printed shopping bags, adhesive labels, stickers, and inserts.',
        },
        {
          title: 'Events & Public Campaigns',
          description: 'Event backdrops, banners, directional signage, posters, flyers, and campaign handbills.',
        },
      ],
    },
    faqSection: {
      heading: 'Frequently Asked Questions',
      subheading: 'Practical guidance on print artwork, pricing currency, specifications, and delivery options.',
      viewAllFaqCta: 'View All FAQs',
      items: [
        {
          question: 'What printing file formats should I prepare for artwork?',
          answer:
            'Print-ready PDF files with embedded fonts, 3mm bleed, and CMYK color profile are preferred. High-resolution PNG/TIFF/JPG and vector AI/EPS files are also accepted depending on the print job.',
        },
        {
          question: 'How are printing prices calculated?',
          answer:
            'Printing estimates depend on quantity, paper type and GSM weight, dimensions, single- or double-sided ink coverage, and finishing (such as lamination, die-cutting, or binding). All prices are quoted in Bangladeshi Taka (BDT ৳).',
        },
        {
          question: 'Do I get to review a proof before bulk printing starts?',
          answer:
            'Yes. Artwork goes through pre-press verification and proof confirmation so layout, spelling, and trim margins are approved before plates or press production begin.',
        },
        {
          question: 'What delivery and pickup options are available?',
          answer:
            'Orders can be collected from our Laksam Bypass, Cumilla press counter, delivered via in-house rider (where available), or dispatched nationwide through courier partners.',
        },
        {
          question: 'Can I order custom sizes or paper weights not listed online?',
          answer:
            'Yes. Use the Request a Quote page or contact our Cumilla desk directly with your exact dimensions, paper GSM, quantity, and finishing requirements.',
        },
        {
          question: 'What payment methods does ColorLab Printers support?',
          answer:
            'ColorLab Printers supports Cash, Bank Transfer, bKash, Nagad, and Rocket with verified order reference tracking.',
        },
      ],
    },
    contactSection: {
      heading: 'Visit or Contact ColorLab Printers',
      subheading:
        'Connect directly with our Cumilla printing desk for specification help or custom print quotes.',
      addressLabel: 'Press & Office Address',
      phoneLabel: 'Phone Number',
      whatsappLabel: 'WhatsApp Print Desk',
      whatsappAction: 'Message on WhatsApp',
      callNow: 'Call Print Desk',
      verifiedDeskNote:
        'Direct telephone and WhatsApp inquiries are handled at our Laksam Bypass, Cumilla facility.',
      noFakeChannelsNote:
        'Additional email addresses, operating hours, and map coordinates will display once configured by the store owner in System Settings.',
    },
    productsPage: {
      title: 'Printing Products Catalog',
      subtitle:
        'Browse commercial printing items across all 8 divisions. Search by name or SKU and filter by division.',
      filterHeading: 'Filter by Division',
      allCategoriesOption: 'All 8 Divisions',
      searchLabel: 'Search Catalog',
      searchPlaceholder: 'Search product name or SKU...',
      sortLabel: 'Sort By',
      sortNewest: 'Featured & Newest',
      sortNameAsc: 'Name: A to Z',
      sortNameDesc: 'Name: Z to A',
      clearFilters: 'Clear Filters',
      mobileFilterButton: 'Filters',
      resultsCount: 'showing',
      prevPage: 'Previous',
      nextPage: 'Next',
    },
    productDetailPage: {
      breadcrumbProducts: 'Products',
      skuLabel: 'SKU',
      minimumOrderLabel: 'Minimum Quantity',
      sidesLabel: 'Print Sides',
      artworkLabel: 'Artwork Requirement',
      artworkRequiredYes: 'Print-ready artwork upload required',
      artworkRequiredOptional: 'Artwork optional or assisted layout',
      singleAndDoubleSides: 'Single-Sided & Double-Sided supported',
      singleSideOnly: 'Single-Sided printing',
      specificationsHeading: 'Print Specifications',
      guidelinesHeading: 'Artwork & Pre-Press Guidelines',
      optionsPreviewHeading: 'Configurable Options Preview',
      pricingNoticeTitle: 'Dynamic BDT Price Calculator Pending (Phase 06)',
      pricingNoticeBody:
        'Live specification pricing (paper GSM, machine setup, lamination, and quantity tiers) activates in Phase 06, and shopping cart / checkout workflows activate in Phase 07.',
      addToCartDisabledCta: 'Add to Cart (Phase 07)',
      addToCartNotice:
        'Online cart submission activates in Phase 07. To start an order now, request a custom specification quote below.',
      requestQuoteCta: 'Request Quote for These Specs',
      notFoundTitle: 'Product Not Found',
      notFoundMessage:
        'The requested product is not active or does not exist in the catalog.',
      catalogPendingTitle: 'Live Product Details Await Catalog Population',
      catalogPendingMessage:
        'Individual product records and dynamic option matrices will load from MySQL once Phase 05 (Catalog) and Phase 06 (Pricing Engine) are enabled. Below is the interactive storefront specification structure.',
      samplePreviewTitle: 'Standard Specification Preview Shell',
      samplePreviewDescription:
        'Demonstrates paper stock, dimensions, print sides, quantity, and finishing selection layout.',
      decreaseQtyLabel: 'Decrease quantity',
      increaseQtyLabel: 'Increase quantity',
    },
    quotePage: {
      title: 'Request a Custom Print Quote',
      subtitle:
        'Prepare your printing specifications below. Online quotation submission into the ERP queue activates in Phase 07; meanwhile, your prepared summary can be copied or sent to our Cumilla WhatsApp desk.',
      fullNameLabel: 'Full Name',
      phoneLabel: 'Phone Number',
      companyLabel: 'Business / Organization (Optional)',
      categoryLabel: 'Printing Division',
      quantityLabel: 'Estimated Quantity',
      sizeSpecLabel: 'Dimensions / Size',
      paperFinishLabel: 'Paper Stock, GSM & Finishing',
      notesLabel: 'Additional Print Specifications',
      submitButton: 'Prepare Specification Summary',
      resetButton: 'Reset Form',
      backendNoticeTitle: 'Quotation Backend Integration Scheduled (Phase 07)',
      backendNoticeBody:
        'Automated database quotation submission is not enabled until Module 07 activates. Generating a summary validates your specifications cleanly and prepares a ready-to-send message without discarding your entered details.',
      preparedSummaryTitle: 'Prepared Specification Summary',
      preparedSummaryNote:
        'Review your entered specifications below. You can send this summary directly via WhatsApp or call 01575820538.',
      sendViaWhatsapp: 'Send Summary on WhatsApp',
      validationRequired: 'Please enter your name, phone number, and estimated quantity.',
    },
    aboutPage: {
      title: 'About ColorLab Printers',
      subtitle:
        'A commercial printing company based at Laksam Bypass, Cumilla, Bangladesh—serving businesses, institutions, publishers, and retail brands.',
      storyHeading: 'Built for Commercial Print Precision',
      storyParagraphs: [
        'ColorLab Printers combines commercial offset presses, on-demand digital production, wide-format signage printing, and structural finishing services to serve corporate, retail, publication, and campaign clients.',
        'Every job is built around verified paper stock, pre-press artwork proofing before plate preparation, transparent BDT quotations, and dependable pickup or delivery.',
      ],
      standardsHeading: 'Our Production Standards',
      standards: [
        {
          title: 'Pre-Press Verification',
          description: 'Checking trim margins, bleed allowances, resolution, and color profiles prior to press.',
        },
        {
          title: 'Consistent Material Grades',
          description: 'Traceable paper, ink, plate, and finishing materials matched to approved order specs.',
        },
        {
          title: 'Bilingual Customer Service',
          description: 'Clear communication and documentation in both English and Bengali for local and national clients.',
        },
      ],
    },
    policyPages: {
      draftNoticeTitle: 'Policy Document Notice — Owner Review Pending',
      draftNoticeBody:
        'The operational policy guidelines below follow the ColorLab Printers business framework and await final legal/commercial sign-off by the store owner in System Settings.',
      deliveryTitle: 'Delivery Information',
      deliverySections: [
        {
          heading: 'Available Fulfillment Methods',
          body: 'Completed printing jobs can be collected via Press Counter Pickup at Laksam Bypass, Cumilla, delivered via In-House Rider within supported local coverage, or shipped across Bangladesh through verified Courier Service.',
        },
        {
          heading: 'Turnaround & Packaging',
          body: 'Production schedules vary by printing process (digital vs. offset), finishing requirements, and artwork approval timing. Orders are packed securely to protect edges, covers, and folded materials during transit.',
        },
      ],
      refundTitle: 'Cancellation & Refund Policy',
      refundSections: [
        {
          heading: 'Before Plate & Press Production',
          body: 'Because custom printing uses bespoke artwork and dedicated material runs, cancellations must be requested before proof approval and plate preparation begin.',
        },
        {
          heading: 'Print Quality & Reprint Review',
          body: 'If delivered goods differ materially from the approved proof or agreed print specifications, our team reviews the physical batch against the approved specification sheet for resolution.',
        },
      ],
      artworkTitle: 'Artwork & Pre-Press Guidelines',
      artworkSections: [
        {
          heading: 'Bleed, Trim & Safe Margins',
          body: 'Extend background graphics 3mm past the final trim line on all edges and keep critical text and logos at least 4–5mm inside the trim edge.',
        },
        {
          heading: 'Color Mode & Resolution',
          body: 'Supply print files in CMYK color mode at 300 DPI for crisp raster images. Convert fonts to outlines or embed all fonts inside high-resolution PDF exports.',
        },
      ],
      privacyTitle: 'Privacy Policy',
      privacySections: [
        {
          heading: 'Account & Order Information',
          body: 'Customer contact details, delivery addresses, and submitted artwork files are collected strictly for print estimation, proof review, production, and delivery fulfillment.',
        },
        {
          heading: 'Artwork Confidentiality',
          body: 'Uploaded corporate documents, designs, and campaign artwork are restricted to authorized pre-press and production staff handling the assigned order.',
        },
      ],
      termsTitle: 'Terms & Conditions',
      termsSections: [
        {
          heading: 'Proof Approval Responsibility',
          body: 'Customers are responsible for reviewing spelling, phone numbers, layout alignment, and dimensions on pre-press proofs prior to authorizing production.',
        },
        {
          heading: 'Currency & Order Confirmation',
          body: 'All commercial pricing and invoices are issued in Bangladeshi Taka (BDT ৳). Production commences following specification confirmation and applicable payment verification.',
        },
      ],
    },
    helpPage: {
      title: 'Help & Customer Support',
      subtitle: 'Find artwork requirements, ordering steps, delivery details, or contact our Cumilla desk.',
      cards: [
        {
          title: 'How Ordering Works',
          description: 'Step-by-step overview from specification selection and artwork proofing to dispatch.',
          to: '/how-it-works',
          actionLabel: 'View Ordering Steps',
        },
        {
          title: 'Artwork & Bleed Guidelines',
          description: 'Prepare print-ready CMYK PDFs, 300 DPI images, bleed zones, and safe margins.',
          to: '/artwork-guidelines',
          actionLabel: 'Read Artwork Guide',
        },
        {
          title: 'Delivery & Pickup Info',
          description: 'Learn about Laksam Bypass counter pickup, in-house dispatch, and courier delivery.',
          to: '/delivery-information',
          actionLabel: 'View Delivery Info',
        },
        {
          title: 'Order Tracking & Portal',
          description: 'Sign in to the Customer Portal to track order statuses once online ordering activates.',
          to: '/customer',
          actionLabel: 'Open Customer Portal',
        },
      ],
    },
    notFoundPage: {
      code: '404',
      title: 'Page Not Found',
      message: 'The page you requested could not be found. Browse our printing catalog or return home.',
      backHome: 'Return to Home',
      browseProducts: 'Browse All Products',
    },
    footer: {
      summary:
        'Commercial offset, digital, wide-format, packaging, and publication printing house at Laksam Bypass, Cumilla, Bangladesh.',
      categoriesCol: 'Printing Divisions',
      quickLinksCol: 'Company & Services',
      supportPoliciesCol: 'Support & Policies',
      contactCol: 'Contact & Desk',
      copyright: '© 2026 ColorLab Printers. All rights reserved.',
      currencyNote: 'Official Pricing Currency: BDT (৳)',
    },
    common: {
      backHome: 'Back to Home',
      learnMore: 'Learn More',
      bdtLabel: 'BDT (৳)',
    },
  },
  bn: {
    brandName: 'কালারল্যাব প্রিন্টার্স',
    tagline: 'অফসেট, ডিজিটাল ও প্যাকেজিং প্রিন্টিং',
    location: 'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ',
    phone: '01575820538',
    topBar: {
      deliverySummary: 'অফিস পিকআপ, নিজস্ব ও কুরিয়ার ডেলিভারি',
      helpSupport: 'সহায়তা ও সাপোর্ট',
      switchLangLabel: 'ভাষা পরিবর্তন করুন',
    },
    nav: {
      home: 'হোম',
      allProducts: 'সব পণ্য',
      categories: 'ক্যাটাগরি',
      services: 'সার্ভিস',
      customPrinting: 'কাস্টম প্রিন্টিং',
      requestQuote: 'কোটেশন চান',
      howItWorks: 'কাজের ধাপ',
      about: 'আমাদের সম্পর্কে',
      contact: 'যোগাযোগ',
      faq: 'প্রশ্নোত্তর',
      help: 'সহায়তা ও সাপোর্ট',
      privacy: 'গোপনীয়তা নীতি',
      terms: 'শর্তাবলী',
      deliveryInfo: 'ডেলিভারি তথ্য',
      cancellationRefund: 'বাতিল ও রিফান্ড নীতি',
      artworkGuidelines: 'আর্টওয়ার্ক নির্দেশিকা',
      orderTracking: 'অর্ডার ট্র্যাকিং',
      searchPlaceholder: 'বিজনেস কার্ড, ব্রোশিউর, বক্স, ব্যানার খুঁজুন...',
      searchSubmit: 'খুঁজুন',
      viewAllCategories: 'সব ৮টি প্রিন্টিং বিভাগ দেখুন',
      megaMenuTitle: 'বাণিজ্যিক প্রিন্টিং বিভাগসমূহ',
      megaMenuSubtitle: 'পণ্য ও প্রিন্টিং সেবা দেখতে পছন্দের বিভাগ নির্বাচন করুন।',
      cartLabel: 'কার্ট',
      signIn: 'সাইন ইন',
      register: 'অ্যাকাউন্ট খুলুন',
      myAccount: 'আমার অ্যাকাউন্ট',
      customerPortal: 'কাস্টমার পোর্টাল',
      adminErp: 'অ্যাডমিন ইআরপি',
      signOut: 'সাইন আউট',
      openSearchLabel: 'পণ্য অনুসন্ধান খুলুন',
      closeSearchLabel: 'পণ্য অনুসন্ধান বন্ধ করুন',
    },
    cartDrawer: {
      title: 'শপিং কার্ট',
      emptyTitle: 'আপনার শপিং কার্ট খালি',
      emptyMessage: 'বর্তমানে কার্টে কোনো প্রিন্টিং আইটেম যুক্ত নেই।',
      phaseNotice:
        'লাইভ কার্ট সংরক্ষণ, ডায়নামিক BDT (৳) মূল্য হিসাব এবং অনলাইন চেকআউট ধাপ ০৬ ও ০৭-এ সক্রিয় হবে।',
      browseProducts: 'পণ্য দেখুন',
      requestQuote: 'কোটেশন অনুরোধ করুন',
    },
    hero: {
      eyebrow: 'লাকসাম বাইপাস, কুমিল্লা · বাণিজ্যিক প্রিন্টিং হাউস',
      title: 'পেশাদার প্রিন্টিং। অনন্য মানের নিশ্চয়তা।',
      description:
        'ভিজিটিং কার্ড থেকে কাস্টম প্যাকেজিং—আপনার ব্যবসা, ব্র্যান্ড ও দৈনন্দিন প্রয়োজনের জন্য পেশাদার প্রিন্টিং সল্যুশন।',
      primaryCta: 'পণ্য দেখুন',
      secondaryCta: 'কোটেশন চান',
      whatsappCta: 'হোয়াটসঅ্যাপে যোগাযোগ',
      imageAlt:
        'ব্যবসায়িক কার্ড, ব্রোশিউর, লেটারহেড, প্যাকেজিং বক্স, বই, স্টিকার ও সিএমওয়াইকে কালার সোয়াচের প্রিন্ট সম্ভার',
      highlightsBar: ['CMYK অফসেট ও ডিজিটাল', 'প্রিন্ট-পূর্ব প্রুফ যাচাই', 'BDT (৳) স্বচ্ছ কোটেশন'],
    },
    highlightsSection: {
      items: [
        {
          title: 'অফসেট ও ডিজিটাল প্রেস',
          description: 'স্বল্প সংখ্যক ডিজিটাল কাজ ও বড় অফসেট উৎপাদনের জন্য উপযুক্ত প্রেস।',
        },
        {
          title: 'যাচাইকৃত কাগজ ও জিএসএম',
          description: 'আর্ট কার্ড, আর্ট পেপার, অফসেট শিট ও ক্রাফট বোর্ডের সঠিক মান।',
        },
        {
          title: 'প্রি-প্রেস প্রুফ অনুমোদন',
          description: 'প্লেট তৈরির আগে আর্টওয়ার্ক যাচাই ও প্রুফ কনফার্মেশনের সুযোগ।',
        },
        {
          title: 'ফিনিশিং ও বাইন্ডিং',
          description: 'ম্যাট/গ্লসি ল্যামিনেশন, ক্রিজিং, ডাই-কাটিং ও নিখুঁত বই বাঁধাই।',
        },
        {
          title: 'সুবিধাজনক ডেলিভারি',
          description: 'লাকসাম বাইপাস অফিস পিকআপ, নিজস্ব রাইডার বা কুরিয়ারে ডেলিভারি।',
        },
      ],
    },
    categoriesSection: {
      heading: 'ক্যাটাগরি অনুযায়ী প্রিন্টিং পণ্য',
      subheading:
        'কর্পোরেট স্টেশনারি, মার্কেটিং, নির্বাচনী প্রচারণা, প্রকাশনা, প্যাকেজিং, গিফট, আউটডোর ও সাধারণ প্রিন্টিংয়ের ৮টি পূর্ণাঙ্গ বিভাগ।',
      exploreLabel: 'বিভাগ দেখুন',
      viewAllCta: 'সব ক্যাটাগরি দেখুন',
    },
    featuredSection: {
      heading: 'নির্বাচিত প্রিন্টিং পণ্য',
      subheading: 'MySQL ক্যাটালগ থেকে সরাসরি প্রদর্শিত সক্রিয় প্রিন্টিং পণ্যসমূহ।',
      viewCatalogCta: 'পূর্ণ ক্যাটালগ দেখুন',
      pendingTitle: 'লাইভ পণ্য ক্যাটালগ এখনো যুক্ত হয়নি',
      pendingMessage:
        'ধাপ ০৫ (ক্যাটালগ ও ক্যাটাগরি) এবং MySQL সংযোগ সম্পন্ন হলে সক্রিয় প্রিন্টিং পণ্যসমূহ এখানে প্রদর্শিত হবে। এখনই ৮টি বিভাগ ঘুরে দেখুন বা কাস্টম কোটেশন প্রস্তুত করুন।',
      emptyTitle: 'এখনো কোনো সক্রিয় পণ্য প্রকাশিত হয়নি',
      emptyMessage:
        'ক্যাটালগ সিস্টেম সচল রয়েছে, তবে এখনো কোনো পণ্য প্রকাশ করা হয়নি। তাৎক্ষণিক প্রয়োজনে কাস্টম কোটেশন অনুরোধ করুন।',
      errorTitle: 'ক্যাটালগ লোড করা সম্ভব হয়নি',
      errorMessage:
        'এই মুহূর্তে পণ্যের তথ্য পাওয়া যাচ্ছে না। অনুগ্রহ করে পুনরায় চেষ্টা করুন অথবা কুমিল্লা অফিসে যোগাযোগ করুন।',
      retryLabel: 'আবার চেষ্টা করুন',
      minQtyLabel: 'সর্বনিম্ন পরিমাণ',
      configureCta: 'বিস্তারিত দেখুন',
      manualQuoteBadge: 'কাস্টম কোট',
      calculatedBadge: 'স্পেক কনফিগারযোগ্য',
      hybridBadge: 'স্পেক ও কোট',
    },
    servicesSection: {
      heading: 'আমাদের বাণিজ্যিক প্রিন্টিং সক্ষমতা',
      subheading:
        'একই ছাদের নিচে দৈনন্দিন কর্পোরেট স্টেশনারি থেকে শুরু করে জটিল প্যাকেজিং ও বই প্রকাশনা।',
      pressImageAlt: 'আধুনিক চার-রঙের অফসেট প্রিন্টিং মেশিন ও প্রুফ টেবিল',
      exploreServicesCta: 'সার্ভিস বিস্তারিত দেখুন',
      items: [
        {
          id: 'offset',
          title: 'কমার্শিয়াল অফসেট প্রিন্টিং',
          summary: 'বড় পরিসরের উৎপাদনে ধারাবাহিক রঙের মান ও সাশ্রয়ী খরচ।',
          capabilities: ['ব্রোশিউর ও ক্যাটালগ', 'অফিস স্টেশনারি', 'বই ও ম্যাগাজিন', 'নির্বাচনী প্রচারণা'],
        },
        {
          id: 'digital',
          title: 'অন-ডিমান্ড ডিজিটাল প্রিন্টিং',
          summary: 'দ্রুত প্রুফিং, স্বল্প সংখ্যক কপি ও রঙিন ডকুমেন্ট প্রিন্টিং।',
          capabilities: ['শর্ট-রান বিজনেস কার্ড', 'ডকুমেন্ট প্রিন্টিং', 'প্রেজেন্টেশন ফোল্ডার', 'স্যাম্পল প্রুফ'],
        },
        {
          id: 'large-format',
          title: 'ওয়াইড-ফরম্যাট ও আউটডোর সাইন',
          summary: 'দোকান, ইভেন্ট ও আউটডোর ডিসপ্লের জন্য টেকসই প্রিন্ট।',
          capabilities: ['ভিনাইল ব্যানার', 'দোকানের সাইনবোর্ড', 'আউটডোর স্টিকার', 'ইভেন্ট ব্যাকড্রপ'],
        },
        {
          id: 'packaging-finishing',
          title: 'প্যাকেজিং ও পোস্ট-প্রেস ফিনিশিং',
          summary: 'রিটেইল পণ্যের জন্য আকর্ষণীয় স্ট্রাকচারাল ফিনিশিং।',
          capabilities: ['প্রোডাক্ট বক্স ও ব্যাগ', 'ডাই-কাটিং ও ক্রিজিং', 'ম্যাট/গ্লসি ল্যামিনেশন', 'লেবেল ও স্টিকার'],
        },
      ],
    },
    processSection: {
      heading: 'অর্ডার ও প্রোডাকশন প্রক্রিয়া',
      subheading: 'স্পেসিফিকেশন নির্বাচন থেকে পণ্য হাতে পাওয়া পর্যন্ত স্বচ্ছ ৫-ধাপের কর্মপ্রবাহ।',
      steps: [
        {
          number: '০১',
          title: 'পণ্য ও স্পেসিফিকেশন নির্বাচন',
          description: 'কাগজের ধরন, জিএসএম, সাইজ, একপাশ/দুইপাশ, পরিমাণ ও ফিনিশিং বেছে নিন।',
        },
        {
          number: '০২',
          title: 'আর্টওয়ার্ক ফাইল জমা',
          description: 'সঠিক ব্লিড ও রেজোলিউশন অনুযায়ী প্রিন্ট-রেডি PDF বা ডিজাইন ফাইল প্রদান করুন।',
        },
        {
          number: '০৩',
          title: 'প্রি-প্রেস প্রুফ অনুমোদন',
          description: 'প্লেট ও প্রিন্ট শুরুর আগে লেআউট, লেখা ও মার্জিন যাচাই করে অনুমোদন করুন।',
        },
        {
          number: '০৪',
          title: 'প্রিন্টিং ও মান নিয়ন্ত্রণ',
          description: 'অফসেট/ডিজিটাল প্রিন্ট, ল্যামিনেশন, কাটিং, বাইন্ডিং ও কোয়ালিটি চেক সম্পন্ন হয়।',
        },
        {
          number: '০৫',
          title: 'পিকআপ বা ডেলিভারি',
          description: 'লাকসাম বাইপাস অফিস থেকে সংগ্রহ করুন অথবা রাইডার/কুরিয়ারে বুঝে নিন।',
        },
      ],
    },
    customCtaSection: {
      heading: 'কাস্টম সাইজ, ডাই-কাট বা বাল্ক প্রিন্টিংয়ের কোটেশন প্রয়োজন?',
      subheading:
        'বিশেষ পেপার স্টক, প্যাকেজিং বক্স বা প্রাতিষ্ঠানিক প্রিন্ট রানের জন্য আপনার প্রয়োজনীয় স্পেসিফিকেশন জানান।',
      primaryCta: 'কাস্টম কোটেশন চান',
      secondaryCta: 'কাস্টম প্রিন্টিং দেখুন',
    },
    corporateSection: {
      heading: 'প্রাতিষ্ঠানিক, রিটেইল ও ক্যাম্পেইন সল্যুশন',
      subheading: 'নিয়মিত স্টেশনারি, প্যাকেজিং ও প্রকাশনা চাহিদাসম্পন্ন প্রতিষ্ঠানের জন্য সুসংগঠিত প্রিন্টিং সাপোর্ট।',
      sectors: [
        {
          title: 'কর্পোরেট অফিস ও ব্যাংক',
          description: 'লেটারহেড, এনভেলপ, আইডি কার্ড, রিসিট বই ও প্রেজেন্টেশন ফোল্ডার।',
        },
        {
          title: 'শিক্ষা প্রতিষ্ঠান',
          description: 'প্রসপেক্টাস, পরীক্ষার বুকলেট, সার্টিফিকেট, একাডেমিক ডায়েরি ও বার্ষিক ম্যাগাজিন।',
        },
        {
          title: 'রিটেইল ও কনজিউমার ব্র্যান্ড',
          description: 'কাস্টম প্রোডাক্ট বক্স, শপিং ব্যাগ, অ্যাডহেসিভ লেবেল, স্টিকার ও প্যাকেজ ইনসার্ট।',
        },
        {
          title: 'ইভেন্ট ও জনসংযোগ ক্যাম্পেইন',
          description: 'ইভেন্ট ব্যাকড্রপ, ব্যানার, সাইনবোর্ড, পোস্টার, ফ্লায়ার ও হ্যান্ডবিল।',
        },
      ],
    },
    faqSection: {
      heading: 'সচরাচর জিজ্ঞাসিত প্রশ্নোত্তর',
      subheading: 'প্রিন্টিং ফাইল, BDT মূল্য নির্ধারণ, প্রুফিং ও ডেলিভারি সংক্রান্ত প্রয়োজনীয় তথ্য।',
      viewAllFaqCta: 'সব প্রশ্নোত্তর দেখুন',
      items: [
        {
          question: 'প্রিন্টিংয়ের জন্য কোন ফরম্যাটে আর্টওয়ার্ক ফাইল দিতে হবে?',
          answer:
            'এমবেডেড ফন্ট, ৩ মিমি ব্লিড এবং CMYK কালার প্রোফাইলসহ প্রিন্ট-রেডি PDF ফাইল সবচেয়ে ভালো। কাজের ধরন অনুযায়ী উচ্চ-রেজোলিউশন PNG/TIFF/JPG এবং ভেক্টর AI/EPS ফাইলও গ্রহণযোগ্য।',
        },
        {
          question: 'প্রিন্টিং মূল্য কীভাবে নির্ধারিত হয়?',
          answer:
            'পরিমাণ, কাগজের ধরন ও জিএসএম, সাইজ, একপাশ বা দুইপাশ প্রিন্ট এবং ল্যামিনেশন, ডাই-কাটিং বা বাইন্ডিংয়ের মতো ফিনিশিংয়ের ওপর ভিত্তি করে বাংলাদেশি টাকা (BDT ৳)-এ মূল্য নির্ধারিত হয়।',
        },
        {
          question: 'বাল্ক প্রিন্টের আগে প্রুফ দেখার সুযোগ আছে কি?',
          answer:
            'হ্যাঁ। প্লেট তৈরি বা প্রিন্ট শুরুর আগে আর্টওয়ার্ক যাচাই ও প্রুফ অনুমোদন নেওয়া হয় যাতে কোনো লেআউট বা বানান ভুল না থাকে।',
        },
        {
          question: 'ডেলিভারি ও পিকআপ সুবিধা কী কী?',
          answer:
            'লাকসাম বাইপাস, কুমিল্লা অফিস থেকে সরাসরি সংগ্রহ, প্রযোজ্য ক্ষেত্রে নিজস্ব রাইডারে ডেলিভারি অথবা সারা দেশে কুরিয়ার সার্ভিসের মাধ্যমে পাঠানো হয়।',
        },
        {
          question: 'তালিকার বাইরে কাস্টম সাইজ বা কাগজে প্রিন্ট করা যাবে কি?',
          answer:
            'অবশ্যই। কোটেশন অনুরোধ পেজে আপনার নির্দিষ্ট মাপ, জিএসএম, পরিমাণ ও ফিনিশিং উল্লেখ করুন অথবা সরাসরি আমাদের সাথে যোগাযোগ করুন।',
        },
        {
          question: 'কোন কোন পেমেন্ট মাধ্যম সমর্থিত?',
          answer:
            'নগদ (Cash), ব্যাংক ট্রান্সফার, বিকাশ, নগদ ও রকেটের মাধ্যমে রেফারেন্স যাচাইসাপেক্ষে পেমেন্ট গ্রহণ করা হয়।',
        },
      ],
    },
    contactSection: {
      heading: 'কালারল্যাব প্রিন্টার্সে যোগাযোগ করুন',
      subheading: 'কাস্টম প্রিন্ট স্পেসিফিকেশন ও কোটেশনের জন্য কুমিল্লা অফিসে সরাসরি কথা বলুন।',
      addressLabel: 'প্রেস ও অফিসের ঠিকানা',
      phoneLabel: 'ফোন নম্বর',
      whatsappLabel: 'হোয়াটসঅ্যাপ প্রিন্ট ডেস্ক',
      whatsappAction: 'হোয়াটসঅ্যাপে মেসেজ করুন',
      callNow: 'কল করুন',
      verifiedDeskNote: 'লাকসাম বাইপাস, কুমিল্লা কেন্দ্র থেকে সরাসরি ফোন ও হোয়াটসঅ্যাপ সহায়তা দেওয়া হয়।',
      noFakeChannelsNote:
        'অতিরিক্ত ইমেইল, অফিস সময়সূচি ও ম্যাপের তথ্য সিস্টেম সেটিংস থেকে মালিক কর্তৃক যুক্ত হলে এখানে প্রদর্শিত হবে।',
    },
    productsPage: {
      title: 'প্রিন্টিং পণ্যের ক্যাটালগ',
      subtitle: 'সব ৮টি বিভাগের বাণিজ্যিক প্রিন্টিং পণ্য দেখুন, নাম বা SKU দিয়ে খুঁজুন এবং বিভাগ অনুযায়ী ফিল্টার করুন।',
      filterHeading: 'বিভাগ অনুযায়ী ফিল্টার',
      allCategoriesOption: 'সব ৮টি বিভাগ',
      searchLabel: 'ক্যাটালগে খুঁজুন',
      searchPlaceholder: 'পণ্যের নাম বা SKU লিখুন...',
      sortLabel: 'সাজান',
      sortNewest: 'নির্বাচিত ও নতুন',
      sortNameAsc: 'নাম: ক থেকে হ / A-Z',
      sortNameDesc: 'নাম: বিপরীত ক্রম',
      clearFilters: 'ফিল্টার মুছুন',
      mobileFilterButton: 'ফিল্টার',
      resultsCount: 'প্রদর্শিত',
      prevPage: 'পূর্ববর্তী',
      nextPage: 'পরবর্তী',
    },
    productDetailPage: {
      breadcrumbProducts: 'পণ্যসমূহ',
      skuLabel: 'SKU',
      minimumOrderLabel: 'সর্বনিম্ন অর্ডার পরিমাণ',
      sidesLabel: 'প্রিন্টের পাশ',
      artworkLabel: 'আর্টওয়ার্ক নির্দেশনা',
      artworkRequiredYes: 'প্রিন্ট-রেডি আর্টওয়ার্ক আপলোড আবশ্যক',
      artworkRequiredOptional: 'আর্টওয়ার্ক ঐচ্ছিক বা লেআউট সহায়তা',
      singleAndDoubleSides: 'একপাশ ও দুইপাশ প্রিন্টিং সমর্থিত',
      singleSideOnly: 'শুধুমাত্র একপাশ প্রিন্টিং',
      specificationsHeading: 'প্রিন্টিং স্পেসিফিকেশন',
      guidelinesHeading: 'আর্টওয়ার্ক ও প্রি-প্রেস নির্দেশিকা',
      optionsPreviewHeading: 'কনফিগারযোগ্য অপশনসমূহ',
      pricingNoticeTitle: 'ডায়নামিক BDT প্রাইস ক্যালকুলেটর পরবর্তী ধাপে (ধাপ ০৬)',
      pricingNoticeBody:
        'কাগজ, জিএসএম, মেশিন ও ফিনিশিং ভিত্তিক তাৎক্ষণিক মূল্য হিসাব ধাপ ০৬-এ এবং শপিং কার্ট ও চেকআউট ধাপ ০৭-এ চালু হবে।',
      addToCartDisabledCta: 'কার্টে যোগ করুন (ধাপ ০৭)',
      addToCartNotice:
        'অনলাইন কার্ট সুবিধা ধাপ ০৭-এ সক্রিয় হবে। এখনই অর্ডারের জন্য নিচ থেকে কাস্টম কোটেশন প্রস্তুত করুন।',
      requestQuoteCta: 'এই স্পেকের কোটেশন চান',
      notFoundTitle: 'পণ্যটি পাওয়া যায়নি',
      notFoundMessage: 'অনুরোধকৃত পণ্যটি ক্যাটালগে সক্রিয় নয় অথবা পাওয়া যায়নি।',
      catalogPendingTitle: 'লাইভ পণ্যের বিবরণ ক্যাটালগ যুক্ত হলে প্রদর্শিত হবে',
      catalogPendingMessage:
        'ধাপ ০৫ (ক্যাটালগ) ও ধাপ ০৬ (প্রাইসিং ইঞ্জিন) চালু হলে MySQL থেকে প্রতিটি পণ্যের বিবরণ ও অপশন লোড হবে। নিচে স্টোরফ্রন্টের ইন্টারঅ্যাকটিভ স্পেসিফিকেশন কাঠামো দেখানো হয়েছে।',
      samplePreviewTitle: 'স্ট্যান্ডার্ড স্পেসিফিকেশন প্রিভিউ কাঠামো',
      samplePreviewDescription: 'কাগজের ধরন, মাপ, প্রিন্টের পাশ, পরিমাণ ও ফিনিশিং নির্বাচনের কাঠামো প্রদর্শন করছে।',
      decreaseQtyLabel: 'পরিমাণ কমান',
      increaseQtyLabel: 'পরিমাণ বাড়ান',
    },
    quotePage: {
      title: 'কাস্টম প্রিন্ট কোটেশন অনুরোধ',
      subtitle:
        'আপনার প্রিন্টিং স্পেসিফিকেশন প্রস্তুত করুন। ইআরপি ডাটাবেজে সরাসরি কোটেশন সংরক্ষণ ধাপ ০৭-এ চালু হবে; এখনই আপনার তথ্যসহ সারাংশ প্রস্তুত করে কুমিল্লা হোয়াটসঅ্যাপ ডেস্কে পাঠাতে পারেন।',
      fullNameLabel: 'পূর্ণ নাম',
      phoneLabel: 'ফোন নম্বর',
      companyLabel: 'প্রতিষ্ঠানের নাম (ঐচ্ছিক)',
      categoryLabel: 'প্রিন্টিং বিভাগ',
      quantityLabel: 'আনুমানিক পরিমাণ',
      sizeSpecLabel: 'মাপ / সাইজ',
      paperFinishLabel: 'কাগজের ধরন, জিএসএম ও ফিনিশিং',
      notesLabel: 'অতিরিক্ত প্রিন্টিং তথ্য',
      submitButton: 'স্পেসিফিকেশন সারাংশ তৈরি করুন',
      resetButton: 'ফর্ম রিসেট করুন',
      backendNoticeTitle: 'কোটেশন ব্যাকএন্ড সংযোগ নির্ধারিত (ধাপ ০৭)',
      backendNoticeBody:
        'মডিউল ০৭ চালু না হওয়া পর্যন্ত স্বয়ংক্রিয় ডাটাবেজ সাবমিশন নিষ্ক্রিয় রাখা হয়েছে। সারাংশ তৈরি করলে আপনার লেখা সব তথ্য অক্ষুণ্ণ রেখে যাচাইকৃত বার্তা প্রস্তুত করা হয়।',
      preparedSummaryTitle: 'প্রস্তুতকৃত স্পেসিফিকেশন সারাংশ',
      preparedSummaryNote:
        'নিচে আপনার দেওয়া স্পেসিফিকেশন যাচাই করুন এবং সরাসরি হোয়াটসঅ্যাপে পাঠান অথবা 01575820538 নম্বরে কল করুন।',
      sendViaWhatsapp: 'হোয়াটসঅ্যাপে সারাংশ পাঠান',
      validationRequired: 'অনুগ্রহ করে আপনার নাম, ফোন নম্বর এবং আনুমানিক পরিমাণ লিখুন।',
    },
    aboutPage: {
      title: 'কালারল্যাব প্রিন্টার্স সম্পর্কে',
      subtitle:
        'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশে অবস্থিত একটি বাণিজ্যিক প্রিন্টিং প্রতিষ্ঠান—ব্যবসা, শিক্ষা প্রতিষ্ঠান ও ব্র্যান্ডের বিশ্বস্ত সহযোগী।',
      storyHeading: 'নির্ভুল বাণিজ্যিক প্রিন্টিংয়ের জন্য নির্মিত',
      storyParagraphs: [
        'কালারল্যাব প্রিন্টার্স একই সাথে বাণিজ্যিক অফসেট প্রেস, অন-ডিমান্ড ডিজিটাল প্রিন্ট, ওয়াইড-ফরম্যাট সাইনবোর্ড ও পোস্ট-প্রেস ফিনিশিং সেবা প্রদান করে।',
        'প্রতিটি কাজে যাচাইকৃত কাগজ, প্লেট তৈরির আগে প্রি-প্রেস প্রুফ অনুমোদন, স্বচ্ছ BDT (৳) কোটেশন এবং সময়মতো ডেলিভারিকে সর্বোচ্চ গুরুত্ব দেওয়া হয়।',
      ],
      standardsHeading: 'আমাদের উৎপাদন মানদণ্ড',
      standards: [
        {
          title: 'প্রি-প্রেস যাচাইকরণ',
          description: 'প্রিন্ট শুরুর আগে ব্লিড, কাটিং মার্জিন, রেজোলিউশন ও কালার প্রোফাইল পরীক্ষা।',
        },
        {
          title: 'মানসম্মত উপকরণ',
          description: 'অনুমোদিত অর্ডার স্পেসিফিকেশন অনুযায়ী কাগজ, কালি ও বাইন্ডিং উপকরণ ব্যবহার।',
        },
        {
          title: 'বাংলা ও ইংরেজি সেবা',
          description: 'স্থানীয় ও জাতীয় গ্রাহকদের জন্য বাংলা ও ইংরেজিতে স্পষ্ট যোগাযোগ ও ডকুমেন্টেশন।',
        },
      ],
    },
    policyPages: {
      draftNoticeTitle: 'নীতিমালা বিজ্ঞপ্তি — মালিকের চূড়ান্ত অনুমোদন অপেক্ষমাণ',
      draftNoticeBody:
        'নিচের নীতিমালাসমূহ কালারল্যাব প্রিন্টার্সের ব্যবসায়িক কাঠামোর ওপর ভিত্তি করে প্রস্তুত করা হয়েছে এবং সিস্টেম সেটিংস থেকে মালিকের চূড়ান্ত অনুমোদনের অপেক্ষায় রয়েছে।',
      deliveryTitle: 'ডেলিভারি তথ্য',
      deliverySections: [
        {
          heading: 'ডেলিভারি ও সংগ্রহ পদ্ধতি',
          body: 'প্রস্তুতকৃত প্রিন্ট লাকসাম বাইপাস, কুমিল্লা অফিস থেকে সরাসরি সংগ্রহ করা যাবে অথবা নিজস্ব রাইডার ও নির্ভরযোগ্য কুরিয়ার সার্ভিসের মাধ্যমে পাঠানো হবে।',
        },
        {
          heading: 'প্রস্তুতি সময় ও প্যাকিং',
          body: 'ডিজিটাল ও অফসেট কাজের ধরন, ফিনিশিং এবং প্রুফ অনুমোদনের সময়ের ওপর ভিত্তি করে ডেলিভারি সময় নির্ধারিত হয়। পরিবহনে ক্ষয়ক্ষতি এড়াতে সুরক্ষিত প্যাকিং করা হয়।',
        },
      ],
      refundTitle: 'বাতিল ও রিফান্ড নীতিমালা',
      refundSections: [
        {
          heading: 'প্রোডাকশন শুরুর আগে বাতিল',
          body: 'কাস্টম প্রিন্টিংয়ে প্রতিটি কাজ নির্দিষ্ট ডিজাইন ও কাগজে তৈরি হওয়ায় প্রুফ অনুমোদন ও প্লেট প্রস্তুতির আগেই অর্ডার বাতিলের অনুরোধ জানাতে হবে।',
        },
        {
          heading: 'মান যাচাই ও সমাধান',
          body: 'ডেলিভারি পাওয়া পণ্য যদি অনুমোদিত প্রুফ বা স্পেসিফিকেশন থেকে স্পষ্টভাবে ভিন্ন হয়, তবে ভৌত নমুনা যাচাই করে প্রয়োজনীয় সমাধান প্রদান করা হবে।',
        },
      ],
      artworkTitle: 'আর্টওয়ার্ক ও প্রি-প্রেস নির্দেশিকা',
      artworkSections: [
        {
          heading: 'ব্লিড ও নিরাপদ মার্জিন',
          body: 'ব্যাকগ্রাউন্ড ডিজাইন চারপাশে ৩ মিমি অতিরিক্ত (Bleed) রাখুন এবং জরুরি লেখা ও লোগো কাটিং লাইনের ৪–৫ মিমি ভেতরে রাখুন।',
        },
        {
          heading: 'কালার মোড ও রেজোলিউশন',
          body: 'নিখুঁত প্রিন্টের জন্য ফাইল CMYK কালার মোডে ও ৩০০ DPI রেজোলিউশনে প্রস্তুত করুন এবং PDF ফাইলে সব ফন্ট আউটলাইন বা এমবেড করুন।',
        },
      ],
      privacyTitle: 'গোপনীয়তা নীতি',
      privacySections: [
        {
          heading: 'গ্রাহকের তথ্য ব্যবহার',
          body: 'নাম, ফোন, ডেলিভারি ঠিকানা এবং প্রিন্ট ফাইল কেবল কোটেশন, প্রুফ অনুমোদন, উৎপাদন ও ডেলিভারি সম্পন্ন করার কাজে ব্যবহৃত হয়।',
        },
        {
          heading: 'ডিজাইন ও তথ্যের গোপনীয়তা',
          body: 'গ্রাহকের আপলোড করা কর্পোরেট ডকুমেন্ট ও ডিজাইন কেবল নির্ধারিত প্রি-প্রেস ও প্রোডাকশন দলের সদস্যদের কাছেই সীমাবদ্ধ থাকে।',
        },
      ],
      termsTitle: 'শর্তাবলী',
      termsSections: [
        {
          heading: 'প্রুফ অনুমোদনের দায়িত্ব',
          body: 'উৎপাদন শুরুর আগে প্রি-প্রেস প্রুফে বানান, ফোন নম্বর, মাপ এবং লেআউট সঠিক আছে কি না তা যাচাই করা গ্রাহকের দায়িত্ব।',
        },
        {
          heading: 'মুদ্রা ও অর্ডার নিশ্চিতকরণ',
          body: 'সব বাণিজ্যিক মূল্য ও চালান বাংলাদেশি টাকা (BDT ৳)-এ প্রস্তুত হয়। স্পেসিফিকেশন অনুমোদন ও পেমেন্ট যাচাইয়ের পর উৎপাদন শুরু হয়।',
        },
      ],
    },
    helpPage: {
      title: 'সহায়তা ও কাস্টমার সাপোর্ট',
      subtitle: 'আর্টওয়ার্ক নিয়ম, অর্ডারের ধাপ, ডেলিভারি তথ্য অথবা কুমিল্লা অফিসের সহায়তা পান।',
      cards: [
        {
          title: 'কাজের ধাপ',
          description: 'স্পেসিফিকেশন নির্বাচন ও প্রুফিং থেকে ডেলিভারি পর্যন্ত সম্পূর্ণ প্রক্রিয়া দেখুন।',
          to: '/how-it-works',
          actionLabel: 'অর্ডার ধাপ দেখুন',
        },
        {
          title: 'আর্টওয়ার্ক নির্দেশিকা',
          description: 'CMYK PDF, ৩০০ DPI ছবি, ব্লিড ও নিরাপদ মার্জিন সম্পর্কে জানুন।',
          to: '/artwork-guidelines',
          actionLabel: 'নির্দেশিকা পড়ুন',
        },
        {
          title: 'ডেলিভারি ও পিকআপ তথ্য',
          description: 'লাকসাম বাইপাস পিকআপ, রাইডার এবং কুরিয়ার ডেলিভারির তথ্য দেখুন।',
          to: '/delivery-information',
          actionLabel: 'ডেলিভারি তথ্য দেখুন',
        },
        {
          title: 'অর্ডার ট্র্যাকিং ও পোর্টাল',
          description: 'অনলাইন অর্ডার সক্রিয় হলে অর্ডারের অবস্থান দেখতে কাস্টমার পোর্টালে সাইন ইন করুন।',
          to: '/customer',
          actionLabel: 'কাস্টমার পোর্টাল খুলুন',
        },
      ],
    },
    notFoundPage: {
      code: '৪০৪',
      title: 'পৃষ্ঠাটি পাওয়া যায়নি',
      message: 'আপনি যে পৃষ্ঠাটি খুঁজছেন তা পাওয়া যায়নি। অনুগ্রহ করে ক্যাটালগ দেখুন অথবা হোমে ফিরে যান।',
      backHome: 'হোমে ফিরে যান',
      browseProducts: 'সব পণ্য দেখুন',
    },
    footer: {
      summary:
        'লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ থেকে বাণিজ্যিক অফসেট, ডিজিটাল, ওয়াইড-ফরম্যাট, প্যাকেজিং ও প্রকাশনা প্রিন্টিং সেবা।',
      categoriesCol: 'প্রিন্টিং বিভাগসমূহ',
      quickLinksCol: 'প্রতিষ্ঠান ও সেবা',
      supportPoliciesCol: 'সহায়তা ও নীতিমালা',
      contactCol: 'যোগাযোগ ও ডেস্ক',
      copyright: '© ২০২৬ কালারল্যাব প্রিন্টার্স। সর্বস্বত্ব সংরক্ষিত।',
      currencyNote: 'নির্ধারিত মুদ্রা: BDT (৳)',
    },
    common: {
      backHome: 'হোমে ফিরে যান',
      learnMore: 'বিস্তারিত জানুন',
      bdtLabel: 'BDT (৳)',
    },
  },
};
