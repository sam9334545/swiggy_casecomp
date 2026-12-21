# Tiffin Wala — Feature & Implementation Summary

> **Tagline:** *Your everyday ghar-ka-khana, delivered on your schedule.*
>
> Built natively inside the existing CampusBite × Swiggy-inspired web app alongside **CampusSlot** and **Exam Week Meal Pass** (zero separate app, zero duplicate backend, zero removed features).

## 1. Key Capabilities Implemented

1. **Tiffin Uncle — Verified Provider Marketplace (`/student/tiffin/explore`)**
   - Only operations-approved providers appear (`tp-shanti-pending` is excluded until approved).
   - Search, hostel, veg/non-veg, meal type, and Tiffin Score / price / experience sorting.
2. **Tiffin Score Engine (`server/modules/tiffin/tiffinScoringService.ts`)**
   - Weighted 0–100 score: **30%** Food Quality (verified reviews only), **25%** Hygiene Verification (independent record required), **20%** Delivery Consistency, **15%** Meal Consistency/Accuracy, **10%** Container Return Rate.
   - Missing data is excluded from denominator (never penalized as 0); `insufficientData: true` shown honestly for new unverified providers.
3. **Tiffin Pass Subscriptions (`/student/tiffin/provider/:id` & `/student/tiffin/calendar`)**
   - Daily (1 day), Weekly (7 days), Monthly (30 days) plans; breakfast/lunch/dinner combos; veg/non-veg/mixed; Mon–Sun weekly rotating menu.
   - Transactional checkout with demo payment, idempotency, capacity check, optional TiffinLoop ₹150 refundable deposit.
   - Full calendar with **Skip**, **Pause**, **Resume**, and **Reschedule** enforcing 3-hour IST cutoff & immutable history.
4. **First Bite Trial Meals (`/student/tiffin/trial`)**
   - Paid single-meal trial → verified feedback → backend-validated **10% conversion discount** on weekly/monthly pass.
5. **TiffinLoop Reusable Containers (`/student/tiffin/containers`)**
   - Full lifecycle (`available → assigned → prepared → dispatched → delivered → return_requested → collected → returned_to_provider → cleaning → ready_for_reuse`).
   - Deposit refund strictly gated on actual return & sanitization (`refund_eligible` → `refunded`). Green Points (+25) & return streak awards.
6. **Group Tiffin Collective (`/student/tiffin/groups`)**
   - Roommates create/join by invite code (`GRP-HB01`), unlocking 12% group discount at 3+ members while keeping each member's payment and credits completely separate.
7. **Tiffin Uncle Portal (`/tiffin-uncle`)** — *separate `tiffin_provider` RBAC role; `restaurant_partner` cannot access*
   - Prep workflow (`scheduled → preparing → packed → ready → dispatched → delivered`), weekly rotating menu editor (never overwrites past delivered meals), capacity controls, TiffinLoop container lifecycle, read-only Tiffin Score.
8. **Operations Tiffin Admin (`/operations/tiffin`)**
   - Pending provider approvals/suspensions, independent hygiene verification, BI overview (*"From one-time orders to everyday food habits"*), and City Expansion Market Configs (`Jamshedpur` active, `Kota`/`Delhi`/`Bengaluru`/`Pune` toggleable + waitlist).

## 2. Demo Account
- **Tiffin Uncle (Maa Annapurna Tiffin Service):** `annapurna.tiffin@demo.campusbite.local` / `DemoTiffin123!`
- One-click **Tiffin Uncle Portal** option in Role Switcher & Login screen.

## 3. Wired Live Swiggy Food MCP Routes (Alongside Tiffin Wala)
In addition to Phase 1 (`/status`, `/tools`, `/auth/*`, `/food/addresses`, `/food/search`, `/food/menu`), added:
- `GET /api/integrations/swiggy/food/cart`
- `POST /api/integrations/swiggy/food/cart/update`
- `POST /api/integrations/swiggy/food/cart/flush`
- `POST /api/integrations/swiggy/food/coupons`
- `POST /api/integrations/swiggy/food/coupons/apply`
- `GET /api/integrations/swiggy/food/orders`
- `GET /api/integrations/swiggy/food/orders/:orderId`
- `GET /api/integrations/swiggy/food/orders/:orderId/track`
- `GET /api/integrations/swiggy/food/orders/:orderId/delivery-status`
- `POST /api/integrations/swiggy/food/order` *(safely gated behind explicit `confirmOrder: true`)*

## 4. What Remains Simulated
- Tiffin Wala is a **proposed new Swiggy service** (Swiggy Food MCP does not provide Tiffin Uncle onboarding, subscriptions, meal credits, Tiffin Score, reusable containers, or refundable deposits).
- Payments, container deposits/refunds, hygiene verification records, and city waitlist metrics are clearly labelled demo/illustrative.
