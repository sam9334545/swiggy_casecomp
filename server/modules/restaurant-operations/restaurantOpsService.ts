import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { AppError } from '../../lib/errors.js';
import { canTransitionOrder } from '../../../shared/stateMachines.js';
import { getDateKeyInTimezone } from '../../../shared/dates.js';
import { DEMO_POLICIES } from '../../../shared/policies.js';
import type { AuthUser, Order, OrderStatus } from '../../../shared/types.js';
import { createNotification, recordStatusEvent } from '../audit/auditService.js';
import { getOrderById, queryOrders } from '../orders/orderMapper.js';

function assertRestaurantAccess(user: AuthUser, restaurantId: string): void {
  if (user.role === 'operations_admin' || user.role === 'platform_admin') return;
  if (user.role !== 'restaurant_partner' || user.restaurantId !== restaurantId) {
    throw new AppError(
      403,
      'RESTAURANT_ACCESS_DENIED',
      'You may only access records belonging to your assigned restaurant.'
    );
  }
}

export function getRestaurantDashboardOverview(db: DbInstance, restaurantId: string) {
  const todayKey = getDateKeyInTimezone(new Date(), DEMO_POLICIES.defaultTimezone);
  const allOrders = queryOrders(db, { restaurantId });

  const todayOrders = allOrders.filter((o) => o.slotServiceDate === todayKey);
  const pendingActions = allOrders.filter((o) =>
    ['booked', 'awaiting_restaurant'].includes(o.status)
  );
  const preparingCount = allOrders.filter((o) => o.status === 'preparing').length;
  const readyCount = allOrders.filter((o) => o.status === 'ready_for_pickup').length;
  const activeOrders = allOrders.filter(
    (o) => !['rejected', 'cancelled', 'delivered'].includes(o.status)
  );

  // Active meal-pass subscribers & upcoming commitments
  const passStats = db
    .prepare(
      `SELECT COUNT(*) AS active_passes, COALESCE(SUM(remaining_entitlements), 0) AS remaining_meals
       FROM meal_passes WHERE restaurant_id = ? AND status = 'active'`
    )
    .get(restaurantId) as { active_passes: number; remaining_meals: number };

  const mealChanges = db
    .prepare(
      `SELECT status, COUNT(*) AS cnt FROM scheduled_meals
       WHERE restaurant_id = ? GROUP BY status`
    )
    .all(restaurantId) as Array<{ status: string; cnt: number }>;

  const mealChangeMap: Record<string, number> = {};
  for (const r of mealChanges) mealChangeMap[r.status] = r.cnt;

  // By slot and hostel (Confirmed orders only!)
  const slotHostelMap = new Map<
    string,
    {
      serviceDate: string;
      slotLabel: string;
      hostelName: string;
      confirmedOrders: number;
      passCommitments: number;
      forecastAdditional: number;
    }
  >();

  for (const o of activeOrders) {
    const key = `${o.slotServiceDate}|${o.slotLabel}|${o.hostelName}`;
    const entry = slotHostelMap.get(key) ?? {
      serviceDate: o.slotServiceDate ?? '',
      slotLabel: o.slotLabel ?? '',
      hostelName: o.hostelName ?? '',
      confirmedOrders: 0,
      passCommitments: 0,
      forecastAdditional: 0,
    };
    entry.confirmedOrders += 1;
    slotHostelMap.set(key, entry);
  }

  const upcomingMeals = db
    .prepare(
      `SELECT sm.service_date, ds.label AS slot_label, h.name AS hostel_name, COUNT(*) AS cnt
       FROM scheduled_meals sm
       JOIN delivery_slots ds ON ds.id = sm.delivery_slot_id
       JOIN hostels h ON h.id = sm.hostel_id
       WHERE sm.restaurant_id = ? AND sm.status IN ('scheduled', 'rescheduled')
       GROUP BY sm.service_date, ds.label, h.name`
    )
    .all(restaurantId) as Array<{
    service_date: string;
    slot_label: string;
    hostel_name: string;
    cnt: number;
  }>;

  for (const m of upcomingMeals) {
    const key = `${m.service_date}|${m.slot_label}|${m.hostel_name}`;
    const entry = slotHostelMap.get(key) ?? {
      serviceDate: m.service_date,
      slotLabel: m.slot_label,
      hostelName: m.hostel_name,
      confirmedOrders: 0,
      passCommitments: 0,
      forecastAdditional: 0,
    };
    entry.passCommitments += m.cnt;
    slotHostelMap.set(key, entry);
  }

  // Transparent deterministic forecast rule (clearly separated from confirmed!):
  // illustrative heuristic = ceil((confirmed + passCommitments) * 0.25)
  const demandRows = Array.from(slotHostelMap.values())
    .map((row) => ({
      ...row,
      forecastAdditional: Math.max(1, Math.ceil((row.confirmedOrders + row.passCommitments) * 0.25)),
    }))
    .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate) || a.slotLabel.localeCompare(b.slotLabel));

  // Menu-item quantities (confirmed CampusSlot + scheduled Meal Pass)
  const itemQtyMap = new Map<string, { name: string; confirmedQty: number; passQty: number }>();
  for (const o of activeOrders) {
    for (const it of o.items) {
      const e = itemQtyMap.get(it.itemNameSnapshot) ?? {
        name: it.itemNameSnapshot,
        confirmedQty: 0,
        passQty: 0,
      };
      e.confirmedQty += it.quantity;
      itemQtyMap.set(it.itemNameSnapshot, e);
    }
  }
  const passItemRows = db
    .prepare(
      `SELECT meal_name_snapshot, COUNT(*) AS cnt FROM scheduled_meals
       WHERE restaurant_id = ? AND status IN ('scheduled', 'rescheduled')
       GROUP BY meal_name_snapshot`
    )
    .all(restaurantId) as Array<{ meal_name_snapshot: string; cnt: number }>;
  for (const p of passItemRows) {
    const e = itemQtyMap.get(p.meal_name_snapshot) ?? {
      name: p.meal_name_snapshot,
      confirmedQty: 0,
      passQty: 0,
    };
    e.passQty += p.cnt;
    itemQtyMap.set(p.meal_name_snapshot, e);
  }

  const restaurant = db
    .prepare('SELECT id, name, cuisine, pickup_location, accepting_orders FROM restaurants WHERE id = ?')
    .get(restaurantId) as Record<string, unknown>;

  return {
    restaurant: {
      id: String(restaurant.id),
      name: String(restaurant.name),
      cuisine: String(restaurant.cuisine),
      pickupLocation: String(restaurant.pickup_location),
      acceptingOrders: Boolean(restaurant.accepting_orders),
    },
    metrics: {
      ordersToday: todayOrders.length,
      totalActiveOrders: activeOrders.length,
      pendingActions: pendingActions.length,
      preparingCount,
      readyCount,
      activeMealPasses: passStats.active_passes,
      upcomingPassMeals: (mealChangeMap.scheduled ?? 0) + (mealChangeMap.rescheduled ?? 0),
      skippedPassMeals: mealChangeMap.skipped ?? 0,
    },
    demandBySlotAndHostel: demandRows,
    menuItemQuantities: Array.from(itemQtyMap.values()).sort(
      (a, b) => b.confirmedQty + b.passQty - (a.confirmedQty + a.passQty)
    ),
    forecastMethodology:
      'Confirmed counts reflect persisted orders; Pass commitments reflect scheduled meals; Forecast additional is an illustrative heuristic (+25% buffer) for demo planning only.',
    dataProvenance: 'demo' as const,
  };
}

export function transitionRestaurantOrder(
  db: DbInstance,
  user: AuthUser,
  orderId: string,
  targetStatus: OrderStatus,
  reason?: string
): Order {
  return runInTransaction(db, () => {
    const existing = getOrderById(db, orderId, false);
    if (!existing) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }
    assertRestaurantAccess(user, existing.restaurantId);

    if (targetStatus === 'rejected' && !reason?.trim()) {
      throw new AppError(400, 'REASON_REQUIRED', 'Provide a reason when rejecting an order.', {
        nextStep: 'Enter a clear reason (e.g., item sold out or kitchen capacity reached).',
      });
    }

    if (!canTransitionOrder(existing.status, targetStatus)) {
      throw new AppError(
        409,
        'INVALID_ORDER_TRANSITION',
        `Cannot move order from "${existing.status}" to "${targetStatus}".`,
        { nextStep: 'Follow the allowed sequence: accepted → preparing → ready_for_pickup.' }
      );
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE orders SET status = ?, rejection_reason = COALESCE(?, rejection_reason), updated_at = ? WHERE id = ?`
    ).run(targetStatus, targetStatus === 'rejected' ? reason!.trim() : null, nowIso, orderId);

    if (targetStatus === 'rejected') {
      // Release slot capacity when restaurant rejects order
      db.prepare(
        `UPDATE delivery_slots
         SET reserved_count = MAX(0, reserved_count - 1),
             status = CASE WHEN status = 'full' AND reserved_count - 1 < capacity THEN 'open' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      ).run(nowIso, existing.deliverySlotId);
      db.prepare('DELETE FROM batch_orders WHERE order_id = ?').run(orderId);
    }

    recordStatusEvent(db, {
      entityType: 'order',
      entityId: orderId,
      previousStatus: existing.status,
      newStatus: targetStatus,
      actorId: user.id,
      actorRole: user.role,
      reason: reason?.trim() || `Restaurant updated status to ${targetStatus}`,
    });

    // Notify student
    const studentUser = db
      .prepare('SELECT user_id FROM students WHERE id = ?')
      .get(existing.studentId) as { user_id: string } | undefined;
    if (studentUser) {
      createNotification(db, {
        userId: studentUser.user_id,
        title: `Order ${existing.bookingRef}: ${targetStatus.replaceAll('_', ' ')}`,
        message:
          targetStatus === 'rejected'
            ? `${existing.restaurantName} could not accept your order: ${reason}.`
            : `${existing.restaurantName} moved your scheduled order to ${targetStatus.replaceAll('_', ' ')}.`,
        category: targetStatus === 'rejected' ? 'exception' : 'booking',
      });
    }

    return getOrderById(db, orderId, true)!;
  });
}

export function getRestaurantMealPassDemand(db: DbInstance, restaurantId: string) {
  const subscribers = db
    .prepare(
      `SELECT mp.id, mp.pass_code, s.full_name AS student_name, h.name AS hostel_name,
              mp.plan_days, mp.meal_selection, mp.start_date, mp.end_date, mp.status,
              mp.remaining_entitlements, mp.total_entitlements
       FROM meal_passes mp
       JOIN students s ON s.id = mp.student_id
       JOIN hostels h ON h.id = mp.hostel_id
       WHERE mp.restaurant_id = ?
       ORDER BY mp.created_at DESC`
    )
    .all(restaurantId) as Array<Record<string, unknown>>;

  const upcomingMeals = db
    .prepare(
      `SELECT sm.id, sm.service_date, sm.meal_period, sm.meal_name_snapshot, sm.status,
              sm.skip_reason, sm.rescheduled_from_date, ds.label AS slot_label,
              h.name AS hostel_name, s.full_name AS student_name, mp.pass_code
       FROM scheduled_meals sm
       JOIN delivery_slots ds ON ds.id = sm.delivery_slot_id
       JOIN hostels h ON h.id = sm.hostel_id
       JOIN students s ON s.id = sm.student_id
       JOIN meal_passes mp ON mp.id = sm.meal_pass_id
       WHERE sm.restaurant_id = ?
       ORDER BY sm.service_date ASC, sm.meal_period DESC, ds.label ASC`
    )
    .all(restaurantId) as Array<Record<string, unknown>>;

  return {
    subscribers: subscribers.map((r) => ({
      id: String(r.id),
      passCode: String(r.pass_code),
      studentName: String(r.student_name),
      hostelName: String(r.hostel_name),
      planDays: Number(r.plan_days),
      mealSelection: String(r.meal_selection),
      startDate: String(r.start_date),
      endDate: String(r.end_date),
      status: String(r.status),
      remainingEntitlements: Number(r.remaining_entitlements),
      totalEntitlements: Number(r.total_entitlements),
    })),
    scheduledMeals: upcomingMeals.map((m) => ({
      id: String(m.id),
      passCode: String(m.pass_code),
      studentName: String(m.student_name),
      hostelName: String(m.hostel_name),
      serviceDate: String(m.service_date),
      mealPeriod: String(m.meal_period),
      slotLabel: String(m.slot_label),
      mealName: String(m.meal_name_snapshot),
      status: String(m.status),
      skipReason: m.skip_reason ? String(m.skip_reason) : null,
      rescheduledFromDate: m.rescheduled_from_date ? String(m.rescheduled_from_date) : null,
    })),
  };
}
