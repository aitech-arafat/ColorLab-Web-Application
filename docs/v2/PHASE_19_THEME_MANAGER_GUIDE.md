# Phase 19 — Appearance & Theme Manager Guide

The WordPress-inspired Appearance Manager is mounted inside the isolated Admin Panel at `<ADMIN_BASE_PATH>/appearance` (`frontend/src/pages/admin/themes/AppearanceManagerView.tsx`), lazy-loaded as a dedicated chunk (`AppearanceManagerView-*.js`), and available in **English and বাংলা**.

## Navigation & Access Control
Requires any of: `themes.view`, `themes.customize`, or `themes.manage`.
Action buttons enforce granular backend permissions:
- **Install / Upload ZIP:** `themes.install`
- **Activate / Switch:** `themes.activate` / `themes.switch`
- **Uninstall:** `themes.uninstall`
- **Edit / Publish / Reset Customizer:** `themes.customize`
- **Live Preview:** `themes.preview`
- **Health Checks:** `themes.health`
- **Activity History:** `themes.view_history`

## Tabs
1. **Themes:** Lists active, installed, and filesystem-discovered themes with preview cards, classification badges (`protected_fallback`, `child`, etc.), parent/child indicators, Details drawer, Install, Live Preview, Activate/Switch, and safe Uninstall actions.
2. **Customize:** Grouped live Customizer (`identity`, `colors`, `typography`, `layout`, `header`, `footer`, `cards`, `buttons`, `spacing`, `custom_css`) with Draft Save, Publish Live, Discard Draft, Reset to Defaults, unsaved-change indicator, and Desktop/Tablet/Mobile preview iframe.
3. **Add New Theme:** Upload a signed `.zip` theme package to inspect its full validation report (file count, size, SHA-256 checksums, Ed25519 signature trust status, core compatibility, parent & module checks) before explicitly installing from staging into `inactive` state.
4. **Theme Health:** Displays per-theme checks (`manifest_valid`, `core_compatibility`, `inheritance`, `module_dependencies`, `design_tokens`, restart/rebuild flags).
5. **Theme Activity:** Chronological audit log of installs, switches, rollbacks, previews, and Customizer publications.
