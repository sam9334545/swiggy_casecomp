# CampusBite

> **Your campus. Your schedule. Your meals.**
>
> CampusBite turns scattered student food orders into planned campus demand — helping students plan meals, restaurants prepare ahead, and delivery operations coordinate more intelligently.

> **Disclaimer:** CampusBite is an independent competition prototype built with synthetic demo data (`NIT Jamshedpur` / `Hostel B` as illustrative seed data). It is **not** officially affiliated with, owned by, or endorsed by Swiggy. All payments, rider assignments, scheduled order releases, and operations dispatch actions in this build are **simulated**.

---

## Quick Start

### Prerequisites
- Node.js **24+** (uses built-in `node:sqlite`)
- npm **10+**

### Install & Run
```bash
npm install
cp .env.example .env      # optional; safe demo defaults work out of the box
npm run db:reset          # creates & seeds ./data/campusbite.db
npm run dev               # starts API (:4000) + Vite web (:5173)
```

Open **http://localhost:5173** in your browser.

### Production Build & Start
```bash
npm run build
npm run start             # serves API + built UI on http://localhost:4000
```

### Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Run Express API + Vite dev server concurrently |
| `npm run build` | Build frontend (`dist/`) and server (`dist-server/`) |
| `npm run start` | Start production server serving API & static bundle |
| `npm run db:seed` | Seed database only if empty |
| `npm run db:reset` | Wipe all tables and re-seed fresh synthetic demo data |
| `npm test` | Run Vitest unit + integration + concurrency + RBAC tests |
| `npm run typecheck` | Typecheck frontend, shared, and server TS configs |
| `npm run lint` | Run ESLint across `src`, `server`, `shared` |

---

## Demo Accounts (Local Prototype Only)

Use the one-click **Demo Login** buttons on `/login` or sign in with:

| Role | Email | Password | Portal |
| --- | --- | --- | --- |
| Student (Hostel B) | `aarav.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| Student (Hostel A) | `priya.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| Student (Hostel B) | `rohan.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| Restaurant Partner (CampusSpice) | `campus.kitchen@demo.campusbite.local` | `DemoPartner123!` | `/restaurant` |
| Restaurant Partner (Bowl Republic) | `bowl.republic@demo.campusbite.local` | `DemoPartner123!` | `/restaurant` |
| Operations Admin (Simulated) | `ops.admin@demo.campusbite.local` | `DemoOps123!` | `/operations` |

All accounts authenticate through real backend sessions (`scrypt` + HMAC-SHA256 signed cookies/Bearer tokens) with RBAC enforced on every API route.

---

## Environment Variables

See `.env.example`:

- `APP_ENV` (`development` | `production`)
- `PORT` (default `4000`)
- `DATABASE_PATH` (default `./data/campusbite.db`)
- `AUTH_SECRET` (set a strong secret in any deployed environment)
- `FOOD_PROVIDER` (`demo` | `swiggy` — currently runs `DemoFoodProvider` unless verified MCP tool bindings exist)
- `SWIGGY_MCP_ENABLED` / `SWIGGY_MCP_ENDPOINT` / `SWIGGY_MCP_TOKEN` (placeholders only; never commit secrets)
- `PAYMENT_MODE` (`demo`)
- `NOTIFICATION_MODE` (`demo`)

---

## Documentation Index

- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) — Phase 0 reconnaissance & plan
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Modular monolith & integration boundaries
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — Canonical relational schema & ERD
- [`docs/API.md`](docs/API.md) — REST API contract & RBAC matrix
- [`docs/SWIGGY_INTEGRATION.md`](docs/SWIGGY_INTEGRATION.md) — Verified vs Demo vs Unavailable capabilities
- [`docs/DEMO_WALKTHROUGH.md`](docs/DEMO_WALKTHROUGH.md) — Step-by-step guide for the 3 mandatory scenarios
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Assumptions, configurable policies & trade-offs

---

## Known Limitations & Future Production Requirements

1. **Swiggy MCP / Live APIs**: No verified `search_menu` tool schema or credentials exist in this workspace. All discovery, menus, orders, and tracking use `DemoFoodProvider`.
2. **Future Scheduled Order Release**: CampusBite owns all future slots and meal schedules; actual timed release to a partner ordering API requires Swiggy approval and official order-placement endpoints.
3. **Payments & Settlements**: Prepaid meal-pass credits, refunds, GST invoicing, and restaurant payouts are simulated locally via `demo_payments`.
4. **Operations & Dispatch**: Rider assignment and route/cost comparisons are deterministic prototype simulations — not connected to Swiggy internal restaurant, rider, or dispatch systems.
5. **Database Migration for Scale**: Local prototype uses Node 24's built-in `node:sqlite` (`WAL` + `BEGIN IMMEDIATE`). Production should migrate the isolated `server/db/` layer to PostgreSQL / Supabase PostgreSQL.
