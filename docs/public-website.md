# ColorLab Printers — Public Website Architecture

## Implemented Storefront Routes (Phase 04 & 04.1)
- `/` — Commercial printing homepage featuring concise Hero (`"Professional Printing. Exceptional Quality."`), Hairline Highlights strip, 8 Printing Divisions with unbranded `.webp` studio photography, MySQL-backed Featured Products (honest Phase 05 pending/empty states), Offset & Digital Capabilities, 5-Step Process, Custom Quote Banner, Institutional Solutions Split, FAQ Accordion, and Verified Cumilla Contact Desk
- `/products` — Product Catalogue with sticky desktop division sidebar, mobile slide-over Filter Drawer, search (`?q=`), sorting, and pagination
- `/products/:slug` — Product Detail with sticky gallery (`lg:sticky lg:top-24`), interactive multi-image thumbnails, `44px` quantity stepper, configurable options preview, and honest Phase 06/07 notices
- `/categories` & `/categories/:slug` — 8 Printing Divisions showcase & division catalog views
- `/services`, `/custom-printing`, `/how-it-works` — Capabilities, custom specifications, and ordering workflow pages
- `/request-quote` — Custom Print Quote Specification Builder (validated spec summary + WhatsApp handoff; backend ERP queue activates in Phase 07)
- `/about`, `/contact`, `/faq`, `/help` — Verified Laksam Bypass, Cumilla company story, contact desk, and FAQ hub
- `/delivery-information`, `/cancellation-refund-policy`, `/artwork-guidelines`, `/privacy`, `/terms` — Operational policy pages with draft review notice
- `*` — Structured 404 Not Found recovery page

## Preserved Portal & Auth Routes
- `/login`, `/register`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/account-suspended`, `/access-denied`, `/session-expired`
- `/customer` (Customer Portal — isolated from public header/footer)
- `/admin` (Admin ERP — isolated from public header/footer)
