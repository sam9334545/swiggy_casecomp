# Swiggy Integration Status & Boundary

> **Honesty Statement:** No Swiggy MCP tool schema (`search_menu`), endpoint, or developer credentials exist in this workspace or tool environment. CampusBite does **not** claim live Swiggy integration, official partnership, or endorsement.

## Capability Matrix

| Capability | Status | Evidence / Notes |
| --- | --- | --- |
| Restaurant Discovery (`search_restaurants`) | `DEMO` | Served by `DemoFoodProvider` from seeded SQLite records (`data_source = 'demo'`). `SwiggyFoodProvider` throws `503 SWIGGY_PROVIDER_UNAVAILABLE`. |
| Menu Lookup (`search_menu`) | `UNAVAILABLE` / `DEMO` | No verified official Swiggy `search_menu` tool schema or credentials present in workspace. Normalization helper (`normalizeExternalMenuItems`) is unit-tested and ready to bind once official schema is supplied. |
| Cart & Pricing | `DEMO` | Computed server-side inside CampusBite (`shared/money.ts`) using integer paise. |
| Order Placement | `DEMO` | Simulated order reference (`DEMO-CB-*`) persisted via `DemoFoodProvider`. Timeout simulation path verified. |
| Order Tracking | `DEMO` | Reflects CampusBite's shared order lifecycle updated by Restaurant Partner & Operations prototype views. |
| Future Scheduled Orders (`CampusSlot`) | `DEMO` | Per integration guide, future scheduled delivery support in Swiggy must be confirmed. CampusBite owns all slots and future bookings, using a simulated scheduled release target (`release_at`). |
| Exam Week Meal Pass Billing | `DEMO` | Proposed CampusBite service using `demo_payments` (`is_simulated = 1`). Production requires Swiggy approval for prepaid credits, refunds & restaurant settlements. |
| Restaurant Partner Dashboard | `DEMO` | Prototype dashboard reading shared CampusBite records; not connected to Swiggy internal partner systems. |
| Rider Dispatch & Delivery Batching | `DEMO` | Prototype simulated operations view using deterministic rules and synthetic riders (`SIM-R01`..`SIM-R04`). Not connected to Swiggy internal dispatch systems. |

## Adapter Architecture

- `server/modules/integrations/providerInterface.ts` — Provider-agnostic `FoodCommerceProvider` contract.
- `server/modules/integrations/demo/demoFoodProvider.ts` — Active seeded demo adapter.
- `server/modules/integrations/swiggy/swiggyFoodProvider.ts` — Safe boundary adapter (no fabricated URLs, headers, or MCP parameter names) + response normalization helper.
- `server/modules/integrations/providerRouter.ts` — Selects provider based on verified configuration; falls back safely to `DemoFoodProvider`.
- `server/config/env.ts` — Runtime capability registry exposed at `GET /api/integration/status`.

## Path to Future Official Integration

1. Obtain official access through **Swiggy Builders Club** (`https://www.swiggy.com/builders-club`).
2. Read the exact documented `search_menu` (and any approved discovery/cart/order) MCP schemas.
3. Bind only officially permitted fields inside `SwiggyFoodProvider`, keeping credentials strictly server-side in environment variables.
4. Keep CampusBite's scheduling engine (`delivery_slots`, `meal_passes`, `scheduled_meals`, `batches`) inside CampusBite's backend unless Swiggy provides approved native endpoints.
5. Update `getProviderCapabilities()` to mark a capability `live` **only after** live verification passes.
