# Phase 19 — Parent-Child Themes

## Purpose
Controlled inheritance lets derivative themes customize visual tokens, component variants, stylesheets, and declared templates on top of a base theme (typically `colorlab-classic`) without duplicating full theme definitions.

## Rules Enforced by `backend/src/core/themes/inheritance.ts`
- **Explicit Declaration:** Child themes must set `"classification": "child"` and `"parentTheme": { "id": "<parent-id>", "versionRange": "<semver-range>" }`.
- **No Self-Inheritance:** A theme cannot declare its own ID as parent.
- **Cycle Detection:** Circular references (`A → B → A`) fail immediately with `THEME_CIRCULAR_INHERITANCE`.
- **Depth Limit:** Maximum inheritance depth is **3** (`MAX_THEME_INHERITANCE_DEPTH = 3`, e.g., `grandchild → parent → root`). Deeper chains fail deterministically.
- **Missing Parent & Range Checks:** If the parent is missing/not installed or its installed version does not satisfy `parentTheme.versionRange`, activation and package staging fail cleanly.
- **Protected Parent Deletion Guard:** `uninstallTheme()` refuses to uninstall any theme while one or more installed child themes depend on it (`THEME_HAS_CHILD_THEMES`).

## Merge Semantics
- `ancestorManifests` are ordered `[rootParent, ..., activeOrChild]`.
- `tokens`: `COLORLAB_CLASSIC_DEFAULT_TOKENS` → root parent → intermediate → child overrides.
- `componentVariants`: Shallow merge where descendant overrides win.
- `templates`: Resolved child → active → parent → `colorlab-classic` fallback.

## Reference Implementation
`themes/colorlab-reference-theme/` demonstrates a valid non-production child theme inheriting from `colorlab-classic` (`versionRange: ">=2.0.0-alpha.1"`).
