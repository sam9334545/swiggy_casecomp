import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { addDaysToDateKey, getDateKeyInTimezone, localDateTimeToIso } from '../../../shared/dates.js';
import {
  DAYS_OF_WEEK,
  MEAL_COMBO_PERIODS,
  TIFFIN_POLICIES,
  type DayOfWeek,
  type TiffinDietPref,
  type TiffinMealCombo,
  type TiffinMealType,
  type TiffinPlanDuration,
  type TiffinSubscription,
  type TiffinSubscriptionMeal,
} from '../../../shared/tiffin.js';
import type { AuthUser } from '../../../shared/types.js';
import {
  checkIdempotency,
  createNotification,
  saveIdempotency,
} from '../audit/auditService.js';
import { processDemoPayment } from '../payments/paymentAdapter.js';
import { getProviderWeeklyMenu, getTiffinProviderById } from './tiffinProviderService.js';

function getDayOfWeekFromDateKey(dateKey: string): DayOfWeek {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const map: DayOfWeek[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return map[dow] ?? DAYS_OF_WEEK[0];
}

function hydrateSubscription(row: Record<string, unknown>): TiffinSubscription {
  return {
    id: String(row.id),
    subscriptionCode: String(row.subscription_code),
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    providerId: String(row.provider_id),
    providerName: row.provider_name ? String(row.provider_name) : undefined,
    kitchenName: row.kitchen_name ? String(row.kitchen_name) : undefined,
    duration: row.duration as TiffinPlanDuration,
    mealCombo: row.meal_combo as TiffinMealCombo,
    dietPref: row.diet_pref as TiffinDietPref,
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    roomOrBlock: String(row.room_or_block),
    deliveryWindow: String(row.delivery_window),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    pauseStartDate: row.pause_start_date ? String(row.pause_start_date) : null,
    pauseEndDate: row.pause_end_date ? String(row.pause_end_date) : null,
    status: row.status as TiffinSubscription['status'],
    totalMeals: Number(row.total_meals),
    consumedMeals: Number(row.consumed_meals),
    skippedMeals: Number(row.skipped_meals),
    remainingMeals: Number(row.remaining_meals),
    pricePerMealMinor: Number(row.price_per_meal_minor),
    subtotalMinor: Number(row.subtotal_minor),
    discountMinor: Number(row.discount_minor),
    depositMinor: Number(row.deposit_minor),
    totalPaidMinor: Number(row.total_paid_minor),
    includeReusableContainer: Boolean(row.include_reusable_container),
    groupId: row.group_id ? String(row.group_id) : null,
    fromTrialId: row.from_trial_id ? String(row.from_trial_id) : null,
    isDemoPayment: Boolean(row.is_demo_payment),
    createdAt: String(row.created_at),
  };
}

function hydrateMeal(row: Record<string, unknown>): TiffinSubscriptionMeal {
  return {
    id: String(row.id),
    subscriptionId: String(row.subscription_id),
    subscriptionCode: row.subscription_code ? String(row.subscription_code) : undefined,
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    providerId: String(row.provider_id),
    providerName: row.provider_name ? String(row.provider_name) : undefined,
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    serviceDate: String(row.service_date),
    mealType: row.meal_type as TiffinMealType,
    deliveryWindow: String(row.delivery_window),
    dishNameSnapshot: String(row.dish_name_snapshot),
    isVeg: Boolean(row.is_veg),
    status: row.status as TiffinSubscriptionMeal['status'],
    cutoffAt: String(row.cutoff_at),
    skipReason: row.skip_reason ? String(row.skip_reason) : null,
    rescheduledFromDate: row.rescheduled_from_date ? String(row.rescheduled_from_date) : null,
  };
}

export interface SubscriptionQuoteInput {
  providerId: string;
  duration: TiffinPlanDuration;
  mealCombo: TiffinMealCombo;
  dietPref: TiffinDietPref;
  hostelId: string;
  startDate?: string;
  includeReusableContainer?: boolean;
  fromTrialId?: string | null;
  groupId?: string | null;
}

export function quoteTiffinSubscription(db: DbInstance, input: SubscriptionQuoteInput) {
  const provider = getTiffinProviderById(db, input.providerId);
  if (!provider.acceptingSubscriptions) {
    throw new AppError(409, 'PROVIDER_NOT_ACCEPTING', `${provider.name} is not accepting new subscriptions right now.`);
  }
  if (!provider.serviceHostels.includes(input.hostelId)) {
    throw new AppError(409, 'HOSTEL_NOT_SERVED', `${provider.name} does not currently serve this hostel.`);
  }

  const periods = MEAL_COMBO_PERIODS[input.mealCombo];
  for (const p of periods) {
    if (!provider.mealTypes.includes(p)) {
      throw new AppError(409, 'MEAL_TYPE_UNAVAILABLE', `${provider.name} does not offer ${p} meals.`);
    }
  }
  if (input.dietPref === 'non_veg' && !provider.dietTypes.includes('non_veg')) {
    throw new AppError(409, 'DIET_UNSUPPORTED', `${provider.name} is a pure vegetarian kitchen.`);
  }

  const days = TIFFIN_POLICIES.durationDays[input.duration];
  const priceMap: Record<TiffinMealType, number> = {
    breakfast: provider.breakfastPriceMinor,
    lunch: provider.lunchPriceMinor,
    dinner: provider.dinnerPriceMinor,
  };
  const dailyRateMinor = periods.reduce((sum, p) => sum + priceMap[p], 0);
  const totalMeals = days * periods.length;
  const subtotalMinor = dailyRateMinor * days;

  let discountPercent = TIFFIN_POLICIES.durationDiscountPercent[input.duration];
  // Validate trial conversion discount server-side only!
  if (input.fromTrialId) {
    const trial = db
      .prepare('SELECT status, discount_percent, provider_id FROM tiffin_trial_orders WHERE id = ?')
      .get(input.fromTrialId) as { status: string; discount_percent: number; provider_id: string } | undefined;
    if (trial && trial.provider_id === provider.id && ['delivered', 'reviewed'].includes(trial.status)) {
      discountPercent = Math.max(discountPercent, trial.discount_percent);
    }
  }
  if (input.groupId) {
    const grp = db
      .prepare('SELECT discount_percent FROM tiffin_groups WHERE id = ? AND provider_id = ?')
      .get(input.groupId, provider.id) as { discount_percent: number } | undefined;
    if (grp) {
      discountPercent = Math.max(discountPercent, grp.discount_percent);
    }
  }

  const discountMinor = Math.round((subtotalMinor * discountPercent) / 100);
  const includeContainer = input.includeReusableContainer !== false;
  const depositMinor = includeContainer ? TIFFIN_POLICIES.containerDepositMinor : 0;
  const totalPayableMinor = subtotalMinor - discountMinor + depositMinor;
  const pricePerMealMinor = Math.round((subtotalMinor - discountMinor) / totalMeals);

  const tz = TIFFIN_POLICIES.defaultTimezone;
  const startDate = input.startDate || addDaysToDateKey(getDateKeyInTimezone(new Date(), tz), 1);
  const endDate = addDaysToDateKey(startDate, days - 1);

  return {
    provider: { id: provider.id, name: provider.name, kitchenName: provider.kitchenName },
    duration: input.duration,
    mealCombo: input.mealCombo,
    periods,
    days,
    totalMeals,
    startDate,
    endDate,
    subtotalMinor,
    discountPercent,
    discountMinor,
    depositMinor,
    pricePerMealMinor,
    totalPayableMinor,
    includeReusableContainer: includeContainer,
    regularComparisonMinor: totalMeals * 14500, // illustrative single-order comparison baseline
    skipPolicy: `Skip or reschedule up to ${TIFFIN_POLICIES.skipCutoffMinutes / 60}h before each delivery window (IST).`,
    pausePolicy: 'Pause anytime for hostel travel/breaks — meals during pause window are skipped and excluded from prep.',
    depositPolicy: includeContainer
      ? '₹150 refundable deposit (demo). Refunded only after reusable steel tiffin return is confirmed.'
      : 'No reusable container deposit.',
    paymentMode: 'demo' as const,
  };
}

export interface CreateSubscriptionInput extends SubscriptionQuoteInput {
  roomOrBlock?: string;
  deliveryWindow?: string;
  idempotencyKey?: string;
  simulatePaymentFailure?: boolean;
}

export function createTiffinSubscription(
  db: DbInstance,
  user: AuthUser,
  input: CreateSubscriptionInput
): { subscription: TiffinSubscription; meals: TiffinSubscriptionMeal[]; replayed: boolean } {
  if (!user.studentId) {
    throw new AppError(403, 'STUDENT_REQUIRED', 'Only student accounts can subscribe to Tiffin Wala.');
  }
  const studentId = user.studentId;
  const scope = `tiffin_sub:${user.id}`;

  return runInTransaction(db, () => {
    const idem = checkIdempotency(db, input.idempotencyKey, scope, input);
    if (idem.hit && idem.responseReference) {
      const sub = getTiffinSubscriptionById(db, idem.responseReference);
      return {
        subscription: sub.subscription,
        meals: sub.meals,
        replayed: true,
      };
    }

    const quote = quoteTiffinSubscription(db, input);

    if (input.simulatePaymentFailure) {
      processDemoPayment(db, {
        studentId,
        amountMinor: quote.totalPayableMinor,
        simulateFailure: true,
        failureReason: 'Simulated demo payment decline during Tiffin subscription checkout.',
      });
      throw new AppError(402, 'PAYMENT_FAILED', 'Demo payment failed. No subscription or meals were created.');
    }

    const nowIso = new Date().toISOString();
    const tz = TIFFIN_POLICIES.defaultTimezone;
    const subId = newId('tsub');
    const subCode = shortCode('TW');
    const deliveryWindowLabel =
      input.deliveryWindow ||
      quote.periods.map((p) => TIFFIN_POLICIES.deliveryWindows[p][0]).join(' / ');

    // Validate provider capacity for startDate
    const providerRow = db
      .prepare('SELECT daily_capacity FROM tiffin_providers WHERE id = ?')
      .get(input.providerId) as { daily_capacity: number };
    const dayLoad = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM tiffin_subscription_meals
         WHERE provider_id = ? AND service_date = ? AND status NOT IN ('skipped','cancelled')`
      )
      .get(input.providerId, quote.startDate) as { cnt: number };
    if (dayLoad.cnt + quote.periods.length > providerRow.daily_capacity) {
      throw new AppError(
        409,
        'PROVIDER_CAPACITY_FULL',
        `Provider has reached daily meal capacity (${providerRow.daily_capacity}) on ${quote.startDate}.`
      );
    }

    db.prepare(`
      INSERT INTO tiffin_subscriptions (
        id, subscription_code, student_id, provider_id, duration, meal_combo, diet_pref,
        hostel_id, room_or_block, delivery_window, start_date, end_date,
        pause_start_date, pause_end_date, status, total_meals, consumed_meals, skipped_meals,
        remaining_meals, price_per_meal_minor, subtotal_minor, discount_minor, deposit_minor,
        total_paid_minor, include_reusable_container, group_id, from_trial_id, is_demo_payment,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'active', ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      subId, subCode, studentId, input.providerId, input.duration, input.mealCombo, input.dietPref,
      input.hostelId, input.roomOrBlock?.trim() || 'Hostel Lobby', deliveryWindowLabel,
      quote.startDate, quote.endDate,
      quote.totalMeals, quote.totalMeals,
      quote.pricePerMealMinor, quote.subtotalMinor, quote.discountMinor,
      quote.depositMinor, quote.totalPayableMinor,
      quote.includeReusableContainer ? 1 : 0,
      input.groupId ?? null, input.fromTrialId ?? null, nowIso, nowIso
    );

    processDemoPayment(db, {
      studentId,
      amountMinor: quote.totalPayableMinor,
    });

    // Generate calendar meals from weekly rotating menu
    const menuItems = getProviderWeeklyMenu(db, input.providerId);
    const menuMap = new Map(menuItems.map((m) => [`${m.dayOfWeek}:${m.mealType}`, m]));
    const insertMeal = db.prepare(`
      INSERT INTO tiffin_subscription_meals (
        id, subscription_id, student_id, provider_id, hostel_id, service_date, meal_type,
        delivery_window, dish_name_snapshot, is_veg, status, cutoff_at, skip_reason,
        rescheduled_from_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, NULL, NULL, ?, ?)
    `);

    for (let d = 0; d < quote.days; d++) {
      const dateKey = addDaysToDateKey(quote.startDate, d);
      const dow = getDayOfWeekFromDateKey(dateKey);
      for (const period of quote.periods) {
        const menu = menuMap.get(`${dow}:${period}`);
        const dishName = menu?.dishName || `Home-style ${period} tiffin`;
        const isVeg = input.dietPref === 'veg' ? true : menu?.isVeg ?? true;
        const win = TIFFIN_POLICIES.deliveryWindows[period][0];
        const [sh, sm] = win.split('-')[0].split(':').map(Number);
        const startIso = localDateTimeToIso(dateKey, sh, sm, tz);
        const cutoffAt = new Date(
          new Date(startIso).getTime() - TIFFIN_POLICIES.skipCutoffMinutes * 60_000
        ).toISOString();

        insertMeal.run(
          newId('tsm'), subId, studentId, input.providerId, input.hostelId,
          dateKey, period, win, dishName, isVeg ? 1 : 0, cutoffAt, nowIso, nowIso
        );
      }
    }

    // Assign TiffinLoop reusable stainless-steel container if selected
    if (quote.includeReusableContainer) {
      const cId = newId('tc');
      const cCode = shortCode('TL');
      db.prepare(`
        INSERT INTO tiffin_containers (
          id, container_code, provider_id, student_id, subscription_id, status,
          deposit_minor, deposit_status, return_due_date, reuse_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'assigned', ?, 'held', ?, 0, ?, ?)
      `).run(
        cId, cCode, input.providerId, studentId, subId,
        TIFFIN_POLICIES.containerDepositMinor,
        addDaysToDateKey(quote.endDate, 2),
        nowIso, nowIso
      );
      db.prepare(`
        INSERT INTO tiffin_container_events (id, container_id, previous_status, new_status, actor_id, actor_role, notes, created_at)
        VALUES (?, ?, NULL, 'assigned', ?, ?, 'Assigned reusable steel tiffin on subscription checkout (demo).', ?)
      `).run(newId('tce'), cId, user.id, user.role, nowIso);
    }

    // Mark trial converted if coming from First Bite offer
    if (input.fromTrialId) {
      db.prepare(
        `UPDATE tiffin_trial_orders SET status = 'converted', converted_subscription_id = ?, updated_at = ? WHERE id = ? AND student_id = ?`
      ).run(subId, nowIso, input.fromTrialId, studentId);
    }

    createNotification(db, {
      userId: user.id,
      title: `Tiffin Pass ${subCode} active!`,
      message: `${quote.totalMeals} ghar-ka-khana meals scheduled with ${quote.provider.name} (${quote.startDate} to ${quote.endDate}).`,
      category: 'meal_pass',
    });

    saveIdempotency(db, input.idempotencyKey, scope, idem.requestHash, subId);

    const created = getTiffinSubscriptionById(db, subId);
    return { ...created, replayed: false };
  });
}

const SUB_SELECT = `
  SELECT s.*, st.full_name AS student_name, p.name AS provider_name, p.kitchen_name, h.name AS hostel_name
  FROM tiffin_subscriptions s
  JOIN students st ON st.id = s.student_id
  JOIN tiffin_providers p ON p.id = s.provider_id
  JOIN hostels h ON h.id = s.hostel_id
`;

const MEAL_SELECT = `
  SELECT m.*, s.subscription_code, st.full_name AS student_name, p.name AS provider_name, h.name AS hostel_name
  FROM tiffin_subscription_meals m
  JOIN tiffin_subscriptions s ON s.id = m.subscription_id
  JOIN students st ON st.id = m.student_id
  JOIN tiffin_providers p ON p.id = m.provider_id
  JOIN hostels h ON h.id = m.hostel_id
`;

export function getTiffinSubscriptionById(db: DbInstance, id: string) {
  const row = db
    .prepare(`${SUB_SELECT} WHERE s.id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND', 'Tiffin subscription not found.');
  const meals = (
    db
      .prepare(`${MEAL_SELECT} WHERE m.subscription_id = ? ORDER BY m.service_date ASC, m.meal_type ASC`)
      .all(id) as Array<Record<string, unknown>>
  ).map(hydrateMeal);
  return { subscription: hydrateSubscription(row), meals };
}

export function listStudentTiffinSubscriptions(db: DbInstance, studentId: string): TiffinSubscription[] {
  const rows = db
    .prepare(`${SUB_SELECT} WHERE s.student_id = ? ORDER BY s.created_at DESC`)
    .all(studentId) as Array<Record<string, unknown>>;
  return rows.map(hydrateSubscription);
}

export function skipTiffinMeal(
  db: DbInstance,
  user: AuthUser,
  subscriptionId: string,
  mealId: string,
  reason = 'Skipped by student',
  now = new Date()
) {
  return runInTransaction(db, () => {
    const mealRow = db
      .prepare(`${MEAL_SELECT} WHERE m.id = ? AND m.subscription_id = ?`)
      .get(mealId, subscriptionId) as Record<string, unknown> | undefined;
    if (!mealRow) throw new AppError(404, 'TIFFIN_MEAL_NOT_FOUND', 'Scheduled tiffin meal not found.');
    const meal = hydrateMeal(mealRow);
    if (user.role === 'student' && meal.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only manage your own subscription meals.');
    }
    if (meal.status === 'skipped') {
      return getTiffinSubscriptionById(db, subscriptionId);
    }
    if (!['scheduled', 'rescheduled'].includes(meal.status)) {
      throw new AppError(409, 'MEAL_NOT_SKIPPABLE', `Cannot skip a meal in "${meal.status}" status.`);
    }
    if (now.getTime() >= new Date(meal.cutoffAt).getTime()) {
      throw new AppError(409, 'SKIP_CUTOFF_PASSED', 'Skip cutoff (3 hours prior, IST) has passed for this meal.');
    }

    const nowIso = now.toISOString();
    db.prepare(`UPDATE tiffin_subscription_meals SET status = 'skipped', skip_reason = ?, updated_at = ? WHERE id = ?`).run(
      reason.trim() || 'Skipped by student', nowIso, mealId
    );
    db.prepare(`
      UPDATE tiffin_subscriptions
      SET skipped_meals = skipped_meals + 1,
          remaining_meals = MAX(0, remaining_meals - 1),
          updated_at = ?
      WHERE id = ?
    `).run(nowIso, subscriptionId);

    createNotification(db, {
      userId: user.id,
      title: `Tiffin skipped (${meal.serviceDate} ${meal.mealType})`,
      message: `${meal.dishNameSnapshot} marked skipped before cutoff.`,
      category: 'meal_pass',
    });

    return getTiffinSubscriptionById(db, subscriptionId);
  });
}

export function pauseTiffinSubscription(
  db: DbInstance,
  user: AuthUser,
  subscriptionId: string,
  pauseStartDate: string,
  pauseEndDate: string
) {
  return runInTransaction(db, () => {
    const { subscription } = getTiffinSubscriptionById(db, subscriptionId);
    if (user.role === 'student' && subscription.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only pause your own subscription.');
    }
    if (subscription.status !== 'active') {
      throw new AppError(409, 'NOT_ACTIVE', 'Only an active subscription can be paused.');
    }
    if (pauseEndDate < pauseStartDate) {
      throw new AppError(400, 'INVALID_RANGE', 'Pause end date must be on or after start date.');
    }

    const nowIso = new Date().toISOString();
    // Mark affected scheduled meals in range skipped with clear pause reason
    const affected = db
      .prepare(
        `UPDATE tiffin_subscription_meals
         SET status = 'skipped', skip_reason = 'Subscription paused', updated_at = ?
         WHERE subscription_id = ? AND service_date >= ? AND service_date <= ? AND status IN ('scheduled','rescheduled')`
      )
      .run(nowIso, subscriptionId, pauseStartDate, pauseEndDate);

    db.prepare(`
      UPDATE tiffin_subscriptions
      SET status = 'paused', pause_start_date = ?, pause_end_date = ?,
          skipped_meals = skipped_meals + ?,
          remaining_meals = MAX(0, remaining_meals - ?),
          updated_at = ?
      WHERE id = ?
    `).run(pauseStartDate, pauseEndDate, affected.changes, affected.changes, nowIso, subscriptionId);

    createNotification(db, {
      userId: user.id,
      title: `Subscription ${subscription.subscriptionCode} paused`,
      message: `${affected.changes} meal(s) between ${pauseStartDate} and ${pauseEndDate} paused.`,
      category: 'meal_pass',
    });

    return { ...getTiffinSubscriptionById(db, subscriptionId), pausedMealsCount: Number(affected.changes) };
  });
}

export function resumeTiffinSubscription(db: DbInstance, user: AuthUser, subscriptionId: string) {
  return runInTransaction(db, () => {
    const { subscription } = getTiffinSubscriptionById(db, subscriptionId);
    if (user.role === 'student' && subscription.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only resume your own subscription.');
    }
    if (subscription.status !== 'paused') {
      throw new AppError(409, 'NOT_PAUSED', 'Subscription is not currently paused.');
    }
    db.prepare(
      `UPDATE tiffin_subscriptions SET status = 'active', pause_start_date = NULL, pause_end_date = NULL, updated_at = ? WHERE id = ?`
    ).run(new Date().toISOString(), subscriptionId);
    return getTiffinSubscriptionById(db, subscriptionId);
  });
}

export function rescheduleTiffinMeal(
  db: DbInstance,
  user: AuthUser,
  subscriptionId: string,
  mealId: string,
  targetDate: string,
  targetWindow?: string,
  now = new Date()
) {
  return runInTransaction(db, () => {
    const mealRow = db
      .prepare(`${MEAL_SELECT} WHERE m.id = ? AND m.subscription_id = ?`)
      .get(mealId, subscriptionId) as Record<string, unknown> | undefined;
    if (!mealRow) throw new AppError(404, 'TIFFIN_MEAL_NOT_FOUND', 'Meal not found.');
    const meal = hydrateMeal(mealRow);
    if (user.role === 'student' && meal.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only reschedule your own meals.');
    }
    if (!['scheduled', 'rescheduled'].includes(meal.status)) {
      throw new AppError(409, 'MEAL_NOT_RESCHEDULABLE', `Meal in "${meal.status}" status cannot be rescheduled.`);
    }
    if (now.getTime() >= new Date(meal.cutoffAt).getTime()) {
      throw new AppError(409, 'RESCHEDULE_CUTOFF_PASSED', 'Reschedule cutoff (3 hours prior, IST) has passed.');
    }

    const win = targetWindow || meal.deliveryWindow;
    const [sh, sm] = win.split('-')[0].split(':').map(Number);
    const startIso = localDateTimeToIso(targetDate, sh, sm, TIFFIN_POLICIES.defaultTimezone);
    const newCutoff = new Date(
      new Date(startIso).getTime() - TIFFIN_POLICIES.rescheduleCutoffMinutes * 60_000
    ).toISOString();

    db.prepare(`
      UPDATE tiffin_subscription_meals
      SET service_date = ?, delivery_window = ?, status = 'rescheduled',
          rescheduled_from_date = ?, cutoff_at = ?, updated_at = ?
      WHERE id = ?
    `).run(targetDate, win, meal.serviceDate, newCutoff, now.toISOString(), mealId);

    return getTiffinSubscriptionById(db, subscriptionId);
  });
}
