# ColorLab Printers — Accessibility Guidelines

- **Skip Navigation**: Keyboard-accessible skip-to-main link targets `#main-content` across all public pages.
- **Keyboard & Focus Management**: High-contrast `focus-visible` outlines (`#F28C28`, `2px` offset) applied globally in `frontend/src/index.css`.
- **Touch Target Ergonomics (WCAG 2.2 AA)**: Mobile search toggle, cart drawer button, hamburger menu button, quantity stepper buttons (`-` / `+`), category filter controls, and primary CTAs maintain `44px × 44px` minimum interactive target sizing (`min-w-[44px] min-h-[44px]`).
- **Interactive Controls**:
  - Mega menu, account dropdown, and mobile search toggle expose `aria-expanded` / `aria-controls` and close cleanly on `Escape` or outside click; mobile search auto-focuses on open.
  - Slide-over Cart and Mobile Filter drawers implement `role="dialog"` and `aria-modal="true"`.
  - FAQ accordions and product image thumbnail selectors use semantic `<button aria-expanded>` and `<button aria-pressed>` states.
- **Reduced Motion**: Honors `@media (prefers-reduced-motion: reduce)` by disabling smooth scrolling and transition durations.
- **Semantic Structure**: Single `<h1>` per page, hierarchical headings, `<label>`-bound inputs, and descriptive `alt` text on all `.webp` studio photographs.
