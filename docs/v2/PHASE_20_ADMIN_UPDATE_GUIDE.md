# ColorLab Printers V2.0 — Phase 20: Administrator Update Guide

## 1. Accessing the Update Center
Open your configured administrator shell (`ADMIN_BASE_PATH`) and navigate to **System → Updates** (`/updates`). You can also jump directly using **Check Updates** links inside **Module Manager** and **Appearance Manager**.

## 2. Tabs in Updates Manager
1. **Overview:** Live version summary (running, installed, expected, latest migration, actual applied schema), remote repository status, maintenance/lock banners, and pending recovery count.
2. **Core Updates:** ColorLab Printers Core status and assisted manual cPanel release workflow.
3. **Module Updates:** Built-in vs external module update strategies, compatibility, and release details.
4. **Theme Updates:** Protected fallback vs declarative/child theme updates preserving customizations.
5. **Manual ZIP Update:** Drag/select a signed `.zip` update package, run security validation, stage it, generate an update plan, and execute after explicit confirmation.
6. **Update History:** Chronological record of update operations, states, step breakdowns, and error messages.
7. **Update Settings:** Configure release channel (`stable` default), check frequency (`manual` default), retention counts, maintenance behavior, trusted publishers, and remote HTTPS providers.
8. **Recovery:** Inspect interrupted or DDL-risk operations, review manual guidance, resolve recovery records, clear stale locks, or disable maintenance mode once health checks pass.

## 3. Permissions Required
All update endpoints enforce `updates.*` RBAC permissions (`updates.view`, `updates.check`, `updates.core`, `updates.modules`, `updates.themes`, `updates.manual_upload`, `updates.providers`, `updates.publishers`, `updates.settings`, `updates.history`, `updates.recovery`), reusing `modules.update` and `themes.update` where applicable.
