# cPanel Deployment Preparation

Refer to `docs/deployment.md` for full step-by-step instructions.

Release packages created in Phase 17 will exclude `.env`, development logs, and private storage files, and will include:
- `dist/` (compiled Express backend + `dist/public/` static React bundle)
- `backend/database/migrations/` and `backend/database/seeds/`
- `package.json` and `package-lock.json`
