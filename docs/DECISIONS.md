# CampusBite — Architectural Decisions & Open Policy Choices

## Resolved Engineering Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Database engine | Node 24 built-in `node:sqlite` (`WAL`, `BEGIN IMMEDIATE`) | Zero native compilation risk on Windows, real ACID transactions, FK/CHECK/UNIQUE constraints, fast deterministic resets. Isolated in `server/db/` for straightforward swap to PostgreSQL/Supabase. |
| Money storage | Integer paise (`*_minor`, INR) | Eliminates floating-point rounding bugs in quotes, GST, and pass pricing. |
| Timezone handling | Campus-level IANA timezone (`Asia/Kolkata`) | Stored on `campuses.timezone`; cutoffs computed and displayed explicitly in IST. |
| Authentication | `scrypt` password hashing + HMAC-SHA256 signed session tokens | Real backend RBAC and IDOR checks even during one-click demo logins. |
| Batching policy | Conservative rule-based compatibility | Never mixes different restaurants, hostels, or delivery windows by default. Deterministic & explainable — no fake "AI" labels. |
| Swiggy integration | Safe adapter boundary + `DemoFoodProvider` | No verified `search_menu` schema or credentials exist; avoids fabricating API URLs or claiming unverified live access. |
| Frontend state | TanStack Query + lightweight React Context (Auth & Cart) | Keeps server state authoritative across all three portals. |

## Configurable Demo Policy Defaults (Require Product Review for Production)

| Policy | Current Demo Default | Location |
| --- | --- | --- |
| Skip & reschedule cutoff | 2 hours before slot `start_at` (`120` min) | `shared/policies.ts` (`DEMO_POLICIES.skipCutoffMinutes`) |
| Scheduled order release lead | 45 minutes before slot `start_at` | `shared/policies.ts` (`DEMO_POLICIES.scheduledReleaseLeadMinutes`) |
| Max batch size | 6 orders per batch | `shared/policies.ts` (`DEMO_POLICIES.maxOrdersPerBatch`) |
| CampusSlot GST & delivery fee | 5% GST, ₹15.00 delivery fee | `shared/policies.ts` |
| Meal Pass pricing | 5d: ₹549/₹599/₹1,049; 7d: ₹749/₹819/₹1,399 | `shared/policies.ts` (`MEAL_PASS_PLANS`) |
| Skip / refund treatment | Historical row kept (`status='skipped'`); no cash refunds in demo mode | `server/modules/meal-passes/mealPassService.ts` |
| Impact simulation assumptions | ₹38 base trip, ₹8 extra same-hostel drop, 2.5m prep saved | `shared/policies.ts` (`DEMO_POLICIES.impactSimulation`) |

## Unresolved Production Requirements

1. **Swiggy approval & branding permission** before presenting publicly with Swiggy marks.
2. **Official future-order scheduling API confirmation** — currently CampusBite owns the schedule and simulates timed release.
3. **Commercial settlement model** for Meal Pass prepaid credits, skipped-meal refunds, and restaurant payouts.
4. **Live multi-pickup routing validation** before relaxing the single-restaurant batch rule.
5. **Production PostgreSQL migration & secret manager** (`AUTH_SECRET`, payment webhooks, rate limiting).
