import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, setDbInstance, type DbInstance } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';
import { addDaysToDateKey } from '../../shared/dates.js';
import type { Express } from 'express';

let db: DbInstance;
let app: Express;
let tomorrowKey: string;

async function login(key: 'student' | 'student2' | 'student3' | 'restaurant' | 'tiffin' | 'operations') {
  const res = await request(app).post('/api/auth/demo-login').send({ accountKey: key });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

beforeEach(() => {
  db = openDatabase(':memory:');
  setDbInstance(db, ':memory:');
  const seeded = seedDatabase(db, { reset: true });
  tomorrowKey = addDaysToDateKey(seeded.todayKey, 1);
  app = createApp({ db, serveStatic: false });
});

describe('Tiffin Wala — Marketplace, Tiffin Score & RBAC', () => {
  it('lists only approved Tiffin Uncles and excludes pending providers from student discovery', async () => {
    const res = await request(app).get('/api/tiffin/providers');
    expect(res.status).toBe(200);
    const ids = res.body.providers.map((p: { id: string }) => p.id);
    expect(ids).toContain('tp-annapurna');
    expect(ids).toContain('tp-dilli');
    expect(ids).not.toContain('tp-shanti-pending');

    // Dilli has no hygiene verification and no reviews -> honest insufficientData!
    const dilli = res.body.providers.find((p: { id: string }) => p.id === 'tp-dilli');
    expect(dilli.hygieneVerified).toBe(false);
    expect(dilli.score.insufficientData).toBe(true);
    expect(dilli.score.overallScore).toBeNull();
  });

  it('blocks restaurant_partner from accessing Tiffin Uncle portal routes', async () => {
    const partnerTok = await login('restaurant');
    const res = await request(app)
      .get('/api/tiffin/provider/dashboard')
      .set('Authorization', `Bearer ${partnerTok}`);
    expect(res.status).toBe(403);
  });
});

describe('Scenario A & B — Subscription checkout, meal skip, pause, resume, reschedule', () => {
  it('creates monthly subscription with reusable container deposit and supports skip/pause/resume/reschedule', async () => {
    const tok = await login('student');

    // Failed demo payment creates no subscription
    const failRes = await request(app)
      .post('/api/tiffin/subscriptions')
      .set('Authorization', `Bearer ${tok}`)
      .send({
        providerId: 'tp-annapurna',
        duration: 'weekly',
        mealCombo: 'lunch_dinner',
        dietPref: 'veg',
        hostelId: 'hostel-b',
        startDate: addDaysToDateKey(tomorrowKey, 3),
        includeReusableContainer: true,
        simulatePaymentFailure: true,
      });
    expect(failRes.status).toBe(402);

    // Valid subscription checkout with idempotency
    const payload = {
      providerId: 'tp-annapurna',
      duration: 'weekly',
      mealCombo: 'lunch_dinner',
      dietPref: 'veg',
      hostelId: 'hostel-b',
      startDate: addDaysToDateKey(tomorrowKey, 3),
      includeReusableContainer: true,
    };
    const subRes = await request(app)
      .post('/api/tiffin/subscriptions')
      .set('Authorization', `Bearer ${tok}`)
      .set('x-idempotency-key', 'tw-idem-1')
      .send(payload);
    expect(subRes.status).toBe(201);
    expect(subRes.body.subscription.totalMeals).toBe(14);
    expect(subRes.body.subscription.depositMinor).toBe(15000);
    expect(subRes.body.meals).toHaveLength(14);

    // Duplicate checkout replays safely
    const replayRes = await request(app)
      .post('/api/tiffin/subscriptions')
      .set('Authorization', `Bearer ${tok}`)
      .set('x-idempotency-key', 'tw-idem-1')
      .send(payload);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.replayed).toBe(true);

    const subId = subRes.body.subscription.id as string;
    const meal1 = subRes.body.meals[0].id as string;
    const meal2 = subRes.body.meals[1].id as string;

    // Skip meal
    const skipRes = await request(app)
      .post(`/api/tiffin/subscriptions/${subId}/skip`)
      .set('Authorization', `Bearer ${tok}`)
      .send({ mealId: meal1, reason: 'Lab evening' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.subscription.skippedMeals).toBe(1);
    expect(skipRes.body.subscription.remainingMeals).toBe(13);

    // Reschedule meal
    const reschedRes = await request(app)
      .post(`/api/tiffin/subscriptions/${subId}/reschedule`)
      .set('Authorization', `Bearer ${tok}`)
      .send({ mealId: meal2, targetDate: addDaysToDateKey(tomorrowKey, 12) });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.meals.some((m: { status: string }) => m.status === 'rescheduled')).toBe(true);

    // Pause & Resume
    const pauseRes = await request(app)
      .post(`/api/tiffin/subscriptions/${subId}/pause`)
      .set('Authorization', `Bearer ${tok}`)
      .send({ startDate: addDaysToDateKey(tomorrowKey, 5), endDate: addDaysToDateKey(tomorrowKey, 6) });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.subscription.status).toBe('paused');

    const resumeRes = await request(app)
      .post(`/api/tiffin/subscriptions/${subId}/resume`)
      .set('Authorization', `Bearer ${tok}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.subscription.status).toBe('active');
  });
});

describe('Scenario C & D — Tiffin Uncle portal & TiffinLoop container deposit refund', () => {
  it('progresses container lifecycle and refunds deposit ONLY after return & sanitization', async () => {
    const stuTok = await login('student');
    const tiffinTok = await login('tiffin');

    // Request return on seeded delivered container tc-1
    const reqRet = await request(app)
      .post('/api/tiffin/containers/tc-1/return-request')
      .set('Authorization', `Bearer ${stuTok}`)
      .send({ notes: 'Ready at lobby' });
    expect(reqRet.status).toBe(200);
    expect(reqRet.body.container.depositStatus).toBe('held');

    // Provider progresses collected -> returned_to_provider -> cleaning -> ready_for_reuse
    const collected = await request(app)
      .patch('/api/tiffin/provider/containers/tc-1/status')
      .set('Authorization', `Bearer ${tiffinTok}`)
      .send({ status: 'collected' });
    expect(collected.body.container.depositStatus).toBe('refund_eligible');

    await request(app)
      .patch('/api/tiffin/provider/containers/tc-1/status')
      .set('Authorization', `Bearer ${tiffinTok}`)
      .send({ status: 'returned_to_provider' });
    await request(app)
      .patch('/api/tiffin/provider/containers/tc-1/status')
      .set('Authorization', `Bearer ${tiffinTok}`)
      .send({ status: 'cleaning' });
    const ready = await request(app)
      .patch('/api/tiffin/provider/containers/tc-1/status')
      .set('Authorization', `Bearer ${tiffinTok}`)
      .send({ status: 'ready_for_reuse' });
    expect(ready.status).toBe(200);
    expect(ready.body.container.depositStatus).toBe('refunded');

    // Provider updates future weekly menu cleanly without mutating past delivered meals
    const menuRes = await request(app)
      .put('/api/tiffin/provider/menu')
      .set('Authorization', `Bearer ${tiffinTok}`)
      .send({
        dayOfWeek: 'monday',
        mealType: 'lunch',
        dishName: 'Special Malai Kofta Thali',
        description: 'Freshly updated future Monday lunch.',
        isVeg: true,
      });
    expect(menuRes.status).toBe(200);
    const pastMeal = db.prepare("SELECT dish_name_snapshot FROM tiffin_subscription_meals WHERE id = 'tsm-seed-1'").get() as { dish_name_snapshot: string };
    expect(pastMeal.dish_name_snapshot).toBe('Dal Fry, Aloo Sabzi, 4 Phulka & Rice');
  });
});

describe('Scenario E & F — First Bite trial conversion, Group Tiffin & Ops approvals', () => {
  it('completes trial -> verified feedback -> 10% conversion offer & ops approval flow', async () => {
    const stuTok = await login('student');
    const opsTok = await login('operations');

    // First Bite trial
    const trialRes = await request(app)
      .post('/api/tiffin/trials')
      .set('Authorization', `Bearer ${stuTok}`)
      .send({
        providerId: 'tp-healthy',
        mealType: 'lunch',
        serviceDate: tomorrowKey,
        hostelId: 'hostel-b',
      });
    expect(trialRes.status).toBe(201);
    const trialId = trialRes.body.trial.id as string;

    // Submit verified feedback -> unlocks 10% conversion offer
    const fbRes = await request(app)
      .post(`/api/tiffin/trials/${trialId}/feedback`)
      .set('Authorization', `Bearer ${stuTok}`)
      .send({ rating: 5, comment: 'Loved the balanced meal!' });
    expect(fbRes.status).toBe(200);
    expect(fbRes.body.trial.conversionOfferActive).toBe(true);
    expect(fbRes.body.trial.discountPercent).toBe(10);

    // Quote with trialId applies 10% discount server-side
    const quote = await request(app)
      .post('/api/tiffin/subscriptions/quote')
      .set('Authorization', `Bearer ${stuTok}`)
      .send({
        providerId: 'tp-healthy',
        duration: 'weekly',
        mealCombo: 'lunch',
        dietPref: 'veg',
        hostelId: 'hostel-b',
        fromTrialId: trialId,
      });
    expect(quote.status).toBe(200);
    expect(quote.body.discountPercent).toBe(10);

    // Ops approves pending provider -> becomes discoverable!
    const approve = await request(app)
      .post('/api/tiffin/operations/providers/tp-shanti-pending/approve')
      .set('Authorization', `Bearer ${opsTok}`)
      .send({ notes: 'Approved after verification.' });
    expect(approve.status).toBe(200);
    const providersAfter = await request(app).get('/api/tiffin/providers');
    expect(providersAfter.body.providers.some((p: { id: string }) => p.id === 'tp-shanti-pending')).toBe(true);

    // Join seeded Group Tiffin -> hits min_members=3 -> confirmed
    const stu2Tok = await login('student2');
    const joined = await request(app)
      .post('/api/tiffin/groups/join')
      .set('Authorization', `Bearer ${stu2Tok}`)
      .send({ groupCode: 'GRP-HB01' });
    expect(joined.status).toBe(200);
    expect(joined.body.group.status).toBe('confirmed');
  });
});
