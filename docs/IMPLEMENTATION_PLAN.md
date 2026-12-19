# CampusBite — Implementation Plan

> Generated in Phase 0 after inspecting the workspace, `skill.md`, `CampusBite_Prototype_Feature_Requirements.pdf`, and `CampusBite_Swiggy_Integration_Guide.pdf`.

## 1. Repository Reconnaissance Summary

- **Workspace**: `c:\Users\win11\swiggy_casecomp`
- **Current State**: Clean, empty repository (only `.git` initialized; no existing source files, `package.json`, `.env`, or MCP configs).
- **Available Runtime**: Node.js `v24.13.0`, npm `11.6.2`, pnpm, Python 3.12, Git `2.53.0`.
- **Built-in Persistence**: Node 24 native `node:sqlite` (`DatabaseSync`) verified available — supports WAL mode, foreign keys, CHECK/UNIQUE constraints, prepared statements, and `BEGIN IMMEDIATE` transactions with zero native addon compilation risk on Windows.
- **External Integrations Check**:
  - No `.env` or Swiggy credentials exist.
  - No Swiggy MCP tool or `search_menu` schema is present in this workspace or tool environment.
  - **Consequence**: Implement a strict `FoodCommerceProvider` adapter boundary with `SwiggyFoodProvider` (safe stub returning explicit `unavailable` unless verified endpoint/tool config is supplied) and `DemoFoodProvider` (deterministic seeded restaurants/menus and simulated order release). All Swiggy capabilities will be honestly documented in `docs/SWIGGY_INTEGRATION.md` as `DEMO` or `UNAVAILABLE`.

## 2. Target Architecture (Modular Monolith)

Following `skill.md` Section 3:

- **Frontend** (`src/`): React + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query + Recharts + Zod + Lucide icons.
  - Student App (mobile-first responsive)
  - Restaurant Partner Dashboard (desktop sidebar layout)
  - Operations Dashboard (desktop sidebar layout with prominent simulated-dispatch notice)
- **Backend** (`server/`): Node.js + Express + TypeScript + Zod + `node:sqlite`.
  - Modules: `auth`, `students`, `campuses`, `restaurants`, `menus`, `discovery`, `slots`, `bookings`, `meal-passes`, `scheduled-meals`, `orders`, `payments`, `restaurant-operations`, `batching`, `delivery-partners`, `analytics`, `notifications`, `audit`, `integrations/swiggy`, `integrations/demo`.
  - Single canonical SQLite database (`data/campusbite.db`) shared by all three interfaces.
  - Money stored exclusively in integer paise (`*_minor`, INR).
  - IANA timezone (`Asia/Kolkata`) stored per campus; cutoffs calculated and displayed in campus timezone.
- **Security & Integrity**:
  - Password hashing with `scrypt` + HMAC-SHA256 signed session tokens (`httpOnly` cookie + Bearer fallback).
  - Role-based access control (`student`, `restaurant_partner`, `operations_admin`, `platform_admin`) and strict IDOR ownership checks on backend routes.
  - Idempotency keys (`idempotency_keys` table) on bookings, meal-pass purchase, skip, reschedule, and batch creation.
  - Explicit state machines for Orders, Meal Passes, Scheduled Meals, and Batches; every transition logged in `status_events`.
  - Atomic `BEGIN IMMEDIATE` transactions for slot capacity reservation, meal skips/reschedules, and batch membership assignment.

## 3. Canonical Database Tables

1. `users` (auth identity & role)
2. `campuses`
3. `hostels` (delivery points)
4. `students`
5. `restaurants`
6. `menu_items`
7. `delivery_slots`
8. `orders`
9. `order_items` (with name & unit price snapshots)
10. `meal_passes`
11. `scheduled_meals`
12. `payments`
13. `batches`
14. `batch_orders` (with active uniqueness enforced)
15. `delivery_partners`
16. `status_events` (audit log)
17. `notifications` (simulated meal/order reminders)
18. `integration_events`
19. `idempotency_keys`

## 4. Configurable Demo Policies & Defaults

| Policy | Demo Default | Notes |
| --- | --- | --- |
| Campus timezone | `Asia/Kolkata` (IST, UTC+5:30) | Stored on `campuses.timezone` |
| Lunch delivery windows | `12:30–13:00`, `13:00–13:30` | Configurable per slot row |
| Dinner delivery windows | `19:30–20:00`, `20:00–20:30` | Configurable per slot row |
| Scheduled meal skip cutoff | **2 hours** before slot `start_at` | Configurable via `config/policies.ts` (`SKIP_CUTOFF_MINUTES`) |
| Meal reschedule cutoff | **2 hours** before slot `start_at` | Same configurable constant |
| Scheduled order release lead | **45 minutes** before slot `start_at` | Used by simulated release job |
| Max orders per batch | **6 orders** | Configurable via `MAX_BATCH_SIZE` |
| Batch window compatibility | Same restaurant + same hostel + same slot | Conservative rule per `skill.md` Section 9.2 |
| Pass pricing (demo INR) | 5-day: Lunch ₹549, Dinner ₹599, Both ₹1,049; 7-day: Lunch ₹749, Dinner ₹819, Both ₹1,399 | Illustrative demo pricing; includes pass discount |
| Taxes & fees (CampusSlot) | 5% GST, ₹15 delivery fee (waived to ₹0 for demo pass redemptions) | Calculated server-side only |
| Refund / skip rule | Skipped meals before cutoff restore 1 credit to balance (`status = 'skipped'`); historical row retained | Clearly disclosed pre-purchase & at skip dialog |

## 5. Phased Execution Plan

- **Phase 0**: Inspect repo, write `docs/IMPLEMENTATION_PLAN.md`.
- **Phase 1**: Project scaffolding (`package.json`, TypeScript configs, Vite, Tailwind), shared types & state machines, SQLite schema + migrations + deterministic seed/reset script, auth & RBAC middleware, shared UI shell & design tokens.
- **Phase 2**: Provider adapter (`SwiggyFoodProvider`, `DemoFoodProvider`, `ProviderRouter`), student onboarding/profile, home screen, restaurant discovery & menu, cart, delivery slots, transactional CampusSlot booking with idempotency, confirmation & tracking.
- **Phase 3**: Restaurant partner dashboard (overview, incoming/scheduled orders, filters, order detail, accept/reject with reason, preparing/ready transitions, demand & forecast separation, meal-pass commitments).
- **Phase 4**: Exam Week Meal Pass (5-day/7-day, lunch/dinner/both, quote & policy terms, demo payment adapter, transactional pass + scheduled meal generation, meal calendar, skip/reschedule with cutoff enforcement, reminders, subscription history & renewal).
- **Phase 5**: Operations dashboard (overview, hostel/slot demand, filters, explainable deterministic batch preview, batch creation, simulated rider assignment, batch lifecycle, impact analytics with formulas & assumptions).
- **Phase 6**: Comprehensive tests (unit, integration, concurrency race, edge cases, role permissions, E2E scenarios 1–3), UI polish, error/loading/empty states, accessibility, lint, typecheck, production build.
- **Phase 7**: Resettable seed verification, demo accounts, documentation (`README.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `API.md`, `SWIGGY_INTEGRATION.md`, `DEMO_WALKTHROUGH.md`, `DECISIONS.md`), production start smoke test.

## 6. Key Risks & Mitigations

- **Swiggy live access absent**: Mitigated via explicit provider capability registry (`DEMO` / `UNAVAILABLE`), clean adapter boundary, and prominent UI provenance badges.
- **Race conditions on final slot**: Mitigated with SQLite `BEGIN IMMEDIATE` + atomic conditional `UPDATE delivery_slots SET reserved_count = reserved_count + 1 WHERE id = ? AND reserved_count < capacity AND status = 'open'`.
- **Double submits / duplicate passes**: Mitigated via `idempotency_keys` table checked inside the transaction.
- **Cross-dashboard inconsistency**: Eliminated by deriving all three dashboards strictly from the same canonical SQLite tables.
- **Node 24 `node:sqlite` experimental warning**: Accepted cleanly; DB layer is isolated in `server/db/` for straightforward future swap to PostgreSQL/Supabase.
