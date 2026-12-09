# ColorLab Printers — Responsive Design Guide

## Breakpoint Strategy
- Mobile-first single-column flows engineered from `320px` upwards (`320px`, `360px`, `414px`, `sm` `640px`, `md` `768px`, `lg` `1024px`, `xl` `1280px`, `2xl` `1536px`+) inside a `max-w-7xl` content container with zero horizontal overflow (`overflow-x`).

## Key Responsive Refinements (Phase 04.1)
- **Mobile Header (`320px`–`1023px`)**:
  - Top info bar displays phone (`01575820538`) and language switcher cleanly on small screens, revealing full address (`sm+`) and delivery summary (`lg+`).
  - `BrandLogo` uses `hideSubtitleOnMobile`, `min-w-0`, and `truncate` so the company mark and name fit cleanly alongside mobile controls without horizontal clipping or `overflow-hidden` band-aids.
  - Right controls expose `44px × 44px` (`min-w-[44px] min-h-[44px]`) touch targets for Mobile Search toggle, Cart drawer trigger, and Hamburger menu toggle.
  - Collapsible Mobile Search bar (`#mobile-header-search`) opens right below the header bar with auto-focus, alongside full search, navigation links, language toggle, and auth controls inside the mobile drawer.
- **Desktop Header (`lg`+)**: Balanced logo lockup with full subtitle, centered search bar (`max-w-md`), account dropdown, cart button, Request a Quote CTA, and secondary nav bar with 8-division Mega Menu.
- **Storefront Grids & Details**:
  - Hero section compacts vertical padding on mobile so headline, primary/secondary CTAs, and `aspect-[16/10]` hero studio image appear cleanly early in viewport.
  - Catalogue filters collapse to a slide-over Filter Drawer below `lg` with sticky desktop sidebar above `lg`.
  - Product Details Gallery sticks cleanly (`lg:sticky lg:top-24`) beside the configuration panel and `44px` quantity stepper controls.
