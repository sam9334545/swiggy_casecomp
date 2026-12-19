# CampusBite — Architecture

## 1. Modular Monolith Overview

CampusBite uses a single-repository modular monolith with one canonical database shared across all three user-facing interfaces:

```mermaid
flowchart TB
  subgraph Clients["Client Applications (React + TypeScript + Vite)"]
    S["Student App\n(/student)"]
    R["Restaurant Partner Dashboard\n(/restaurant)"]
    O["Operations Dashboard (Simulated)\n(/operations)"]
  end

  subgraph Backend["Application Backend (Node.js + Express + Zod)"]
    Auth["Auth & RBAC Middleware"]
    Booking["Booking Engine & Slot Capacity"]
    Pass["Meal Pass & Scheduled Meals"]
    RestOps["Restaurant Operations & Demand"]
    Batch["Deterministic Batch Planner"]
    Pay["Demo Payment Adapter"]
    Audit["Audit Log & Idempotency"]
    Router["ProviderRouter"]
  end

  subgraph Persistence["Persistence Layer (SQLite via node:sqlite)"]
    DB[("campusbite.db\n(WAL • Foreign Keys • BEGIN IMMEDIATE)")]
  end

  subgraph Providers["External Provider Adapters"]
    Demo["DemoFoodProvider\n(Seeded Catalog + Simulated Release)"]
    Swiggy["SwiggyFoodProvider\n(Boundary Stub — Unavailable)"]
  end

  S --> Auth
  R --> Auth
  O --> Auth
  Auth --> Booking & Pass & RestOps & Batch
  Booking & Pass --> Pay
  Booking & Pass & RestOps & Batch --> Audit
  Booking --> Router
  Router --> Demo
  Router -.-> Swiggy
  Booking & Pass & RestOps & Batch & Audit & Demo --> DB
```

## 2. Core Principles Enforced in Code

1. **Single Canonical Source of Truth**: Student, Restaurant Partner, and Operations dashboards all query the exact same `orders`, `order_items`, `delivery_slots`, `meal_passes`, `scheduled_meals`, and `batches` tables.
2. **Backend-Owned Business Rules**: React components never compute authoritative prices, slot capacity, skip eligibility, state transitions, or batch compatibility. Every critical invariant is enforced in `server/modules/*` inside `BEGIN IMMEDIATE` transactions.
3. **Strict Provider Boundary**: `FoodCommerceProvider` isolates external food-commerce integrations (`DemoFoodProvider` vs `SwiggyFoodProvider`). Unsupported live capabilities fail honestly rather than fabricating API responses.
4. **Honest Provenance Labels**: Every UI view discloses whether data is `Demo data`, `Confirmed`, `Forecast`, `Simulated`, or `Unavailable`.

## 3. Module Boundaries

```text
shared/
  types.ts             # Canonical domain interfaces & enums
  stateMachines.ts     # Explicit allowed transitions (Order, Pass, Meal, Batch)
  policies.ts          # Configurable demo policies, windows, pricing, assumptions
  money.ts             # Integer paise (INR) math & formatting
  dates.ts             # IANA timezone (Asia/Kolkata) helpers

server/
  config/env.ts        # Validated env config & capability registry
  db/schema.ts         # Relational DDL with FK, CHECK, UNIQUE constraints
  db/database.ts       # Connection & BEGIN IMMEDIATE transaction helper
  db/seed.ts           # Deterministic synthetic seed & reset
  middleware/auth.ts   # Session verification & role/ownership enforcement
  modules/
    audit/             # status_events, integration_events, notifications, idempotency
    bookings/          # CampusSlot quote, atomic booking, cancel
    meal-passes/       # Plans, quote, purchase, calendar, skip, reschedule, pause
    orders/            # Shared canonical order hydration & query helper
    restaurant-operations/ # Overview, accept/reject/status, demand, pass commitments
    batching/          # Deterministic compatibility evaluator, batches, riders, analytics
    payments/          # Demo payment adapter
    integrations/      # FoodCommerceProvider, DemoFoodProvider, SwiggyFoodProvider

src/
  context/             # AuthContext, CartContext
  components/ui/       # Provenance/status badges, banners, states
  components/layout/   # Student mobile-first & Dashboard sidebar shells
  pages/
    LoginPage.tsx
    student/           # Home, CampusSlot, MealPass, Calendar, Orders, Profile
    restaurant/        # Overview, OrdersQueue, Demand, MealPassCommitments
    operations/        # Overview, CampusDemand, BatchPlanner, ActiveBatches, Analytics
```
