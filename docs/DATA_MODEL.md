# CampusBite — Data Model

All monetary fields are stored as **integer paise (`*_minor`, INR)**. Timestamps are ISO 8601 UTC; campus-local dates (`YYYY-MM-DD`) and cutoffs use the campus's IANA timezone (`Asia/Kolkata`).

## Entity-Relationship Diagram

```mermaid
erDiagram
  CAMPUSES ||--o{ HOSTELS : contains
  CAMPUSES ||--o{ DELIVERY_SLOTS : offers
  CAMPUSES ||--o{ STUDENTS : enrolls
  HOSTELS ||--o{ STUDENTS : default_drop
  HOSTELS ||--o{ DELIVERY_SLOTS : slot_for
  USERS ||--o| STUDENTS : profile
  RESTAURANTS ||--o{ USERS : partners
  RESTAURANTS ||--o{ MENU_ITEMS : serves
  STUDENTS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : snapshots
  DELIVERY_SLOTS ||--o{ ORDERS : reserves
  STUDENTS ||--o{ MEAL_PASSES : owns
  MEAL_PASSES ||--|{ SCHEDULED_MEALS : generates
  DELIVERY_SLOTS ||--o{ SCHEDULED_MEALS : reserves
  BATCHES ||--|{ BATCH_ORDERS : groups
  ORDERS ||--o| BATCH_ORDERS : assigned_once
  DELIVERY_PARTNERS ||--o{ BATCHES : carries
  ORDERS ||--o{ PAYMENTS : paid_by
  MEAL_PASSES ||--o{ PAYMENTS : paid_by
```

## Key Tables & Integrity Constraints

| Table | Purpose | Key Constraints |
| --- | --- | --- |
| `campuses` | Campus identity & IANA timezone | `id` PK |
| `hostels` | Hostel/gate delivery points | FK → `campuses` |
| `users` | Auth accounts & roles | `email` UNIQUE; CHECK role enum |
| `students` | Student profile & food preferences | `user_id` UNIQUE; FK → `campuses`, `hostels` |
| `restaurants` | Partner metadata & pickup location | `provider IN ('swiggy','demo')` |
| `menu_items` | Menu catalogue & pass eligibility | `price_minor >= 0`; FK → `restaurants` |
| `delivery_slots` | Future window inventory | UNIQUE `(hostel_id, service_date, label)`; CHECK `reserved_count <= capacity` |
| `orders` | Shared booking/order records | `booking_ref` UNIQUE; CHECK status enum; FK → `students`, `restaurants`, `hostels`, `delivery_slots` |
| `order_items` | Historical item/price snapshots | `item_name_snapshot`, `unit_price_minor_snapshot`; CASCADE delete with order |
| `meal_passes` | 5-day / 7-day prepaid pass records | CHECK `plan_days IN (5,7)`, `remaining_entitlements <= total_entitlements` |
| `scheduled_meals` | Individual calendar meal entitlements | Preserves `skipped` rows; stores `cutoff_at` & `rescheduled_from_*` |
| `payments` | Payment ledger (`demo_payments`) | `is_simulated` flag; stores failure reason |
| `delivery_partners` | Simulated rider roster | `is_simulated` flag; availability status |
| `batches` | Persisted delivery runs | `batch_code` UNIQUE; FK → `restaurants`, `hostels`, `delivery_slots` |
| `batch_orders` | Batch-to-order membership | PK `(batch_id, order_id)`; UNIQUE `(order_id)` prevents double-batching |
| `status_events` | Immutable audit trail | Indexed by `(entity_type, entity_id)` |
| `notifications` | Simulated reminders & alerts | FK → `users` |
| `integration_events` | Redacted provider call log | Tracks provider status & error code |
| `idempotency_keys` | Duplicate-request protection | PK `(key, scope)` with `request_hash` |
