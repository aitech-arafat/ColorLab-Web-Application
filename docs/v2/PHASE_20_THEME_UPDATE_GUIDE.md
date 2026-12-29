# ColorLab Printers V2.0 — Phase 20: Theme Update Guide

## 1. Declarative Theme Updates
- **Protected fallback theme (`colorlab-classic`):** Maintained through ColorLab Core releases (`assisted_manual_cpanel`).
- **Declarative / child themes:** Use `declarative_theme` strategy supporting signed `.zip` packages while preserving published/draft customizations and child overrides.

## 2. Parent–Child Inheritance Precedence Fix (Phase 20)
Phase 20 fixed a Phase 19 inheritance bug in `backend/src/core/themes/settings.ts` and `themeEngine.service.ts` by enforcing strict 6-layer precedence:
1. Core fallback tokens
2. Inherited schema default fallbacks
3. Parent manifest tokens
4. Child manifest tokens
5. Explicit published administrator customizations
6. Explicit draft preview customizations

## 3. Update Ordering
When updating both a parent theme and child theme together, the planner orders the parent theme first and re-verifies child compatibility against the projected parent version.
