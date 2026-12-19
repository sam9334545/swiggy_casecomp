# CampusBite — Internal REST API Contract

> These are **internal CampusBite prototype API endpoints**, NOT Swiggy APIs.

All errors return:
```json
{
  "error": {
    "code": "SLOT_FULL",
    "message": "This delivery window just filled up. Choose another slot.",
    "nextStep": "Pick the next open delivery window for this hostel."
  }
}
```

Authentication uses either the `httpOnly` cookie `cb_session` or `Authorization: Bearer <token>`.

## Auth & Profile

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Health check |
| GET | `/api/integration/status` | Public | Provider capability registry (`demo`/`unavailable`) |
| GET | `/api/auth/demo-accounts` | Public | List synthetic demo login accounts |
| POST | `/api/auth/demo-login` | Public | Sign into a demo role (`accountKey`) |
| POST | `/api/auth/login` | Public | Email/password login |
| POST | `/api/auth/register` | Public | Register a new student account |
| POST | `/api/auth/logout` | Public | Clear session cookie |
| GET | `/api/me` | Authenticated | Current user, student profile & notifications |
| PATCH | `/api/me` | `student` | Update profile, hostel, dietary preferences |
| GET | `/api/me/payments` | `student` | Demo payment history |

## Discovery & Slots

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/campuses` | Public | Active campuses |
| GET | `/api/campuses/:id/delivery-points` | Public | Hostels / delivery points |
| GET | `/api/restaurants?q=` | Public | Search restaurants (via `ProviderRouter`) |
| GET | `/api/restaurants/:id/menu` | Public | Fetch restaurant menu |
| GET | `/api/delivery-slots?hostelId=&date=&period=` | Public | Slot availability & booking counts |

## CampusSlot Bookings

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/campus-slots/quote` | Authenticated | Server-side validation & INR pricing |
| POST | `/api/campus-slots/bookings` | `student` | Atomic booking (supports `x-idempotency-key`) |
| GET | `/api/me/bookings` | `student` | Student's orders |
| GET | `/api/bookings/:id` | Owner / Partner / Ops | Booking details with audit history |
| POST | `/api/bookings/:id/cancel` | `student` (owner) | Cancel eligible booking & release slot |

## Exam Week Meal Pass

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/meal-passes/plans` | Public | 5-day & 7-day plan catalogue |
| POST | `/api/meal-passes/quote` | Authenticated | Quote + policy/cutoff disclosure |
| POST | `/api/meal-passes` | `student` | Purchase via demo payment & generate calendar |
| GET | `/api/me/meal-passes` | `student` | Student's passes |
| GET | `/api/meal-passes/:id` | Owner / Partner / Ops | Pass details & scheduled meals |
| GET | `/api/meal-passes/:id/calendar` | Owner / Partner / Ops | Full meal calendar |
| POST | `/api/scheduled-meals/:id/skip` | `student` (owner) | Skip before cutoff (idempotent, history kept) |
| POST | `/api/scheduled-meals/:id/reschedule` | `student` (owner) | Reschedule before cutoff to open slot |
| POST | `/api/meal-passes/:id/pause` | `student` (owner) | Pause or resume pass (`action: pause\|resume`) |

## Restaurant Partner Dashboard

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/restaurant/dashboard` | `restaurant_partner` (own) / Ops | KPIs, demand & prep quantities |
| GET | `/api/restaurant/orders` | `restaurant_partner` (own) / Ops | Filterable shared order queue |
| GET | `/api/restaurant/demand` | `restaurant_partner` (own) / Ops | Confirmed vs forecast slot demand |
| GET | `/api/restaurant/meal-pass-demand` | `restaurant_partner` (own) / Ops | Active pass subscribers & scheduled meals |
| POST | `/api/restaurant/orders/:id/accept` | `restaurant_partner` (own) / Ops | Accept booking |
| POST | `/api/restaurant/orders/:id/reject` | `restaurant_partner` (own) / Ops | Reject with required `reason` & release slot |
| POST | `/api/restaurant/orders/:id/status` | `restaurant_partner` (own) / Ops | Move `accepted → preparing → ready_for_pickup` |

## Operations Dashboard (Simulated Dispatch)

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/operations/overview` | `operations_admin` | Campus overview & analytics |
| GET | `/api/operations/orders` | `operations_admin` | Filterable campus orders |
| GET | `/api/operations/demand` | `operations_admin` | Hostel & window demand |
| GET | `/api/operations/delivery-partners` | `operations_admin` | Simulated rider roster |
| POST | `/api/operations/batches/preview` | `operations_admin` | Deterministic batch compatibility preview |
| POST | `/api/operations/batches` | `operations_admin` | Persist validated feasible batch |
| GET | `/api/operations/batches` | `operations_admin` | List persisted batches |
| GET | `/api/operations/batches/:id` | `operations_admin` | Batch detail & audit history |
| POST | `/api/operations/batches/:id/assign` | `operations_admin` | Assign simulated rider |
| POST | `/api/operations/batches/:id/status` | `operations_admin` | Progress batch lifecycle |
| GET | `/api/operations/analytics` | `operations_admin` | Simulated impact metrics & assumptions |
| POST | `/api/demo/reset` | `operations_admin` | Reset database to fresh deterministic seed |
