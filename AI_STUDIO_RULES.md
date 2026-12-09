# ColorLab Printers — Persistent Development Rules

1. **Project Name**: Always `ColorLab Printers`. Never rename.
2. **Blueprint Authority**: `ColorLab_Printers_Master_Blueprint.md` is the single source of truth for scope, workflows, and 18 controlled phases.
3. **Architecture**: Modular Monolith — React + TypeScript + Vite + Tailwind CSS frontend (`frontend/`) and Express.js + TypeScript REST API (`/api/v1`) backend (`backend/`).
4. **Database**: MySQL (`InnoDB`, `utf8mb4`, `mysql2/promise` parameterized queries). Never substitute Firebase, Supabase, Firestore, PostgreSQL, or SQLite. Never expose database credentials to the browser.
5. **No Fabricated Data**: Never insert or display fake business prices, orders, customer records, inventory balances, or financial entries as real data. Report database readiness honestly via `/api/v1/ready`.
6. **Financial Precision**: Use `decimal.js` and `DECIMAL(12,2)` columns for BDT (`৳`) calculations on the backend. Never trust frontend-submitted prices or permissions.
7. **Bilingual Support**: Support English and বাংলা across UI labels, validation messages, and product data with crisp Bengali typography.
8. **Brand Palette**: Navy `#142B4A`, Orange `#F28C28`, Light Gray `#F7F8FA`.
