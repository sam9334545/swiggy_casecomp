import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { addDaysToDateKey, formatDateTimeInTz, formatTimezoneAbbr, getDateKeyInTimezone } from '../../../shared/dates.js';
import { DELIVERY_WINDOWS, DEMO_POLICIES, findMealPassPlan, MEAL_PASS_PLANS } from '../../../shared/policies.js';
import type {
  AuthUser,
  MealPass,
  MealPassPlan,
  MealPeriod,
  MealSelection,
  ScheduledMeal,
} from '../../../shared/types.js';
import {
  checkIdempotency,
  createNotification,
  recordStatusEvent,
  saveIdempotency,
} from '../audit/auditService.js';
import { processDemoPayment } from '../payments/paymentAdapter.js';

export interface MealPassQuoteInput {
  planDays: 5 | 7;
  mealSelection: MealSelection;
  restaurantId: string;
  hostelId: string;
  startDate?: string;
  lunchMenuItemId?: string | null;
  dinnerMenuItemId?: string | null;
  preferredLunchWindow?: string | null;
  preferredDinnerWindow?: string | null;
}

export interface PurchaseMealPassInput extends MealPassQuoteInput {
  idempotencyKey?: string;
  simulatePaymentFailure?: boolean;
}

function hydrateMealPass(db: DbInstance, row: Record<string, unknown>): MealPass {
  const passId = String(row.id);
  const counts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped_cnt,
         SUM(CASE WHEN status IN ('released_to_order', 'preparing', 'ready', 'picked_up', 'delivered') THEN 1 ELSE 0 END) AS used_cnt
       FROM scheduled_meals WHERE meal_pass_id = ?`
    )
    .get(passId) as { skipped_cnt: number | null; used_cnt: number | null };

  return {
    id: passId,
    passCode: String(row.pass_code),
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    campusId: String(row.campus_id),
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    restaurantId: String(row.restaurant_id),
    restaurantName: row.restaurant_name ? String(row.restaurant_name) : undefined,
    planDays: Number(row.plan_days) as 5 | 7,
    mealSelection: row.meal_selection as MealSelection,
    defaultMenuItemLunchId: row.default_menu_item_lunch_id ? String(row.default_menu_item_lunch_id) : null,
    defaultMenuItemLunchName: row.lunch_item_name ? String(row.lunch_item_name) : null,
    defaultMenuItemDinnerId: row.default_menu_item_dinner_id ? String(row.default_menu_item_dinner_id) : null,
    defaultMenuItemDinnerName: row.dinner_item_name ? String(row.dinner_item_name) : null,
    preferredLunchWindow: row.preferred_lunch_window ? String(row.preferred_lunch_window) : null,
    preferredDinnerWindow: row.preferred_dinner_window ? String(row.preferred_dinner_window) : null,
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    status: row.status as MealPass['status'],
    totalEntitlements: Number(row.total_entitlements),
    remainingEntitlements: Number(row.remaining_entitlements),
    skippedCount: Number(counts.skipped_cnt ?? 0),
    usedCount: Number(counts.used_cnt ?? 0),
    priceMinor: Number(row.price_minor),
    currency: String(row.currency),
    termsVersion: String(row.terms_version),
    isDemoPayment: Boolean(row.is_demo_payment),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function hydrateScheduledMeal(row: Record<string, unknown>): ScheduledMeal {
  return {
    id: String(row.id),
    mealPassId: String(row.meal_pass_id),
    passCode: row.pass_code ? String(row.pass_code) : undefined,
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    restaurantId: String(row.restaurant_id),
    restaurantName: row.restaurant_name ? String(row.restaurant_name) : undefined,
    menuItemId: String(row.menu_item_id),
    mealNameSnapshot: String(row.meal_name_snapshot),
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    deliverySlotId: String(row.delivery_slot_id),
    slotLabel: row.slot_label ? String(row.slot_label) : undefined,
    slotStartAt: row.slot_start_at ? String(row.slot_start_at) : undefined,
    slotEndAt: row.slot_end_at ? String(row.slot_end_at) : undefined,
    serviceDate: String(row.service_date),
    mealPeriod: row.meal_period as MealPeriod,
    status: row.status as ScheduledMeal['status'],
    cutoffAt: String(row.cutoff_at),
    linkedOrderId: row.linked_order_id ? String(row.linked_order_id) : null,
    skipReason: row.skip_reason ? String(row.skip_reason) : null,
    rescheduledFromDate: row.rescheduled_from_date ? String(row.rescheduled_from_date) : null,
    rescheduledFromSlotId: row.rescheduled_from_slot_id ? String(row.rescheduled_from_slot_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const PASS_SELECT = `
  SELECT mp.*,
         s.full_name AS student_name,
         h.name AS hostel_name,
         r.name AS restaurant_name,
         ml.name AS lunch_item_name,
         md.name AS dinner_item_name
  FROM meal_passes mp
  JOIN students s ON s.id = mp.student_id
  JOIN hostels h ON h.id = mp.hostel_id
  JOIN restaurants r ON r.id = mp.restaurant_id
  LEFT JOIN menu_items ml ON ml.id = mp.default_menu_item_lunch_id
  LEFT JOIN menu_items md ON md.id = mp.default_menu_item_dinner_id
`;

const SCHEDULED_SELECT = `
  SELECT sm.*,
         mp.pass_code AS pass_code,
         s.full_name AS student_name,
         r.name AS restaurant_name,
         h.name AS hostel_name,
         ds.label AS slot_label,
         ds.start_at AS slot_start_at,
         ds.end_at AS slot_end_at
  FROM scheduled_meals sm
  JOIN meal_passes mp ON mp.id = sm.meal_pass_id
  JOIN students s ON s.id = sm.student_id
  JOIN restaurants r ON r.id = sm.restaurant_id
  JOIN hostels h ON h.id = sm.hostel_id
  JOIN delivery_slots ds ON ds.id = sm.delivery_slot_id
`;

export function listMealPassPlans(): MealPassPlan[] {
  return MEAL_PASS_PLANS;
}

export function quoteMealPass(db: DbInstance, input: MealPassQuoteInput) {
  const plan = findMealPassPlan(input.planDays, input.mealSelection);
  const restaurant = db
    .prepare('SELECT id, name, active, accepting_orders FROM restaurants WHERE id = ?')
    .get(input.restaurantId) as
    | { id: string; name: string; active: number; accepting_orders: number }
    | undefined;
  if (!restaurant || !restaurant.active || !restaurant.accepting_orders) {
    throw new AppError(
      409,
      'RESTAURANT_UNAVAILABLE',
      'Selected restaurant is unavailable for new Exam Week Meal Passes.'
    );
  }
  const hostel = db
    .prepare(
      `SELECT h.id, h.name, h.campus_id, c.timezone
       FROM hostels h JOIN campuses c ON c.id = h.campus_id WHERE h.id = ?`
    )
    .get(input.hostelId) as { id: string; name: string; campus_id: string; timezone: string } | undefined;
  if (!hostel) {
    throw new AppError(404, 'HOSTEL_NOT_FOUND', 'Delivery hostel not found.');
  }

  const todayKey = getDateKeyInTimezone(new Date(), hostel.timezone);
  const startDate = input.startDate || addDaysToDateKey(todayKey, 1);
  const endDate = addDaysToDateKey(startDate, input.planDays - 1);

  return {
    plan,
    restaurant: { id: restaurant.id, name: restaurant.name },
    hostel: { id: hostel.id, campusId: hostel.campus_id, name: hostel.name, timezone: hostel.timezone },
    startDate,
    endDate,
    cutoffPolicyText: `Skip or reschedule allowed up to ${plan.skipCutoffMinutes / 60} hours before each delivery window (${formatTimezoneAbbr(hostel.timezone)}).`,
    refundPolicyText: plan.refundPolicySummary,
    paymentMode: 'demo' as const,
  };
}

export function getMealPassById(db: DbInstance, passId: string): MealPass | null {
  const row = db
    .prepare(`${PASS_SELECT} WHERE mp.id = ?`)
    .get(passId) as Record<string, unknown> | undefined;
  return row ? hydrateMealPass(db, row) : null;
}

export function listStudentMealPasses(db: DbInstance, studentId: string): MealPass[] {
  const rows = db
    .prepare(`${PASS_SELECT} WHERE mp.student_id = ? ORDER BY mp.created_at DESC`)
    .all(studentId) as Array<Record<string, unknown>>;
  return rows.map((r) => hydrateMealPass(db, r));
}

export function getMealPassCalendar(db: DbInstance, passId: string): ScheduledMeal[] {
  const rows = db
    .prepare(`${SCHEDULED_SELECT} WHERE sm.meal_pass_id = ? ORDER BY sm.service_date ASC, sm.meal_period DESC`)
    .all(passId) as Array<Record<string, unknown>>;
  return rows.map(hydrateScheduledMeal);
}

export function purchaseMealPass(
  db: DbInstance,
  user: AuthUser,
  input: PurchaseMealPassInput
): { mealPass: MealPass; scheduledMeals: ScheduledMeal[]; replayed: boolean } {
  if (!user.studentId) {
    throw new AppError(403, 'STUDENT_REQUIRED', 'Only student accounts can purchase an Exam Week Meal Pass.');
  }
  const studentId = user.studentId;
  const scope = `meal_pass:${user.id}`;

  return runInTransaction(db, () => {
    const idem = checkIdempotency(db, input.idempotencyKey, scope, input);
    if (idem.hit && idem.responseReference) {
      const existing = getMealPassById(db, idem.responseReference);
      if (existing) {
        return {
          mealPass: existing,
          scheduledMeals: getMealPassCalendar(db, existing.id),
          replayed: true,
        };
      }
    }

    const quote = quoteMealPass(db, input);
    const { plan, hostel, startDate, endDate } = quote;

    // Resolve default lunch/dinner menu items
    const resolveDefaultItem = (requestedId: string | null | undefined, period: MealPeriod) => {
      if (requestedId) {
        const row = db
          .prepare(
            'SELECT id, name, is_available FROM menu_items WHERE id = ? AND restaurant_id = ?'
          )
          .get(requestedId, input.restaurantId) as
          | { id: string; name: string; is_available: number }
          | undefined;
        if (!row || !row.is_available) {
          throw new AppError(
            409,
            'MEAL_ITEM_UNAVAILABLE',
            `Selected ${period} meal option is unavailable for this restaurant.`
          );
        }
        return row;
      }
      const fallback = db
        .prepare(
          `SELECT id, name FROM menu_items
           WHERE restaurant_id = ? AND is_available = 1
           ORDER BY is_pass_eligible DESC, name ASC LIMIT 1`
        )
        .get(input.restaurantId) as { id: string; name: string } | undefined;
      if (!fallback) {
        throw new AppError(409, 'NO_MEAL_OPTIONS', 'Restaurant has no available meal items.');
      }
      return fallback;
    };

    const wantsLunch = input.mealSelection === 'lunch' || input.mealSelection === 'both';
    const wantsDinner = input.mealSelection === 'dinner' || input.mealSelection === 'both';
    const lunchItem = wantsLunch ? resolveDefaultItem(input.lunchMenuItemId, 'lunch') : null;
    const dinnerItem = wantsDinner ? resolveDefaultItem(input.dinnerMenuItemId, 'dinner') : null;

    const lunchWindow = wantsLunch
      ? input.preferredLunchWindow || DELIVERY_WINDOWS.lunch[0].code
      : null;
    const dinnerWindow = wantsDinner
      ? input.preferredDinnerWindow || DELIVERY_WINDOWS.dinner[0].code
      : null;

    // Simulated payment failure edge case
    if (input.simulatePaymentFailure) {
      processDemoPayment(db, {
        studentId,
        amountMinor: plan.priceMinor,
        simulateFailure: true,
        failureReason: 'Simulated demo payment decline during Meal Pass checkout.',
      });
      throw new AppError(
        402,
        'PAYMENT_FAILED',
        'Demo payment failed. Your Meal Pass was not activated and no scheduled meals were created.',
        { nextStep: 'Retry payment without simulated failure.' }
      );
    }

    const nowIso = new Date().toISOString();
    const passId = newId('pass');
    const passCode = shortCode('MP');

    db.prepare(`
      INSERT INTO meal_passes (
        id, pass_code, student_id, campus_id, hostel_id, restaurant_id,
        plan_days, meal_selection, default_menu_item_lunch_id, default_menu_item_dinner_id,
        preferred_lunch_window, preferred_dinner_window, start_date, end_date,
        status, total_entitlements, remaining_entitlements, price_minor, currency,
        terms_version, is_demo_payment, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, 'INR', ?, 1, ?, ?)
    `).run(
      passId,
      passCode,
      studentId,
      hostel.campusId,
      hostel.id,
      input.restaurantId,
      plan.planDays,
      plan.mealSelection,
      lunchItem?.id ?? null,
      dinnerItem?.id ?? null,
      lunchWindow,
      dinnerWindow,
      startDate,
      endDate,
      plan.includedMeals,
      plan.includedMeals,
      plan.priceMinor,
      plan.termsVersion,
      nowIso,
      nowIso
    );

    processDemoPayment(db, {
      studentId,
      mealPassId: passId,
      amountMinor: plan.priceMinor,
    });

    // Generate individual scheduled meal rows & reserve delivery slots
    const insertMeal = db.prepare(`
      INSERT INTO scheduled_meals (
        id, meal_pass_id, student_id, restaurant_id, menu_item_id, meal_name_snapshot,
        hostel_id, delivery_slot_id, service_date, meal_period, status, cutoff_at,
        linked_order_id, skip_reason, rescheduled_from_date, rescheduled_from_slot_id,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, NULL, NULL, NULL, NULL, ?, ?)
    `);

    const periods: MealPeriod[] =
      input.mealSelection === 'both'
        ? ['lunch', 'dinner']
        : [input.mealSelection];

    for (let d = 0; d < plan.planDays; d++) {
      const serviceDate = addDaysToDateKey(startDate, d);
      for (const period of periods) {
        const winCode = period === 'lunch' ? lunchWindow! : dinnerWindow!;
        const slotId = `slot-${hostel.id}-${serviceDate}-${winCode}`;
        const slot = db
          .prepare('SELECT id, start_at, capacity, reserved_count, status FROM delivery_slots WHERE id = ?')
          .get(slotId) as
          | { id: string; start_at: string; capacity: number; reserved_count: number; status: string }
          | undefined;

        if (!slot || slot.status !== 'open' || slot.reserved_count >= slot.capacity) {
          throw new AppError(
            409,
            'SLOT_FULL',
            `Delivery window ${winCode} on ${serviceDate} for ${hostel.name} is full or unavailable.`,
            { nextStep: 'Choose a different preferred window or start date.' }
          );
        }

        const bump = db
          .prepare(
            `UPDATE delivery_slots
             SET reserved_count = reserved_count + 1,
                 status = CASE WHEN reserved_count + 1 >= capacity THEN 'full' ELSE 'open' END,
                 updated_at = ?
             WHERE id = ? AND status = 'open' AND reserved_count < capacity`
          )
          .run(nowIso, slotId);

        if (bump.changes !== 1) {
          throw new AppError(
            409,
            'SLOT_FULL',
            `Delivery window ${winCode} on ${serviceDate} just filled up.`
          );
        }

        const item = period === 'lunch' ? lunchItem! : dinnerItem!;
        const cutoffAt = new Date(
          new Date(slot.start_at).getTime() - DEMO_POLICIES.skipCutoffMinutes * 60_000
        ).toISOString();

        insertMeal.run(
          newId('sm'),
          passId,
          studentId,
          input.restaurantId,
          item.id,
          item.name,
          hostel.id,
          slotId,
          serviceDate,
          period,
          cutoffAt,
          nowIso,
          nowIso
        );
      }
    }

    recordStatusEvent(db, {
      entityType: 'meal_pass',
      entityId: passId,
      previousStatus: 'pending_payment',
      newStatus: 'active',
      actorId: user.id,
      actorRole: user.role,
      reason: `Activated ${plan.name} via demo payment`,
      metadata: { includedMeals: plan.includedMeals, startDate, endDate, simulatedPayment: true },
    });

    createNotification(db, {
      userId: user.id,
      title: `Meal Pass ${passCode} active`,
      message: `${plan.includedMeals} scheduled meals added to your calendar (${startDate} to ${endDate}). Skip cutoff is 2h prior (IST).`,
      category: 'meal_pass',
    });

    saveIdempotency(db, input.idempotencyKey, scope, idem.requestHash, passId);

    return {
      mealPass: getMealPassById(db, passId)!,
      scheduledMeals: getMealPassCalendar(db, passId),
      replayed: false,
    };
  });
}

export function skipScheduledMeal(
  db: DbInstance,
  user: AuthUser,
  scheduledMealId: string,
  reason = 'Skipped by student before cutoff',
  idempotencyKey?: string,
  now = new Date()
): { scheduledMeal: ScheduledMeal; mealPass: MealPass; replayed: boolean } {
  const scope = `skip_meal:${user.id}:${scheduledMealId}`;
  return runInTransaction(db, () => {
    const idem = checkIdempotency(db, idempotencyKey, scope, { scheduledMealId, reason });
    if (idem.hit) {
      const mealRow = db
        .prepare(`${SCHEDULED_SELECT} WHERE sm.id = ?`)
        .get(scheduledMealId) as Record<string, unknown>;
      const meal = hydrateScheduledMeal(mealRow);
      return {
        scheduledMeal: meal,
        mealPass: getMealPassById(db, meal.mealPassId)!,
        replayed: true,
      };
    }

    const row = db
      .prepare(`${SCHEDULED_SELECT} WHERE sm.id = ?`)
      .get(scheduledMealId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new AppError(404, 'MEAL_NOT_FOUND', 'Scheduled meal not found.');
    }
    const meal = hydrateScheduledMeal(row);
    if (user.role === 'student' && meal.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only manage meals on your own pass.');
    }

    const pass = getMealPassById(db, meal.mealPassId)!;
    if (pass.status !== 'active') {
      throw new AppError(
        409,
        'PASS_NOT_ACTIVE',
        `Cannot skip a meal while your pass is "${pass.status}".`
      );
    }
    if (meal.status === 'skipped') {
      // Idempotent guard: never deduct/credit balance twice
      return { scheduledMeal: meal, mealPass: pass, replayed: true };
    }
    if (!['scheduled', 'rescheduled'].includes(meal.status)) {
      throw new AppError(
        409,
        'MEAL_NOT_SKIPPABLE',
        `Meal cannot be skipped in "${meal.status}" status.`
      );
    }

    const campusTzRow = db
      .prepare(
        `SELECT c.timezone FROM campuses c JOIN meal_passes mp ON mp.campus_id = c.id WHERE mp.id = ?`
      )
      .get(pass.id) as { timezone: string };
    const tz = campusTzRow?.timezone || DEMO_POLICIES.defaultTimezone;

    if (now.getTime() >= new Date(meal.cutoffAt).getTime()) {
      throw new AppError(
        409,
        'SKIP_CUTOFF_PASSED',
        `Your meal could not be skipped because the cutoff (${formatDateTimeInTz(meal.cutoffAt, tz)} ${formatTimezoneAbbr(tz)}) has passed.`,
        { nextStep: 'Skipped meals must be submitted at least 2 hours before the delivery window.' }
      );
    }

    const nowIso = now.toISOString();
    // Mark meal skipped (preserving historical record!)
    db.prepare(
      `UPDATE scheduled_meals SET status = 'skipped', skip_reason = ?, updated_at = ? WHERE id = ?`
    ).run(reason.trim() || 'Skipped by student', nowIso, scheduledMealId);

    // Decrement active remaining_entitlements by 1 (tracks remaining upcoming scheduled credits accurately)
    db.prepare(
      `UPDATE meal_passes
       SET remaining_entitlements = MAX(0, remaining_entitlements - 1), updated_at = ?
       WHERE id = ?`
    ).run(nowIso, pass.id);

    // Release reserved slot capacity so another student can book it
    db.prepare(
      `UPDATE delivery_slots
       SET reserved_count = MAX(0, reserved_count - 1),
           status = CASE WHEN status = 'full' AND reserved_count - 1 < capacity THEN 'open' ELSE status END,
           updated_at = ?
       WHERE id = ?`
    ).run(nowIso, meal.deliverySlotId);

    recordStatusEvent(db, {
      entityType: 'scheduled_meal',
      entityId: scheduledMealId,
      previousStatus: meal.status,
      newStatus: 'skipped',
      actorId: user.id,
      actorRole: user.role,
      reason,
      metadata: { cutoffAt: meal.cutoffAt, timezone: tz },
    });

    createNotification(db, {
      userId: user.id,
      title: `Meal skipped (${meal.serviceDate} ${meal.mealPeriod})`,
      message: `${meal.mealNameSnapshot} was skipped before cutoff. History is retained and remaining scheduled meals updated.`,
      category: 'meal_pass',
    });

    saveIdempotency(db, idempotencyKey, scope, idem.requestHash, scheduledMealId);

    const updatedRow = db
      .prepare(`${SCHEDULED_SELECT} WHERE sm.id = ?`)
      .get(scheduledMealId) as Record<string, unknown>;
    return {
      scheduledMeal: hydrateScheduledMeal(updatedRow),
      mealPass: getMealPassById(db, pass.id)!,
      replayed: false,
    };
  });
}

export function rescheduleScheduledMeal(
  db: DbInstance,
  user: AuthUser,
  scheduledMealId: string,
  targetSlotId: string,
  now = new Date()
): { scheduledMeal: ScheduledMeal; mealPass: MealPass } {
  return runInTransaction(db, () => {
    const row = db
      .prepare(`${SCHEDULED_SELECT} WHERE sm.id = ?`)
      .get(scheduledMealId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new AppError(404, 'MEAL_NOT_FOUND', 'Scheduled meal not found.');
    }
    const meal = hydrateScheduledMeal(row);
    if (user.role === 'student' && meal.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only reschedule meals on your own pass.');
    }
    const pass = getMealPassById(db, meal.mealPassId)!;
    if (pass.status !== 'active') {
      throw new AppError(409, 'PASS_NOT_ACTIVE', `Cannot reschedule while pass is "${pass.status}".`);
    }
    if (!['scheduled', 'rescheduled'].includes(meal.status)) {
      throw new AppError(409, 'MEAL_NOT_RESCHEDULABLE', `Meal cannot be rescheduled in "${meal.status}" status.`);
    }

    if (now.getTime() >= new Date(meal.cutoffAt).getTime()) {
      throw new AppError(
        409,
        'RESCHEDULE_CUTOFF_PASSED',
        'Reschedule cutoff has passed for this meal.',
        { nextStep: 'Choose a later upcoming meal to reschedule.' }
      );
    }

    if (targetSlotId === meal.deliverySlotId) {
      throw new AppError(400, 'SAME_SLOT', 'Select a different delivery window to reschedule.');
    }

    const targetSlot = db
      .prepare('SELECT * FROM delivery_slots WHERE id = ?')
      .get(targetSlotId) as
      | {
          id: string;
          hostel_id: string;
          service_date: string;
          meal_period: MealPeriod;
          start_at: string;
          capacity: number;
          reserved_count: number;
          status: string;
        }
      | undefined;
    if (!targetSlot || targetSlot.hostel_id !== meal.hostelId) {
      throw new AppError(400, 'INVALID_TARGET_SLOT', 'Target delivery window must be at your hostel.');
    }

    const nowIso = now.toISOString();
    // Reserve new slot atomically
    const bump = db
      .prepare(
        `UPDATE delivery_slots
         SET reserved_count = reserved_count + 1,
             status = CASE WHEN reserved_count + 1 >= capacity THEN 'full' ELSE 'open' END,
             updated_at = ?
         WHERE id = ? AND status = 'open' AND reserved_count < capacity`
      )
      .run(nowIso, targetSlotId);
    if (bump.changes !== 1) {
      throw new AppError(
        409,
        'RESCHEDULE_SLOT_FULL',
        'The target delivery window is full. Choose another open slot.',
        { nextStep: 'Pick a different date or delivery window.' }
      );
    }

    // Release old slot
    db.prepare(
      `UPDATE delivery_slots
       SET reserved_count = MAX(0, reserved_count - 1),
           status = CASE WHEN status = 'full' AND reserved_count - 1 < capacity THEN 'open' ELSE status END,
           updated_at = ?
       WHERE id = ?`
    ).run(nowIso, meal.deliverySlotId);

    const newCutoffAt = new Date(
      new Date(targetSlot.start_at).getTime() - DEMO_POLICIES.skipCutoffMinutes * 60_000
    ).toISOString();

    db.prepare(
      `UPDATE scheduled_meals
       SET delivery_slot_id = ?, service_date = ?, meal_period = ?,
           status = 'rescheduled', cutoff_at = ?,
           rescheduled_from_date = ?, rescheduled_from_slot_id = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      targetSlotId,
      targetSlot.service_date,
      targetSlot.meal_period,
      newCutoffAt,
      meal.serviceDate,
      meal.deliverySlotId,
      nowIso,
      scheduledMealId
    );

    recordStatusEvent(db, {
      entityType: 'scheduled_meal',
      entityId: scheduledMealId,
      previousStatus: meal.status,
      newStatus: 'rescheduled',
      actorId: user.id,
      actorRole: user.role,
      reason: `Rescheduled from ${meal.serviceDate} to ${targetSlot.service_date}`,
      metadata: { fromSlotId: meal.deliverySlotId, toSlotId: targetSlotId },
    });

    const updatedRow = db
      .prepare(`${SCHEDULED_SELECT} WHERE sm.id = ?`)
      .get(scheduledMealId) as Record<string, unknown>;
    return {
      scheduledMeal: hydrateScheduledMeal(updatedRow),
      mealPass: getMealPassById(db, pass.id)!,
    };
  });
}

export function togglePauseMealPass(
  db: DbInstance,
  user: AuthUser,
  passId: string,
  action: 'pause' | 'resume'
): MealPass {
  return runInTransaction(db, () => {
    const pass = getMealPassById(db, passId);
    if (!pass) throw new AppError(404, 'PASS_NOT_FOUND', 'Meal pass not found.');
    if (user.role === 'student' && pass.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update your own meal pass.');
    }
    const targetStatus = action === 'pause' ? 'paused' : 'active';
    if (action === 'pause' && pass.status !== 'active') {
      throw new AppError(409, 'INVALID_TRANSITION', 'Only an active pass can be paused.');
    }
    if (action === 'resume' && pass.status !== 'paused') {
      throw new AppError(409, 'INVALID_TRANSITION', 'Only a paused pass can be resumed.');
    }

    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE meal_passes SET status = ?, updated_at = ? WHERE id = ?`).run(
      targetStatus,
      nowIso,
      passId
    );
    recordStatusEvent(db, {
      entityType: 'meal_pass',
      entityId: passId,
      previousStatus: pass.status,
      newStatus: targetStatus,
      actorId: user.id,
      actorRole: user.role,
      reason: action === 'pause' ? 'Student paused meal pass (demo)' : 'Student resumed meal pass (demo)',
    });
    return getMealPassById(db, passId)!;
  });
}
