<div align="center">

# CampusBite × Swiggy

**Your campus. Your schedule. Your everyday ghar-ka-khana.**

A full-stack case competition prototype proposing **CampusSlot**, **Exam Week Meal Pass**, and **Tiffin Wala** as native recurring-meal experiences — connecting students, partner restaurants, verified local Tiffin Uncles, and delivery operations through one shared canonical backend.

[**Live Frontend (Vercel)**](https://swiggycasecomp.vercel.app) · [**Watch Demo Video**](https://swiggycasecomp.vercel.app/demo-video.html) · [**Download MP4**](https://raw.githubusercontent.com/sam9334545/swiggy_casecomp/main/public/demo/campusbite-demo.mp4) · [**Architecture**](#system-architecture) · [**Screenshots**](#feature-showcase)

</div>

> **Disclaimer:** CampusBite is an independent competition prototype built with synthetic demo data (`NIT Jamshedpur`, `Hostel A–D` as illustrative campus seed data). It is **not** officially affiliated with, owned by, or endorsed by Swiggy. Payments, rider assignments, scheduled order releases, container deposits, and operations dispatch actions in this build are **simulated**. Live Swiggy Food MCP connectivity is wired behind a separate adapter and only operates when explicitly authenticated in `SWIGGY_MCP` mode.

---

## Demo Walkthrough Video

<div align="center">

<a href="https://swiggycasecomp.vercel.app/demo-video.html">
  <img src="public/demo/demo-poster.jpg" alt="Watch the CampusBite x Swiggy Full Walkthrough Video (3m 27s)" width="92%" />
</a>

**3m 27s · 1280×720 HD · Voiceover Narration + Burned-In Subtitles · 13 Live Chapters**

[**▶ Watch in Browser (with Chapters)**](https://swiggycasecomp.vercel.app/demo-video.html) &nbsp;·&nbsp; [**⬇ Download MP4 (7.96 MB)**](https://raw.githubusercontent.com/sam9334545/swiggy_casecomp/main/public/demo/campusbite-demo.mp4) &nbsp;·&nbsp; [**⬇ Subtitles (.srt)**](public/demo/campusbite-demo.srt)

*Live end-to-end localhost recording: Problem–Solution Fit → Student Profile → CampusSlot real booking (`CB-606604`) → 7-Day Exam Week Meal Pass + Skip/Confirm Skip → Tiffin Wala & Tiffin Score (97/100) → TiffinLoop → Live Swiggy Food MCP (`SWIGGY_MCP • 20 tools • 10 live restaurants`) → Partner Kitchen Accept → Tiffin Uncle Prep → Operations Wave Charts, Batch Planner & Provider Approval.*

</div>

---

## Table of Contents

1. [Product Vision](#product-vision)
2. [Feature Showcase](#feature-showcase)
   - [Landing & Multi-Role Demo Access](#1-landing--multi-role-demo-access)
   - [Interactive Guardian Agent (12-Step Guided Tour)](#2-interactive-guardian-agent)
   - [Student Home Hub](#3-student-home-hub)
   - [CampusSlot — Scheduled Hostel Windows](#4-campusslot--scheduled-hostel-windows)
   - [Exam Week Meal Pass](#5-exam-week-meal-pass)
   - [Tiffin Wala Marketplace & Tiffin Score](#6-tiffin-wala-marketplace--tiffin-score)
   - [Tiffin Uncle Detail & Subscription Builder](#7-tiffin-uncle-detail--subscription-builder)
   - [TiffinLoop — Reusable Steel Containers](#8-tiffinloop--reusable-steel-containers)
   - [Restaurant Partner Portal](#9-restaurant-partner-portal)
   - [Tiffin Uncle Kitchen Portal](#10-tiffin-uncle-kitchen-portal)
   - [Operations Overview & Interactive Analytics](#11-operations-overview--interactive-analytics)
   - [Deterministic Operations Batch Planner](#12-deterministic-operations-batch-planner)
3. [Core Business Logic & Data Integrity](#core-business-logic--data-integrity)
4. [Swiggy MCP Integration Status](#swiggy-mcp-integration-status)
5. [Tech Stack](#tech-stack)
6. [Demo Accounts](#demo-accounts-local--prototype-only)
7. [Quick Start](#quick-start)
8. [Deployment (Vercel + Docker / Render / Koyeb / HF Spaces)](#deployment)
9. [Environment Variables](#environment-variables)
10. [Scripts & Verification](#scripts--verification)
11. [Documentation Index](#documentation-index)
12. [Known Limitations & Production Roadmap](#known-limitations--production-roadmap)
13. [System Architecture](#system-architecture)

---

## Product Vision

Students do not eat randomly — they eat around classes, exams, hostel mess gaps, and monthly budgets. CampusBite turns scattered one-off food orders into **predictable, scheduled campus demand** across three complementary offerings:

| Pillar | Problem Solved | Key Differentiator |
| --- | --- | --- |
| **CampusSlot** | Peak-hour rush and unpredictable delivery times | Book a future hostel delivery window with real transactional slot capacity and live shared counts |
| **Exam Week Meal Pass** | Decision fatigue and repeated checkout during exams | 5-day or 7-day lunch/dinner plans with auto-generated calendars and 2-hour IST skip/reschedule cutoffs |
| **Tiffin Wala** | Daily budget and craving for reliable homemade food | Verified local *Tiffin Uncles*, weighted **Tiffin Score (0–100)**, **First Bite** trial meals, **Group Tiffin**, and **TiffinLoop** reusable steel dabbas |

**Why it matters:** Every confirmed order, pass commitment, skip, container return, and batch runs against **one shared canonical database** — so students, partner kitchens, Tiffin Uncles, and operations see the exact same truth in real time.

---

## Feature Showcase

All screenshots below are real 1440×900 captures rendered directly from the running CampusBite prototype.

### 1. Landing & Multi-Role Demo Access
A Swiggy-inspired orange-and-white entry page featuring **CampusSlot** and **Exam Meal Pass** previews alongside instant one-click demo logins (Student, Restaurant Partner, Tiffin Uncle, Operations Admin) plus standard Email Sign In / Sign Up flows.

![CampusBite Landing and Multi-Role Demo Login](docs/screenshots/01-login-hero.png)

---

### 2. Interactive Guardian Agent
An animated, orange-and-white mascot guide built directly into the app that walks first-time users and judges through **12 sequential hands-on steps** — starting on **Student Profile**, completing every student feature (CampusSlot, Meal Pass, Calendar, Tiffin Wala, TiffinLoop), and then switching roles into Partner Kitchen, Tiffin Uncle, and Operations. Highlights exact buttons with a pulsing ring, bouncing pointer sticker, spotlight veil, progress bar, modal awareness (`Confirm Skip`), and Account dropdown targeting.

![Interactive Guardian Agent Welcome Curtain](docs/screenshots/02-guardian-welcome.png)

---

### 3. Student Home Hub
Brings all three flagship offerings together (**CampusSlot**, **Exam Meal Pass**, and the featured **Tiffin Wala — Your Everyday Ghar Ka Khana** hero), paired with a circular cuisine strip, open delivery slots for the student's hostel, and nearby campus restaurants.

![Student Home Hub with CampusSlot, Exam Meal Pass, and Tiffin Wala](docs/screenshots/03-student-home.png)

---

### 4. CampusSlot — Scheduled Hostel Windows
Students browse campus restaurants and menus, add dishes to their cart, pick a hostel delivery point and future window, view live remaining slot capacity (clearly labeled as demo data), and confirm atomically with server-side pricing and idempotency keys. Orders propagate immediately to the Partner Kitchen and Operations dashboards.

![CampusSlot Ordering and Future Delivery Windows](docs/screenshots/04-campusslot.png)

---

### 5. Exam Week Meal Pass
Students configure a **5-day or 7-day** plan covering lunch, dinner, or both, pick a partner kitchen and preferred delivery windows, inspect price/cutoff/refund rules before demo payment, and automatically generate individual scheduled meal records with **2-hour IST skip & reschedule enforcement**.

![Exam Week Meal Pass Configurator](docs/screenshots/05-meal-pass.png)

---

### 6. Tiffin Wala Marketplace & Tiffin Score
A dedicated marketplace strictly for **operations-approved local kitchens** (*Tiffin Uncles*). Pending kitchens never appear in student discovery. Students can filter by hostel, diet, meal type, search query, and sort transparently by **Tiffin Score (0–100)**. New providers with insufficient verified data are honestly labeled `New` rather than penalized as zero.

![Tiffin Wala Verified Providers Marketplace](docs/screenshots/06-tiffin-explore.png)

---

### 7. Tiffin Uncle Detail & Subscription Builder
Displays each provider's story, independent hygiene verification badge, **5-metric weighted Tiffin Score breakdown** (`Food Quality 30%`, `Hygiene 25%`, `Delivery Consistency 20%`, `Meal Accuracy 15%`, `Container Return 10%`), Monday–Sunday rotating menu, **First Bite Trial** purchase (unlocking a 10% subscription offer after verified feedback), and an interactive Daily / 7-Day / 30-Day **Tiffin Pass** configurator with optional TiffinLoop steel dabba deposit.

![Tiffin Uncle Detail, Score Intelligence, and Subscription Builder](docs/screenshots/07-tiffin-provider.png)

---

### 8. TiffinLoop — Reusable Steel Containers
Tracks every reusable stainless-steel tiffin through its full lifecycle (`available → assigned → prepared → dispatched → delivered → return_requested → collected → returned_to_provider → cleaning → ready_for_reuse`). Students earn **Green Points** and build return streaks; refundable deposits (illustrative `₹150`) are **strictly gated** on confirmed return and sanitization — never refunded simply upon meal delivery.

![TiffinLoop Reusable Steel Container Tracking](docs/screenshots/08-tiffin-loop.png)

---

### 9. Restaurant Partner Portal
Designed with a sweeping orange–peach–cream wave backdrop, floating white KPI cards with pastel icon badges (all **clickable** — **Awaiting Action** opens the queue pre-filtered to `booked` and `awaiting_restaurant` orders), an interactive **Confirmed vs Forecast Demand by Slot** stacked bar chart (`All` / `Confirmed` / `Forecast` pill toggle), and **Prep Quantities by Menu Item** with dish thumbnails and separate `slot` vs `pass` counts.

![Restaurant Partner Portal Overview with Wave Analytics](docs/screenshots/09-partner-dashboard.png)

---

### 10. Tiffin Uncle Kitchen Portal
Dedicated provider workspace strictly isolated by RBAC (`tiffin_provider` only — ordinary restaurant partners cannot access it). Tiffin Uncles advance upcoming subscriber meals through `scheduled → preparing → packed → ready → dispatched → delivered`, edit future weekly rotating menus without rewriting delivered history snapshots, manage TiffinLoop returns, and adjust daily meal capacity.

![Tiffin Uncle Kitchen Portal](docs/screenshots/10-tiffin-uncle-portal.png)

---

### 11. Operations Overview & Interactive Analytics
Features the same warm Swiggy orange–cream–white wave design paired with a cursor-reactive ambient dot/spotlight background, four gradient-accent KPI cards, an interactive **Demand by Hostel** bar chart (`Grouped` / `Stacked` toggle + percentage share strip), and a **chronologically sorted Demand by Delivery Window** chart (`Curve` Area / `Bars` toggle + peak-slot callout). Includes a clear prototype disclaimer noting simulated dispatch.

![Operations Overview with Interactive Orange Cream Charts](docs/screenshots/11-operations-overview.png)

---

### 12. Deterministic Operations Batch Planner
Zero fake "AI" labels. Uses conservative, explainable rules to group **only** active unbatched orders from the **same restaurant**, **same destination hostel**, and **same delivery window** (up to configured batch capacity). Explicitly lists every **excluded incompatible order** with its exact exclusion reason before creating a persisted batch and assigning a simulated rider.

![Deterministic Operations Batch Planner](docs/screenshots/12-operations-batch-planner.png)

---

## Core Business Logic & Data Integrity

All critical invariants live server-side in modular services and SQLite transactions — never solely in React state:

- **Transactional slot capacity:** CampusSlot bookings execute inside `BEGIN IMMEDIATE` transactions to prevent overbooking when two students race for the final slot.
- **Idempotency keys:** Duplicate booking, meal-pass purchase, and skip requests return the original persisted result rather than double-charging or double-crediting.
- **Server-side pricing & snapshots:** Money is stored in **integer paise** (`INR`); dish names and prices are snapshotted into `order_items` / `tiffin_subscription_meals` so future menu edits never corrupt historical orders.
- **Explicit state machines:** Orders, batches, subscriptions, meals, and TiffinLoop containers only move through validated transitions recorded in immutable status/audit history.
- **Configurable timezone cutoffs:** Skip and reschedule rules evaluate against the campus timezone (`Asia/Kolkata` / IST) and reject post-cutoff mutations with clear next-step explanations.
- **Verified Tiffin Score engine:** Only completed verified orders can submit reviews (no self-rating, no duplicates); hygiene verification requires an independent admin record; missing categories are excluded honestly rather than scored as zero.
- **Return-gated container deposits:** TiffinLoop deposits stay `held` until the provider or ops confirms collection, return, and sanitization.
- **Selective city/campus launches:** Operations can toggle markets (`Jamshedpur` active; `Kota`, `Delhi`, `Bengaluru`, `Pune` inactive pilot/waitlist examples).

---

## Swiggy MCP Integration Status

CampusBite enforces a strict provider adapter boundary so live and simulated capabilities are never conflated:

| Capability | Mode / Status | Notes |
| --- | --- | --- |
| Swiggy Food MCP Client (`server/integrations/swiggy/`) | **LIVE VERIFIED (local OAuth)** | Streamable HTTP, OAuth 2.1 + PKCE (`S256`), RFC 7591 DCR against `https://mcp.swiggy.com/food` |
| `get_addresses`, `search_restaurants`, `search_menu`, `get_restaurant_menu` | **LIVE VERIFIED (localhost)** | Auto-resolves `addressId` for `search_menu`; 20 tools discovered via `tools/list` |
| Cart, coupon, order, tracking route wrappers | **WIRED (gated)** | `POST /food/order` explicitly requires `confirmOrder: true`; strict mode never silently falls back to mock data |
| Public hosted deployments (`render`/`koyeb`/`hf`) | **MOCK** | Public live Swiggy MCP requires Swiggy Builders Club production access (demo video + approved HTTPS redirect URI) |
| CampusSlot future scheduling, Exam Week Meal Pass | **DEMO (CampusBite-owned)** | Future scheduled order release is simulated locally |
| Tiffin Wala, Tiffin Score, TiffinLoop, Group Tiffin | **DEMO (CampusBite-owned)** | Proposed new native capabilities beyond existing food ordering |
| Payments, rider assignment, batch dispatch | **SIMULATED** | Local `demo_payments` and deterministic prototype dispatch |

See [`docs/SWIGGY_INTEGRATION.md`](docs/SWIGGY_INTEGRATION.md) and [`docs/SWIGGY_MCP_PHASE1.md`](docs/SWIGGY_MCP_PHASE1.md) for full details.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, TanStack Query v5, Recharts, Lucide React |
| **Backend** | Node.js 24+, Express 4, TypeScript, Zod, `cookie-parser`, `cors`, `@modelcontextprotocol/sdk` |
| **Database** | Built-in `node:sqlite` (`WAL` mode, foreign keys, `BEGIN IMMEDIATE` transactions) — single isolated `server/db/` layer ready to swap for PostgreSQL |
| **Auth & Security** | `scrypt` password hashing, HMAC-SHA256 signed tokens (`HttpOnly` cookies + `Bearer` fallback for cross-origin), encrypted MCP credential store, strict server-side RBAC |
| **Testing & Quality** | Vitest, Supertest, ESLint 9, TypeScript strict checking (`tsconfig.json` + `tsconfig.server.json`) |
| **Deployment** | Vercel (static Vite frontend + `vercel.json` SPA rewrites) + Render (`render.yaml`) / Koyeb / Hugging Face Spaces (`Dockerfile`, `node:24-slim`) |

---

## Demo Accounts (Local & Prototype Only)

Use the one-click **Demo Login** cards on `/login`, switch seamlessly from the top-right **Account** menu, or sign in with:

| Role | Email | Password | Default Portal |
| --- | --- | --- | --- |
| **Student** (Hostel B — Aarav) | `aarav.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| **Student** (Hostel A — Priya) | `priya.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| **Student** (Hostel B — Rohan) | `rohan.student@demo.campusbite.local` | `DemoStudent123!` | `/student` |
| **Restaurant Partner** (CampusSpice) | `campus.kitchen@demo.campusbite.local` | `DemoPartner123!` | `/restaurant` |
| **Restaurant Partner** (Bowl Republic) | `bowl.republic@demo.campusbite.local` | `DemoPartner123!` | `/restaurant` |
| **Tiffin Uncle** (Maa Annapurna) | `annapurna.tiffin@demo.campusbite.local` | `DemoTiffin123!` | `/tiffin-uncle` |
| **Operations Admin** (Simulated) | `ops.admin@demo.campusbite.local` | `DemoOps123!` | `/operations` |

---

## Quick Start

### Prerequisites
- **Node.js 24+** (uses built-in `node:sqlite`)
- **npm 10+**

### Run Locally
```bash
git clone https://github.com/sam9334545/swiggy_casecomp.git
cd swiggy_casecomp
npm install
cp .env.example .env      # optional — safe demo defaults work out of the box
npm run db:reset          # creates & seeds ./data/campusbite.db with synthetic demo data
npm run dev               # starts Express API (:4000) + Vite web app (:5173)
```

Open **http://localhost:5173** (API health check: **http://localhost:4000/api/health**).

### Production Build & Start (Single Server)
```bash
npm run build             # builds frontend (dist/) and backend (dist-server/)
npm start                 # serves API + static frontend on http://0.0.0.0:4000
```

---

## Deployment

This repo is configured for **split hosting** (Vercel frontend + persistent Node 24 backend):

- **Frontend (Vercel):**
  - Includes [`vercel.json`](vercel.json) SPA rewrite (`/(.*) → /index.html`) so deep links like `/student/profile`, `/tiffin-uncle`, and `/operations` work on refresh.
  - Set **only** `VITE_API_BASE_URL=https://<your-backend-url>` (no trailing slash) in Vercel → Settings → Environment Variables, then redeploy. **Never** place `AUTH_SECRET` or backend secrets in Vercel.
- **Backend (Render / Koyeb / Hugging Face Spaces / Railway):**
  - [`render.yaml`](render.yaml) configures Node 24, `npm install --include=dev && npm run build:server`, `npm start`, `/api/health`, auto-generated `AUTH_SECRET`, and `ALLOWED_ORIGINS`.
  - [`Dockerfile`](Dockerfile) (`node:24-slim`, default port `7860`) runs cleanly on **Koyeb**, **Hugging Face Spaces (Docker)**, or any container host.
  - Startup automatically runs `seedDatabase(db, { reset: false })`, so ephemeral `/tmp/campusbite.db` resets always re-seed fresh demo data cleanly.

---

## Environment Variables

See [`.env.example`](.env.example) for the complete template. Never commit `.env` or encrypted OAuth tokens.

| Variable | Side | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Frontend (Vercel) | Public HTTPS origin of the backend API (empty string locally via Vite proxy) |
| `NODE_ENV` / `APP_ENV` | Backend | `development` or `production` (enables `SameSite=None; Secure` cookies in production) |
| `PORT` | Backend | HTTP port (default `4000` locally, `7860` in Docker) |
| `DATABASE_PATH` | Backend | SQLite file path (e.g. `./data/campusbite.db` or `/tmp/campusbite.db`) |
| `AUTH_SECRET` | Backend | Secret key for HMAC-SHA256 session tokens (**keep private**) |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS allowlist (e.g. `https://swiggycasecomp.vercel.app,http://localhost:5173`) |
| `PAYMENT_MODE` / `NOTIFICATION_MODE` | Backend | `demo` |
| `SWIGGY_INTEGRATION_MODE` | Backend | `MOCK` (public hosting default) or `SWIGGY_MCP` (authorized local OAuth only) |

---

## Scripts & Verification

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run Express API (`:4000`) and Vite dev server (`:5173`) concurrently |
| `npm run build` | Build both `dist/` (Vite) and `dist-server/` (`tsc -p tsconfig.server.json`) |
| `npm run start` | Run compiled production backend (`dist-server/server/index.js`) |
| `npm run db:seed` | Seed SQLite only when empty |
| `npm run db:reset` | Wipe all tables and re-seed deterministic synthetic demo data |
| `npm test` | Run Vitest unit, integration, Tiffin Wala, MCP, concurrency & RBAC suites (**4 files, 29/29 tests**) |
| `npm run typecheck` | Run TypeScript checks across frontend, shared, and server |
| `npm run lint` | Run ESLint across `src`, `server`, and `shared` |

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Modular monolith & integration boundaries
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — Canonical relational schema & constraints
- [`docs/API.md`](docs/API.md) — REST endpoints & RBAC matrix
- [`docs/TIFFIN_WALA.md`](docs/TIFFIN_WALA.md) — Tiffin Wala marketplace, scoring, TiffinLoop & portals
- [`docs/SWIGGY_INTEGRATION.md`](docs/SWIGGY_INTEGRATION.md) — Capability provenance matrix
- [`docs/SWIGGY_MCP_PHASE1.md`](docs/SWIGGY_MCP_PHASE1.md) — Live Swiggy Food MCP connector setup & findings
- [`docs/DEMO_WALKTHROUGH.md`](docs/DEMO_WALKTHROUGH.md) — End-to-end demo scenarios
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Product assumptions & trade-offs
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) — Original phased build plan

---

## Known Limitations & Production Roadmap

1. **Public Swiggy MCP access:** Live OAuth calls work on localhost; production hosting requires Swiggy Builders Club production approval (demo video + HTTPS redirect URI).
2. **Scheduled release & dispatch:** Timed order release, rider assignments, and trip-cost comparisons are deterministic simulations — not connected to internal Swiggy dispatch systems.
3. **Real payment gateway & refunds:** Payments, pass credits, and TiffinLoop container deposits use local `demo_payments` records.
4. **Database durability at scale:** Built-in `node:sqlite` (`WAL` + `BEGIN IMMEDIATE`) powers the prototype; migrating the isolated `server/db/` layer to managed PostgreSQL / Supabase enables horizontal scaling and durable cloud persistence.
5. **Real-time transport:** Portals refresh cleanly via TanStack Query invalidations; WebSockets/SSE can be added for push delivery updates.

---

## System Architecture

CampusBite is structured as a **modular monolith** with a single shared canonical database and clean separation between frontend portals, backend domain modules, persistence, and external provider adapters.

```mermaid
flowchart TB
    subgraph Client["Frontend — React 19 + Vite + TypeScript (Vercel)"]
        direction LR
        StudentUI["Student App\n(/student, CampusSlot,\nMeal Pass, Tiffin Wala)"]
        PartnerUI["Restaurant Partner Portal\n(/restaurant)"]
        TiffinUI["Tiffin Uncle Portal\n(/tiffin-uncle)"]
        OpsUI["Operations Dashboard\n(/operations)"]
        Guardian["Interactive Guardian Agent\n(12-Step Guided Tour)"]
    end

    subgraph API["Backend — Express + Zod + Node.js 24 (Docker / Render / Koyeb)"]
        direction TB
        MW["Middleware Layer\nCORS (ALLOWED_ORIGINS) · Cookie/Bearer Auth\nHMAC-SHA256 Sessions · Strict RBAC"]

        subgraph Domain["Domain Modules (server/modules/)"]
            direction LR
            BookingSvc["Bookings & Slots\n(BEGIN IMMEDIATE +\nIdempotency)"]
            PassSvc["Exam Meal Pass\n(IST Cutoff Rules +\nCalendars)"]
            TiffinSvc["Tiffin Wala Suite\n(Providers, Score,\nSubs, Trials, Loop)"]
            RestSvc["Restaurant Ops\n(Accept/Reject &\nPrep State Machine)"]
            BatchSvc["Operations Batching\n(Deterministic Rules\n& Sim Riders)"]
            AuditSvc["Audit & Notifications\n(Status Events)"]
        end

        subgraph Adapters["Integration Adapter Boundary"]
            direction LR
            DemoAdapter["DemoFoodProvider\n(Synthetic Campus Data)"]
            PayAdapter["DemoPaymentAdapter\n(Simulated INR Paise)"]
            SwiggyMCP["Swiggy Food MCP Client\n(OAuth 2.1 + PKCE + DCR\nMOCK | SWIGGY_MCP)"]
        end
    end

    subgraph Storage["Persistence Layer (server/db/)"]
        DB[("SQLite (node:sqlite)\nWAL Mode · Foreign Keys\nCore + Tiffin Tables")]
        TokenStore[("Encrypted Local Store\n(Swiggy OAuth Tokens,\ngitignored)")]
    end

    ExtSwiggy["Swiggy Food MCP\nhttps://mcp.swiggy.com/food\n(Live Localhost Verified)"]

    StudentUI -->|"HTTPS REST + Bearer/Cookie"| MW
    PartnerUI -->|"HTTPS REST + Bearer/Cookie"| MW
    TiffinUI -->|"HTTPS REST + Bearer/Cookie"| MW
    OpsUI -->|"HTTPS REST + Bearer/Cookie"| MW
    Guardian -.->|"DOM Spotlight & Tour Nav"| Client

    MW --> BookingSvc
    MW --> PassSvc
    MW --> TiffinSvc
    MW --> RestSvc
    MW --> BatchSvc

    BookingSvc --> AuditSvc
    PassSvc --> AuditSvc
    TiffinSvc --> AuditSvc
    RestSvc --> AuditSvc
    BatchSvc --> AuditSvc

    BookingSvc --> DemoAdapter
    BookingSvc --> PayAdapter
    PassSvc --> PayAdapter
    TiffinSvc --> PayAdapter

    BookingSvc --> DB
    PassSvc --> DB
    TiffinSvc --> DB
    RestSvc --> DB
    BatchSvc --> DB
    AuditSvc --> DB

    SwiggyMCP --> TokenStore
    SwiggyMCP -.->|"Streamable HTTP\n(SWIGGY_MCP mode only)"| ExtSwiggy
```

### Canonical Database Groups (Single Shared Source of Truth)

| Domain Group | Key Tables |
| --- | --- |
| **Identity & Campus** | `users`, `students`, `campuses`, `hostels` |
| **Core Ordering & Slots** | `restaurants`, `menu_items`, `delivery_slots`, `orders`, `order_items`, `payments`, `idempotency_keys` |
| **Exam Week Meal Pass** | `meal_pass_plans`, `meal_passes`, `scheduled_meals` |
| **Operations & Dispatch** | `batches`, `batch_orders`, `delivery_partners`, `status_events`, `notifications` |
| **Tiffin Wala Ecosystem** | `tiffin_providers`, `tiffin_provider_verifications`, `tiffin_menu_items`, `tiffin_weekly_menus`, `tiffin_subscriptions`, `tiffin_subscription_meals`, `tiffin_trial_orders`, `tiffin_reviews`, `tiffin_score_snapshots`, `tiffin_containers`, `tiffin_container_events`, `tiffin_groups`, `tiffin_group_members`, `tiffin_market_configs` |

### Role-Based Access Control (RBAC)

| Role | Permitted Scope |
| --- | --- |
| `student` | Own profile, bookings, meal passes, Tiffin subscriptions, trial orders, own containers, and group memberships |
| `restaurant_partner` | Only assigned `restaurant_id` orders, prep quantities, and meal-pass demand (blocked from Tiffin Uncle & Ops routes) |
| `tiffin_provider` | Only assigned `tiffin_provider_id` meals, weekly menu edits, capacity, and container transitions (cannot self-verify or edit Tiffin Score) |
| `operations_admin` / `platform_admin` | Campus-wide demand, batch planner, simulated riders, Tiffin provider approvals/hygiene verification, container ops, and market launch controls |

### Key Repository Entry Points

```text
src/
  App.tsx                                  # Route table & ProtectedRoute RBAC guards
  components/layout/AppShell.tsx           # Student header, wave dashboard shell, RoleMenu
  components/guardian/GuardianGuide.tsx    # Interactive 12-step Guardian Agent mascot & spotlight
  components/operations/InteractiveOpsBackground.tsx  # Wave ribbons + cursor spotlight
  lib/guide.ts                             # Linear 12-step tour scenes & placement math
  pages/student/                           # Home, CampusSlot, MealPass, Calendar, Orders, Profile, Tiffin
  pages/restaurant/RestaurantDashboardPage.tsx  # Wave overview, clickable KPIs, orders queue
  pages/tiffin/TiffinPortals.tsx           # Tiffin Uncle portal & Ops Tiffin admin
  pages/operations/OperationsDashboardPage.tsx  # Wave analytics, Batch Planner, Impact Analytics
server/
  index.ts                                 # DB init, safe auto-seed, 0.0.0.0 listener
  app.ts                                   # Express app, CORS, cookies, REST routes
  db/                                      # SQLite schema, migrations, deterministic seed
  modules/                                 # Bookings, Meal Passes, Restaurant Ops, Batching, Tiffin, Audit
  integrations/swiggy/                     # Official MCP SDK client, OAuth 2.1 + PKCE + DCR, strict MOCK/LIVE router
shared/
  types.ts · policies.ts · stateMachines.ts · money.ts · dates.ts · tiffin.ts
docs/
  screenshots/                             # Live 1440×900 feature captures used in this README
```
