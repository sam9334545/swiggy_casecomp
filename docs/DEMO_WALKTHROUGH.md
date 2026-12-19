# CampusBite — Demo Walkthrough Script

Reset to a clean deterministic state before presenting:

```bash
npm run db:reset
npm run dev
```

Open **http://localhost:5173** and follow the three mandatory acceptance scenarios.

---

## Scenario 1 — CampusSlot (Shared Propagation Across All Three Interfaces)

1. Click **Student App — Aarav Sharma** (`Hostel B • NIT Jamshedpur (Demo)`).
2. On the Home screen, verify the two flagship cards: **Book a CampusSlot** and **Exam Week Meal Pass**.
3. Open **Book a CampusSlot**.
4. Select **CampusSpice Kitchen** and add **Homestyle Paneer Thali** (qty 1 or 2).
5. Confirm Hostel is **Hostel B — Central Block** and pick tomorrow's **12:30–1:00 PM** window. Note the booking count (`X/18 booked (demo)`).
6. Review the server-calculated quote (subtotal, 5% GST, ₹15 demo delivery fee) and click **Confirm CampusSlot (Demo Pay)**.
7. Copy the generated booking reference (e.g. `CB-XXXX`), then click **Track Order** and refresh the page — verify it persists.
8. Open the **Role Switcher** (top right) → **CampusSpice Kitchen (Partner)** → **Orders Queue**.
9. Find the exact same `CB-XXXX` booking. Click **Accept** → **Start Preparing** → **Mark Ready for Pickup**.
10. Switch role to **Operations Admin (Simulated)** → **Campus Demand**. Find the same `CB-XXXX` order showing **Ready for Pickup**.

---

## Scenario 2 — Exam Week Meal Pass (7-Day Purchase, Calendar & Skip Balance)

1. Switch back to **Aarav Sharma (Student)** → **Meal Pass**.
2. Choose **7-Day Pass**, **Lunch & Dinner** (`14 meals`), **CampusSpice Kitchen**, **Hostel B**.
3. Review the pre-purchase summary: price, per-meal estimate, validity dates, 2-hour IST cutoff, and demo refund policy.
4. Click **Activate Pass (Demo Payment)**.
5. Verify the generated **Meal Calendar** contains **14 individual scheduled meals** and shows `14 remaining`.
6. Click **Skip** on one upcoming meal (before its cutoff), enter a reason, and confirm.
7. Refresh the browser page (`F5`). Verify the skipped meal remains visible (history preserved, marked `skipped`) and remaining balance is **`13`**.
8. Switch to **CampusSpice Kitchen (Partner)** → **Meal Pass Demand** and verify the new 7-day subscriber and skipped meal appear.
9. Switch to **Operations Admin (Simulated)** → **Overview** and verify active meal passes & skipped counts updated.

---

## Scenario 3 — Operations Batching & Simulated Impact Analytics

1. On **Operations Admin (Simulated)**, note the persistent notice: *"CampusBite prototype operations view — simulated dispatch; not connected to Swiggy internal systems."*
2. Open **Batch Planner** and filter by **CampusSpice Kitchen** and **Hostel B — Central Block**.
3. Inspect the **Tomorrow • 12:30–1:00 PM** candidate group:
   - **Eligible Orders**: `CB-1001`, `CB-1002`, `CB-1003` (plus your Scenario 1 booking if created in that slot).
   - **Excluded Incompatible Orders**:
     - `CB-1004` — *Different pickup restaurant (Bowl Republic)*
     - `CB-1005` — *Different destination hostel (Hostel A)*
     - `CB-1006` — *Different delivery window (1:00–1:30 PM)*
4. Click **Create Feasible Batch**.
5. Open **Active Batches**, pick a simulated rider (e.g., **Karan Kumar (Simulated)**), and click **Assign Simulated Rider**.
6. Step the batch through **Mark Picked Up → Mark In Transit → Mark Delivered**.
7. Open **Impact Analytics** and review the transparent **Simulation / Hypothesis Only** trip and delivery-cost comparison with all listed assumptions.

---

## Optional QA Edge Cases to Show Judges

- **Payment Failure**: On CampusSlot or Meal Pass checkout, check *QA toggle: simulate demo payment failure* → booking fails with `402` and slot capacity is untouched.
- **Provider Timeout**: On CampusSlot checkout, check *Simulate provider timeout after booking* → order is saved as `provider_failed` (never falsely confirmed).
- **Full Slot**: On CampusSlot, switch date to **Tomorrow** and hostel to **Hostel D — Girls Block** → Dinner `7:30–8:00 PM` is marked `FULL (10/10)` and disabled.
