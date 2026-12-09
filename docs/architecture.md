# ColorLab Printers — Architecture Documentation

## Current Status (Phase 01)
- **Pattern:** Modular Monolith (React SPA + Express REST API)
- **Frontend:** React, TypeScript, Vite, Tailwind CSS v4, React Router (`frontend/`)
- **Backend:** Node.js, Express.js, TypeScript (`backend/`)
- **Database Target:** MySQL / MariaDB via `mysql2/promise` (`InnoDB`, `utf8mb4`)
- **API Prefix:** `/api/v1`

## Implemented Endpoints (Phase 01)
- `GET /api/v1/health` — Process liveness check (no database query).
- `GET /api/v1/ready` — Real MySQL readiness (`SELECT 1`); returns HTTP `503` when unconfigured or unreachable.
- `GET /api/v1/system/overview` — Non-sensitive business metadata, language support, and phase/install flags.

## Security & Precision Foundations
- Zod environment validation (`backend/src/config/env.ts`) and request validation middleware (`backend/src/middleware/validate.ts`).
- Bounded in-memory API rate limiter (`backend/src/middleware/security.ts`) requiring no Redis.
- Decimal-safe money helpers via `decimal.js` (`backend/src/utils/decimal.ts`).
- Parameterized query wrappers, `withTransaction` connection lifecycle management, and identifier allowlisting (`backend/src/config/database.ts`).
