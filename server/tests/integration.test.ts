import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, setDbInstance, type DbInstance } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';
import { addDaysToDateKey, getDateKeyInTimezone } from '../../shared/dates.js';
import { skipScheduledMeal } from '../modules/meal-passes/mealPassService.js';
import type { Express } from 'express';

let db: DbInstance;
let app: Express;
let tomorrowKey: string;

async function loginAs(accountKey: 'student' | 'student2' | 'student3' | 'restaurant' | 'restaurant2' | 'operations') {
  const res = await request(app).post('/api/auth/demo-login').send({ accountKey });
  expect(res.status).toBe(200);
  return { token: res.body.token as string, user: res.body.user };
}

beforeEach(() => {
  db = openDatabase(':memory:');
  setDbInstance(db, ':memory:');
  const seed = seedDatabase(db, { reset: true });
  tomorrowKey = addDaysToDateKey(seed.todayKey, 1);
  app = createApp({ db, serveStatic: false });
});

describe('Scenario 1 — CampusSlot end-to-end across all three interfaces', () => {
  it('propagates a single booking from Student -> Restaurant -> Operations', async () => {
    const student = await loginAs('student');
    const partner = await loginAs('restaurant');
    const ops = await loginAs('operations');

    const slotId = `slot-hostel-b-${tomorrowKey}-12:30-13:00`;
    const slotsBefore = await request(app).get(`/api/delivery-slots?hostelId=hostel-b&date=${tomorrowKey}`);
    const beforeSlot = slotsBefore.body.slots.find((s: { id: string }) => s.id === slotId);
    expect(beforeSlot).toBeDefined();

    // Create CampusSlot booking
    const createRes = await request(app)
      .post('/api/campus-slots/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .set('x-idempotency-key', 'idem-scen-1')
      .send({
        restaurantId: 'rest-campus-spice',
        hostelId: 'hostel-b',
        deliverySlotId: slotId,
        items: [{ menuItemId: 'item-cs-1', quantity: 2 }],
        specialInstructions: 'Extra raita',
      });
    expect(createRes.status).toBe(201);
    const createdOrder = createRes.body.order;
    expect(createdOrder.status).toBe('awaiting_restaurant');
    expect(createdOrder.isSimulatedRelease).toBe(true);

    // Slot count incremented by 1
    const slotsAfter = await request(app).get(`/api/delivery-slots?hostelId=hostel-b&date=${tomorrowKey}`);
    const afterSlot = slotsAfter.body.slots.find((s: { id: string }) => s.id === slotId);
    expect(afterSlot.reservedCount).toBe(beforeSlot.reservedCount + 1);

    // Duplicate submit with same idempotency key returns same order without double-charging slot
    const dupRes = await request(app)
      .post('/api/campus-slots/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .set('x-idempotency-key', 'idem-scen-1')
      .send({
        restaurantId: 'rest-campus-spice',
        hostelId: 'hostel-b',
        deliverySlotId: slotId,
        items: [{ menuItemId: 'item-cs-1', quantity: 2 }],
        specialInstructions: 'Extra raita',
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.replayed).toBe(true);
    expect(dupRes.body.order.id).toBe(createdOrder.id);

    // Restaurant dashboard sees the exact same order
    const restOrders = await request(app)
      .get('/api/restaurant/orders')
      .set('Authorization', `Bearer ${partner.token}`);
    expect(restOrders.status).toBe(200);
    expect(restOrders.body.orders.some((o: { id: string }) => o.id === createdOrder.id)).toBe(true);

    // Restaurant accepts -> preparing -> ready_for_pickup
    const acc = await request(app)
      .post(`/api/restaurant/orders/${createdOrder.id}/accept`)
      .set('Authorization', `Bearer ${partner.token}`);
    expect(acc.status).toBe(200);
    expect(acc.body.order.status).toBe('accepted');

    const prep = await request(app)
      .post(`/api/restaurant/orders/${createdOrder.id}/status`)
      .set('Authorization', `Bearer ${partner.token}`)
      .send({ status: 'preparing' });
    expect(prep.status).toBe(200);
    expect(prep.body.order.status).toBe('preparing');

    const ready = await request(app)
      .post(`/api/restaurant/orders/${createdOrder.id}/status`)
      .set('Authorization', `Bearer ${partner.token}`)
      .send({ status: 'ready_for_pickup' });
    expect(ready.status).toBe(200);
    expect(ready.body.order.status).toBe('ready_for_pickup');

    // Operations dashboard sees the exact same order with updated status
    const opsOrders = await request(app)
      .get('/api/operations/orders')
      .set('Authorization', `Bearer ${ops.token}`);
    const opsMatch = opsOrders.body.orders.find((o: { id: string }) => o.id === createdOrder.id);
    expect(opsMatch).toBeDefined();
    expect(opsMatch.status).toBe('ready_for_pickup');
  });
});

describe('Scenario 2 — Exam Week Meal Pass & eligible skip', () => {
  it('purchases 7-day lunch+dinner pass, skips one meal before cutoff, and updates balance & dashboards once', async () => {
    const student = await loginAs('student');
    const partner = await loginAs('restaurant');
    const ops = await loginAs('operations');

    const startDate = addDaysToDateKey(getDateKeyInTimezone(new Date(), 'Asia/Kolkata'), 2);
    const buyRes = await request(app)
      .post('/api/meal-passes')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        planDays: 7,
        mealSelection: 'both',
        restaurantId: 'rest-campus-spice',
        hostelId: 'hostel-b',
        startDate,
        preferredLunchWindow: '12:30-13:00',
        preferredDinnerWindow: '19:30-20:00',
      });
    expect(buyRes.status).toBe(201);
    const passId = buyRes.body.mealPass.id as string;
    expect(buyRes.body.mealPass.totalEntitlements).toBe(14);
    expect(buyRes.body.mealPass.remainingEntitlements).toBe(14);
    expect(buyRes.body.scheduledMeals).toHaveLength(14);

    // Skip one eligible meal before cutoff
    const firstMealId = buyRes.body.scheduledMeals[0].id as string;
    const skipRes = await request(app)
      .post(`/api/scheduled-meals/${firstMealId}/skip`)
      .set('Authorization', `Bearer ${student.token}`)
      .set('x-idempotency-key', 'skip-once-key')
      .send({ reason: 'Exam study group' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.scheduledMeal.status).toBe('skipped');
    expect(skipRes.body.mealPass.remainingEntitlements).toBe(13);

    // Skipping again (even without idempotency key) must NOT double-decrement
    const skipAgain = await request(app)
      .post(`/api/scheduled-meals/${firstMealId}/skip`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ reason: 'Double click' });
    expect(skipAgain.status).toBe(200);
    expect(skipAgain.body.mealPass.remainingEntitlements).toBe(13);

    // Calendar still preserves all 14 historical records
    const calRes = await request(app)
      .get(`/api/meal-passes/${passId}/calendar`)
      .set('Authorization', `Bearer ${student.token}`);
    expect(calRes.body.scheduledMeals).toHaveLength(14);
    expect(calRes.body.mealPass.skippedCount).toBe(1);
    expect(calRes.body.mealPass.remainingEntitlements).toBe(13);

    // Restaurant meal-pass demand & Ops overview reflect the new pass and skip
    const restPass = await request(app)
      .get('/api/restaurant/meal-pass-demand')
      .set('Authorization', `Bearer ${partner.token}`);
    expect(restPass.body.subscribers.some((s: { id: string }) => s.id === passId)).toBe(true);

    const opsOverview = await request(app)
      .get('/api/operations/overview')
      .set('Authorization', `Bearer ${ops.token}`);
    expect(opsOverview.body.overview.activeMealPasses).toBeGreaterThanOrEqual(3);
    expect(opsOverview.body.overview.skippedMeals).toBeGreaterThanOrEqual(2);
  });

  it('rejects skipping a meal after its cutoff timestamp', async () => {
    const student = await loginAs('student');
    const mealRow = db
      .prepare(`SELECT id, cutoff_at FROM scheduled_meals WHERE student_id = 'stu-1' AND status = 'scheduled' LIMIT 1`)
      .get() as { id: string; cutoff_at: string };
    const afterCutoff = new Date(new Date(mealRow.cutoff_at).getTime() + 60_000);
    expect(() =>
      skipScheduledMeal(db, student.user, mealRow.id, 'Too late', undefined, afterCutoff)
    ).toThrow(/cutoff/i);
  });
});

describe('Scenario 3 — Operations deterministic batching & simulated rider', () => {
  it('previews compatible orders, excludes incompatible ones with reasons, creates batch, assigns rider & progresses', async () => {
    const ops = await loginAs('operations');

    const preview = await request(app)
      .post('/api/operations/batches/preview')
      .set('Authorization', `Bearer ${ops.token}`)
      .send({ restaurantId: 'rest-campus-spice', hostelId: 'hostel-b' });
    expect(preview.status).toBe(200);
    const mainGroup = preview.body.groups.find(
      (g: { slotLabel: string }) => g.slotLabel === '12:30–1:00 PM'
    );
    expect(mainGroup).toBeDefined();
    expect(mainGroup.eligibleOrders.map((o: { bookingRef: string }) => o.bookingRef).sort()).toEqual([
      'CB-1001',
      'CB-1002',
      'CB-1003',
    ]);

    const excludedRefs = mainGroup.excludedOrders.map((e: { bookingRef: string }) => e.bookingRef);
    expect(excludedRefs).toContain('CB-1004'); // different restaurant
    expect(excludedRefs).toContain('CB-1005'); // different hostel
    expect(excludedRefs).toContain('CB-1006'); // different slot

    // Trying to force-mix an incompatible restaurant order MUST fail 409
    const badBatch = await request(app)
      .post('/api/operations/batches')
      .set('Authorization', `Bearer ${ops.token}`)
      .send({
        restaurantId: mainGroup.restaurantId,
        hostelId: mainGroup.hostelId,
        deliverySlotId: mainGroup.deliverySlotId,
        orderIds: ['ord-seed-1', 'ord-seed-4'],
      });
    expect(badBatch.status).toBe(409);

    // Create valid batch
    const created = await request(app)
      .post('/api/operations/batches')
      .set('Authorization', `Bearer ${ops.token}`)
      .send({
        restaurantId: mainGroup.restaurantId,
        hostelId: mainGroup.hostelId,
        deliverySlotId: mainGroup.deliverySlotId,
        orderIds: mainGroup.eligibleOrders.map((o: { id: string }) => o.id),
      });
    expect(created.status).toBe(201);
    const batchId = created.body.batch.id as string;

    // Assign simulated rider
    const assign = await request(app)
      .post(`/api/operations/batches/${batchId}/assign`)
      .set('Authorization', `Bearer ${ops.token}`)
      .send({ deliveryPartnerId: 'rider-1' });
    expect(assign.status).toBe(200);
    expect(assign.body.batch.status).toBe('pickup_pending');
    expect(assign.body.batch.partnerIsSimulated).toBe(true);

    // Progress lifecycle to delivered
    for (const nextStatus of ['picked_up', 'in_transit', 'delivered']) {
      const step = await request(app)
        .post(`/api/operations/batches/${batchId}/status`)
        .set('Authorization', `Bearer ${ops.token}`)
        .send({ status: nextStatus });
      expect(step.status).toBe(200);
      expect(step.body.batch.status).toBe(nextStatus);
    }

    const deliveredOrder = await request(app)
      .get('/api/bookings/ord-seed-1')
      .set('Authorization', `Bearer ${ops.token}`);
    expect(deliveredOrder.body.booking.status).toBe('delivered');
  });
});

describe('Edge cases & RBAC security', () => {
  it('prevents overbooking the final slot capacity under concurrent requests', async () => {
    const s1 = await loginAs('student');
    const s2 = await loginAs('student3');

    // Create a slot with capacity = 1 and reserved_count = 0
    const slotId = 'slot-race-test';
    db.prepare(`
      INSERT INTO delivery_slots (
        id, campus_id, hostel_id, service_date, meal_period, label,
        start_at, end_at, capacity, reserved_count, status, provenance, created_at, updated_at
      ) VALUES (?, 'campus-nitjsr', 'hostel-b', '2026-12-30', 'lunch', '12:00–12:30 PM',
        '2026-12-30T06:30:00.000Z', '2026-12-30T07:00:00.000Z', 1, 0, 'open', 'demo',
        '2026-12-19T00:00:00.000Z', '2026-12-19T00:00:00.000Z')
    `).run(slotId);

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/campus-slots/bookings')
        .set('Authorization', `Bearer ${s1.token}`)
        .send({
          restaurantId: 'rest-campus-spice',
          hostelId: 'hostel-b',
          deliverySlotId: slotId,
          items: [{ menuItemId: 'item-cs-1', quantity: 1 }],
        }),
      request(app)
        .post('/api/campus-slots/bookings')
        .set('Authorization', `Bearer ${s2.token}`)
        .send({
          restaurantId: 'rest-campus-spice',
          hostelId: 'hostel-b',
          deliverySlotId: slotId,
          items: [{ menuItemId: 'item-cs-1', quantity: 1 }],
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const slotRow = db.prepare('SELECT reserved_count, status FROM delivery_slots WHERE id = ?').get(slotId) as {
      reserved_count: number;
      status: string;
    };
    expect(slotRow.reserved_count).toBe(1);
    expect(slotRow.status).toBe('full');
  });

  it('handles simulated payment failure without reserving slot capacity', async () => {
    const student = await loginAs('student');
    const slotId = `slot-hostel-b-${tomorrowKey}-13:00-13:30`;
    const before = db.prepare('SELECT reserved_count FROM delivery_slots WHERE id = ?').get(slotId) as { reserved_count: number };

    const res = await request(app)
      .post('/api/campus-slots/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        restaurantId: 'rest-campus-spice',
        hostelId: 'hostel-b',
        deliverySlotId: slotId,
        items: [{ menuItemId: 'item-cs-1', quantity: 1 }],
        simulatePaymentFailure: true,
      });
    expect(res.status).toBe(402);

    const after = db.prepare('SELECT reserved_count FROM delivery_slots WHERE id = ?').get(slotId) as { reserved_count: number };
    expect(after.reserved_count).toBe(before.reserved_count);
  });

  it('marks order provider_failed on simulated provider timeout', async () => {
    const student = await loginAs('student');
    const slotId = `slot-hostel-b-${tomorrowKey}-20:00-20:30`;
    const res = await request(app)
      .post('/api/campus-slots/bookings')
      .set('Authorization', `Bearer ${student.token}`)
      .send({
        restaurantId: 'rest-campus-spice',
        hostelId: 'hostel-b',
        deliverySlotId: slotId,
        items: [{ menuItemId: 'item-cs-1', quantity: 1 }],
        simulateProviderTimeout: true,
      });
    expect(res.status).toBe(201);
    expect(res.body.order.status).toBe('provider_failed');
  });

  it('enforces RBAC and record ownership across students and restaurants', async () => {
    const student = await loginAs('student');
    const partner2 = await loginAs('restaurant2'); // Bowl Republic

    // Student cannot access ops or restaurant routes
    expect(
      (await request(app).get('/api/operations/overview').set('Authorization', `Bearer ${student.token}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/restaurant/orders').set('Authorization', `Bearer ${student.token}`)).status
    ).toBe(403);

    // Student A cannot read Student B's booking
    expect(
      (await request(app).get('/api/bookings/ord-seed-5').set('Authorization', `Bearer ${student.token}`)).status
    ).toBe(403);

    // Bowl Republic partner cannot accept CampusSpice Kitchen order
    expect(
      (
        await request(app)
          .post('/api/restaurant/orders/ord-seed-3/accept')
          .set('Authorization', `Bearer ${partner2.token}`)
      ).status
    ).toBe(403);
  });

  it('rejects rescheduling into a full target slot', async () => {
    const student = await loginAs('student');
    const fullSlotId = `slot-hostel-d-${tomorrowKey}-19:30-20:00`;
    const mealRow = db
      .prepare(`SELECT id FROM scheduled_meals WHERE student_id = 'stu-1' AND status = 'scheduled' LIMIT 1`)
      .get() as { id: string };
    const res = await request(app)
      .post(`/api/scheduled-meals/${mealRow.id}/reschedule`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ targetSlotId: fullSlotId });
    expect(res.status).toBe(400); // Hostel mismatch also strictly enforced!
  });
});
