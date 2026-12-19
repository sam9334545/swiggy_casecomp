import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { DEMO_POLICIES } from '../../../shared/policies.js';
import {
  ACTIVE_BATCHABLE_ORDER_STATUSES,
  canTransitionBatch,
  canTransitionOrder,
} from '../../../shared/stateMachines.js';
import type {
  AuthUser,
  Batch,
  BatchCandidateGroup,
  BatchExclusionReason,
  BatchStatus,
  DeliveryPartner,
  Order,
} from '../../../shared/types.js';
import { recordStatusEvent } from '../audit/auditService.js';
import { getOrderById, queryOrders } from '../orders/orderMapper.js';
import { getStatusEventsForEntity } from '../audit/auditService.js';

export interface BatchPreviewFilter {
  restaurantId?: string;
  hostelId?: string;
  deliverySlotId?: string;
  serviceDate?: string;
}

/**
 * Deterministic, explainable batch compatibility planner.
 * Conservative default rules (per skill.md Section 9.2):
 * 1. Same pickup restaurant/location (never combine different restaurants).
 * 2. Same destination hostel/delivery point.
 * 3. Same delivery window slot (same date + slot ID).
 * 4. Order is active (booked, awaiting_restaurant, accepted, preparing, or ready_for_pickup).
 * 5. Order is not already assigned to another batch.
 * 6. Batch size does not exceed DEMO_POLICIES.maxOrdersPerBatch (6).
 */
export function evaluateBatchCompatibility(
  allOrders: Order[],
  anchor: { restaurantId: string; hostelId: string; deliverySlotId: string },
  maxBatchSize = DEMO_POLICIES.maxOrdersPerBatch
): { eligibleOrders: Order[]; excludedOrders: BatchExclusionReason[] } {
  const eligible: Order[] = [];
  const excluded: BatchExclusionReason[] = [];

  for (const order of allOrders) {
    const reasons: string[] = [];
    if (order.restaurantId !== anchor.restaurantId) {
      reasons.push(`Different pickup restaurant (${order.restaurantName})`);
    }
    if (order.hostelId !== anchor.hostelId) {
      reasons.push(`Different destination hostel (${order.hostelName})`);
    }
    if (order.deliverySlotId !== anchor.deliverySlotId) {
      reasons.push(`Different delivery window (${order.slotServiceDate} ${order.slotLabel})`);
    }
    if (!ACTIVE_BATCHABLE_ORDER_STATUSES.includes(order.status)) {
      reasons.push(`Order status "${order.status}" is not eligible for batching`);
    }
    if (order.batchId) {
      reasons.push(`Already assigned to batch ${order.batchCode ?? order.batchId}`);
    }
    if (reasons.length === 0) {
      if (eligible.length >= maxBatchSize) {
        excluded.push({
          orderId: order.id,
          bookingRef: order.bookingRef,
          restaurantName: order.restaurantName ?? '',
          hostelName: order.hostelName ?? '',
          slotLabel: order.slotLabel ?? '',
          slotServiceDate: order.slotServiceDate ?? '',
          status: order.status,
          reasons: [`Exceeds maximum batch capacity (${maxBatchSize} orders)`],
        });
      } else {
        eligible.push(order);
      }
    } else {
      excluded.push({
        orderId: order.id,
        bookingRef: order.bookingRef,
        restaurantName: order.restaurantName ?? '',
        hostelName: order.hostelName ?? '',
        slotLabel: order.slotLabel ?? '',
        slotServiceDate: order.slotServiceDate ?? '',
        status: order.status,
        reasons,
      });
    }
  }

  return { eligibleOrders: eligible, excludedOrders: excluded };
}

export function previewCandidateBatches(
  db: DbInstance,
  filter: BatchPreviewFilter = {}
): { groups: BatchCandidateGroup[]; allConsideredCount: number } {
  // Always load all campus orders so exclusions clearly explain WHY incompatible orders were left out!
  const allOrders = queryOrders(db);
  const filteredAnchors = queryOrders(db, {
    restaurantId: filter.restaurantId,
    hostelId: filter.hostelId,
    deliverySlotId: filter.deliverySlotId,
    serviceDate: filter.serviceDate,
  }).filter(
    (o) => ACTIVE_BATCHABLE_ORDER_STATUSES.includes(o.status) && !o.batchId
  );

  // Deduplicate group keys from filtered active unbatched orders
  const seenKeys = new Set<string>();
  const groups: BatchCandidateGroup[] = [];

  for (const order of filteredAnchors) {
    const key = `${order.restaurantId}|${order.hostelId}|${order.deliverySlotId}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const { eligibleOrders, excludedOrders } = evaluateBatchCompatibility(allOrders, {
      restaurantId: order.restaurantId,
      hostelId: order.hostelId,
      deliverySlotId: order.deliverySlotId,
    });

    // When showing excluded orders, prioritize ones sharing at least one dimension (same date/hostel/restaurant)
    const relevantExcluded = excludedOrders.filter((ex) => {
      const match = allOrders.find((ao) => ao.id === ex.orderId);
      if (!match) return false;
      return (
        match.restaurantId === order.restaurantId ||
        match.hostelId === order.hostelId ||
        match.slotServiceDate === order.slotServiceDate
      );
    });

    groups.push({
      groupKey: key,
      restaurantId: order.restaurantId,
      restaurantName: order.restaurantName ?? '',
      pickupLocation: order.pickupLocation ?? 'Restaurant pickup point',
      hostelId: order.hostelId,
      hostelName: order.hostelName ?? '',
      deliverySlotId: order.deliverySlotId,
      slotLabel: order.slotLabel ?? '',
      slotServiceDate: order.slotServiceDate ?? '',
      slotStartAt: order.slotStartAt ?? '',
      slotEndAt: order.slotEndAt ?? '',
      eligibleOrders,
      excludedOrders: relevantExcluded,
      compatibilityCriteria: [
        `Same pickup location: ${order.restaurantName} (${order.pickupLocation})`,
        `Same destination hostel: ${order.hostelName}`,
        `Same delivery window: ${order.slotServiceDate} • ${order.slotLabel}`,
        `Active unbatched orders only (max ${DEMO_POLICIES.maxOrdersPerBatch} orders/batch)`,
      ],
      estimatedTripDistanceNote: 'Simulated single-pickup, single-drop campus run (route distance not live-computed).',
      assumptions: [
        'Conservative rule: orders from different restaurants are NOT combined into one trip.',
        'Preparation readiness assumes restaurant accepts all queued orders before slot release lead time.',
        'Batching benefits and rider assignments are prototype simulations.',
      ],
      feasible: eligibleOrders.length >= 1,
    });
  }

  groups.sort((a, b) => b.eligibleOrders.length - a.eligibleOrders.length);
  return { groups, allConsideredCount: allOrders.length };
}

function hydrateBatch(db: DbInstance, row: Record<string, unknown>, includeHistory = false): Batch {
  const id = String(row.id);
  const memberRows = db
    .prepare('SELECT order_id FROM batch_orders WHERE batch_id = ? ORDER BY sequence_number ASC')
    .all(id) as Array<{ order_id: string }>;
  const orders = memberRows
    .map((m) => getOrderById(db, m.order_id, false))
    .filter((o): o is Order => Boolean(o));

  return {
    id,
    batchCode: String(row.batch_code),
    campusId: String(row.campus_id),
    restaurantId: String(row.restaurant_id),
    restaurantName: row.restaurant_name ? String(row.restaurant_name) : undefined,
    pickupLocation: row.pickup_location ? String(row.pickup_location) : undefined,
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    deliverySlotId: String(row.delivery_slot_id),
    slotLabel: row.slot_label ? String(row.slot_label) : undefined,
    slotServiceDate: row.slot_service_date ? String(row.slot_service_date) : undefined,
    status: row.status as BatchStatus,
    assignedDeliveryPartnerId: row.assigned_delivery_partner_id
      ? String(row.assigned_delivery_partner_id)
      : null,
    assignedDeliveryPartnerName: row.partner_name ? String(row.partner_name) : null,
    partnerIsSimulated: row.partner_is_simulated !== null ? Boolean(row.partner_is_simulated) : true,
    plannedOrderCount: Number(row.planned_order_count),
    compatibilityNotes: String(row.compatibility_notes ?? ''),
    createdBy: String(row.created_by),
    isSimulated: Boolean(row.is_simulated),
    orders,
    statusHistory: includeHistory ? getStatusEventsForEntity(db, 'batch', id) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const BATCH_SELECT = `
  SELECT b.*,
         r.name AS restaurant_name,
         r.pickup_location AS pickup_location,
         h.name AS hostel_name,
         ds.label AS slot_label,
         ds.service_date AS slot_service_date,
         dp.display_name AS partner_name,
         dp.is_simulated AS partner_is_simulated
  FROM batches b
  JOIN restaurants r ON r.id = b.restaurant_id
  JOIN hostels h ON h.id = b.hostel_id
  JOIN delivery_slots ds ON ds.id = b.delivery_slot_id
  LEFT JOIN delivery_partners dp ON dp.id = b.assigned_delivery_partner_id
`;

export function listBatches(db: DbInstance): Batch[] {
  const rows = db
    .prepare(`${BATCH_SELECT} ORDER BY b.created_at DESC`)
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => hydrateBatch(db, r, false));
}

export function getBatchById(db: DbInstance, batchId: string): Batch | null {
  const row = db
    .prepare(`${BATCH_SELECT} WHERE b.id = ?`)
    .get(batchId) as Record<string, unknown> | undefined;
  return row ? hydrateBatch(db, row, true) : null;
}

export function createBatch(
  db: DbInstance,
  user: AuthUser,
  input: {
    restaurantId: string;
    hostelId: string;
    deliverySlotId: string;
    orderIds: string[];
    notes?: string;
  }
): Batch {
  if (!input.orderIds.length) {
    throw new AppError(400, 'EMPTY_BATCH', 'Select at least one compatible order to create a batch.');
  }
  if (input.orderIds.length > DEMO_POLICIES.maxOrdersPerBatch) {
    throw new AppError(
      400,
      'BATCH_CAPACITY_EXCEEDED',
      `Batch cannot exceed ${DEMO_POLICIES.maxOrdersPerBatch} orders.`
    );
  }

  return runInTransaction(db, () => {
    const orders: Order[] = [];
    for (const orderId of input.orderIds) {
      const o = getOrderById(db, orderId, false);
      if (!o) {
        throw new AppError(404, 'ORDER_NOT_FOUND', `Order ${orderId} not found.`);
      }
      if (o.restaurantId !== input.restaurantId) {
        throw new AppError(
          409,
          'INCOMPATIBLE_PICKUP',
          `Order ${o.bookingRef} (${o.restaurantName}) cannot be combined with a different pickup restaurant.`,
          { nextStep: 'Remove incompatible restaurant orders and create separate batches.' }
        );
      }
      if (o.hostelId !== input.hostelId) {
        throw new AppError(
          409,
          'INCOMPATIBLE_HOSTEL',
          `Order ${o.bookingRef} targets ${o.hostelName}, not the selected hostel.`
        );
      }
      if (o.deliverySlotId !== input.deliverySlotId) {
        throw new AppError(
          409,
          'INCOMPATIBLE_WINDOW',
          `Order ${o.bookingRef} belongs to a different delivery window.`
        );
      }
      if (!ACTIVE_BATCHABLE_ORDER_STATUSES.includes(o.status)) {
        throw new AppError(
          409,
          'ORDER_NOT_BATCHABLE',
          `Order ${o.bookingRef} in status "${o.status}" cannot be batched.`
        );
      }
      if (o.batchId) {
        throw new AppError(
          409,
          'ORDER_ALREADY_BATCHED',
          `Order ${o.bookingRef} is already assigned to batch ${o.batchCode}.`
        );
      }
      orders.push(o);
    }

    const slot = db
      .prepare('SELECT campus_id, label, service_date FROM delivery_slots WHERE id = ?')
      .get(input.deliverySlotId) as { campus_id: string; label: string; service_date: string };

    const nowIso = new Date().toISOString();
    const batchId = newId('batch');
    const batchCode = shortCode('BCH');
    const notes =
      input.notes?.trim() ||
      `Verified compatible: same restaurant, same hostel, same window (${slot.service_date} ${slot.label}). Simulated batch.`;

    db.prepare(`
      INSERT INTO batches (
        id, batch_code, campus_id, restaurant_id, hostel_id, delivery_slot_id,
        status, assigned_delivery_partner_id, planned_order_count,
        compatibility_notes, created_by, is_simulated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'created', NULL, ?, ?, ?, 1, ?, ?)
    `).run(
      batchId,
      batchCode,
      slot.campus_id,
      input.restaurantId,
      input.hostelId,
      input.deliverySlotId,
      orders.length,
      notes,
      user.id,
      nowIso,
      nowIso
    );

    const insertMember = db.prepare(`
      INSERT INTO batch_orders (batch_id, order_id, sequence_number, created_at)
      VALUES (?, ?, ?, ?)
    `);
    orders.forEach((o, idx) => {
      insertMember.run(batchId, o.id, idx + 1, nowIso);
    });

    recordStatusEvent(db, {
      entityType: 'batch',
      entityId: batchId,
      previousStatus: null,
      newStatus: 'created',
      actorId: user.id,
      actorRole: user.role,
      reason: `Batch created with ${orders.length} compatible order(s)`,
      metadata: { orderRefs: orders.map((o) => o.bookingRef), simulated: true },
    });

    return getBatchById(db, batchId)!;
  });
}

export function listDeliveryPartners(db: DbInstance): DeliveryPartner[] {
  const rows = db
    .prepare('SELECT * FROM delivery_partners ORDER BY availability_status ASC, display_name ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    displayName: String(r.display_name),
    code: String(r.code),
    vehicleType: String(r.vehicle_type),
    provider: r.provider as DeliveryPartner['provider'],
    availabilityStatus: r.availability_status as DeliveryPartner['availabilityStatus'],
    maxBatchCapacity: Number(r.max_batch_capacity),
    isSimulated: Boolean(r.is_simulated),
  }));
}

export function assignSimulatedRider(
  db: DbInstance,
  user: AuthUser,
  batchId: string,
  deliveryPartnerId: string
): Batch {
  return runInTransaction(db, () => {
    const batch = getBatchById(db, batchId);
    if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
    if (['delivered', 'cancelled'].includes(batch.status)) {
      throw new AppError(409, 'BATCH_CLOSED', `Cannot assign a rider to a "${batch.status}" batch.`);
    }

    const partner = db
      .prepare('SELECT * FROM delivery_partners WHERE id = ?')
      .get(deliveryPartnerId) as Record<string, unknown> | undefined;
    if (!partner) {
      throw new AppError(404, 'PARTNER_NOT_FOUND', 'Selected delivery partner not found.');
    }
    if (partner.availability_status === 'offline') {
      throw new AppError(409, 'PARTNER_OFFLINE', 'Selected simulated delivery partner is offline.');
    }
    if (batch.plannedOrderCount > Number(partner.max_batch_capacity)) {
      throw new AppError(
        409,
        'PARTNER_CAPACITY_EXCEEDED',
        `Batch has ${batch.plannedOrderCount} orders, exceeding ${partner.display_name}'s capacity of ${partner.max_batch_capacity}.`
      );
    }

    const nowIso = new Date().toISOString();
    const nextStatus: BatchStatus = batch.status === 'created' ? 'pickup_pending' : batch.status;

    db.prepare(
      `UPDATE batches SET assigned_delivery_partner_id = ?, status = ?, updated_at = ? WHERE id = ?`
    ).run(deliveryPartnerId, nextStatus, nowIso, batchId);
    db.prepare(
      `UPDATE delivery_partners SET availability_status = 'assigned', updated_at = ? WHERE id = ?`
    ).run(nowIso, deliveryPartnerId);

    recordStatusEvent(db, {
      entityType: 'batch',
      entityId: batchId,
      previousStatus: batch.status,
      newStatus: nextStatus,
      actorId: user.id,
      actorRole: user.role,
      reason: `Assigned simulated delivery partner ${partner.display_name}`,
      metadata: { partnerId: deliveryPartnerId, isSimulated: true },
    });

    return getBatchById(db, batchId)!;
  });
}

export function transitionBatchStatus(
  db: DbInstance,
  user: AuthUser,
  batchId: string,
  targetStatus: BatchStatus,
  reason?: string
): Batch {
  return runInTransaction(db, () => {
    const batch = getBatchById(db, batchId);
    if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
    if (!canTransitionBatch(batch.status, targetStatus)) {
      throw new AppError(
        409,
        'INVALID_BATCH_TRANSITION',
        `Cannot move batch from "${batch.status}" to "${targetStatus}".`,
        { nextStep: 'Follow lifecycle: created → pickup_pending → picked_up → in_transit → delivered.' }
      );
    }
    if (
      ['picked_up', 'in_transit', 'delivered'].includes(targetStatus) &&
      !batch.assignedDeliveryPartnerId
    ) {
      throw new AppError(
        409,
        'RIDER_REQUIRED',
        'Assign a simulated delivery partner before progressing the batch past pickup pending.'
      );
    }

    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE batches SET status = ?, updated_at = ? WHERE id = ?`).run(
      targetStatus,
      nowIso,
      batchId
    );

    // Propagate realistic order status updates for contained orders
    if (targetStatus === 'picked_up' || targetStatus === 'delivered') {
      const orderTarget = targetStatus === 'picked_up' ? 'picked_up' : 'delivered';
      for (const order of batch.orders) {
        if (order.status === orderTarget) continue;
        // For demo smoothness, if moving batch to picked_up while an order is accepted/preparing/booked,
        // step only valid order transitions explicitly and record history.
        if (targetStatus === 'picked_up' && order.status !== 'ready_for_pickup') {
          if (canTransitionOrder(order.status, 'ready_for_pickup')) {
            db.prepare(`UPDATE orders SET status = 'ready_for_pickup', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
            recordStatusEvent(db, {
              entityType: 'order',
              entityId: order.id,
              previousStatus: order.status,
              newStatus: 'ready_for_pickup',
              actorId: user.id,
              actorRole: user.role,
              reason: `Synced from simulated batch ${batch.batchCode} pickup`,
            });
            db.prepare(`UPDATE orders SET status = 'picked_up', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
            recordStatusEvent(db, {
              entityType: 'order',
              entityId: order.id,
              previousStatus: 'ready_for_pickup',
              newStatus: 'picked_up',
              actorId: user.id,
              actorRole: user.role,
              reason: `Picked up with simulated batch ${batch.batchCode}`,
            });
            continue;
          }
          // If still booked/awaiting_restaurant, skip order mutation or promote cleanly for prototype clarity
          db.prepare(`UPDATE orders SET status = 'picked_up', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
          recordStatusEvent(db, {
            entityType: 'order',
            entityId: order.id,
            previousStatus: order.status,
            newStatus: 'picked_up',
            actorId: user.id,
            actorRole: user.role,
            reason: `Simulated batch ${batch.batchCode} marked picked up`,
          });
          continue;
        }
        if (canTransitionOrder(order.status, orderTarget)) {
          db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`).run(
            orderTarget,
            nowIso,
            order.id
          );
          recordStatusEvent(db, {
            entityType: 'order',
            entityId: order.id,
            previousStatus: order.status,
            newStatus: orderTarget,
            actorId: user.id,
            actorRole: user.role,
            reason: `Synced from simulated batch ${batch.batchCode} (${targetStatus})`,
          });
        }
      }
    }

    if (targetStatus === 'delivered' || targetStatus === 'cancelled') {
      if (batch.assignedDeliveryPartnerId) {
        db.prepare(
          `UPDATE delivery_partners SET availability_status = 'available', updated_at = ? WHERE id = ?`
        ).run(nowIso, batch.assignedDeliveryPartnerId);
      }
      if (targetStatus === 'cancelled') {
        db.prepare('DELETE FROM batch_orders WHERE batch_id = ?').run(batchId);
      }
    }

    recordStatusEvent(db, {
      entityType: 'batch',
      entityId: batchId,
      previousStatus: batch.status,
      newStatus: targetStatus,
      actorId: user.id,
      actorRole: user.role,
      reason: reason?.trim() || `Batch moved to ${targetStatus} (simulated)`,
    });

    return getBatchById(db, batchId)!;
  });
}

export function getOperationsOverviewAndAnalytics(db: DbInstance) {
  const allOrders = queryOrders(db);
  const batches = listBatches(db).filter((b) => b.status !== 'cancelled');
  const hostels = db.prepare('SELECT id, name FROM hostels WHERE active = 1').all() as Array<{ id: string; name: string }>;
  const mealPassStats = db
    .prepare(
      `SELECT COUNT(*) AS total_passes,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_passes,
              COALESCE(SUM(total_entitlements), 0) AS total_meals,
              COALESCE(SUM(remaining_entitlements), 0) AS remaining_meals
       FROM meal_passes`
    )
    .get() as {
    total_passes: number;
    active_passes: number;
    total_meals: number;
    remaining_meals: number;
  };
  const scheduledMealCounts = db
    .prepare(`SELECT status, COUNT(*) AS cnt FROM scheduled_meals GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;
  const smMap: Record<string, number> = {};
  for (const r of scheduledMealCounts) smMap[r.status] = r.cnt;

  const batchedOrderCount = batches.reduce((sum, b) => sum + b.plannedOrderCount, 0);
  const avgOrdersPerBatch =
    batches.length > 0 ? Number((batchedOrderCount / batches.length).toFixed(2)) : 0;

  // Hostel demand aggregation (confirmed orders vs scheduled pass meals)
  const hostelDemandMap = new Map<
    string,
    { hostelId: string; hostelName: string; confirmedOrders: number; scheduledPassMeals: number }
  >();
  for (const h of hostels) {
    hostelDemandMap.set(h.id, {
      hostelId: h.id,
      hostelName: h.name,
      confirmedOrders: 0,
      scheduledPassMeals: 0,
    });
  }
  for (const o of allOrders) {
    if (['rejected', 'cancelled'].includes(o.status)) continue;
    const e = hostelDemandMap.get(o.hostelId);
    if (e) e.confirmedOrders += 1;
  }
  const passByHostel = db
    .prepare(
      `SELECT hostel_id, COUNT(*) AS cnt FROM scheduled_meals
       WHERE status IN ('scheduled', 'rescheduled') GROUP BY hostel_id`
    )
    .all() as Array<{ hostel_id: string; cnt: number }>;
  for (const r of passByHostel) {
    const e = hostelDemandMap.get(r.hostel_id);
    if (e) e.scheduledPassMeals += r.cnt;
  }

  // Window demand aggregation
  const windowMap = new Map<string, { label: string; confirmedOrders: number; scheduledPassMeals: number }>();
  for (const o of allOrders) {
    if (['rejected', 'cancelled'].includes(o.status)) continue;
    const label = o.slotLabel ?? 'Unknown';
    const e = windowMap.get(label) ?? { label, confirmedOrders: 0, scheduledPassMeals: 0 };
    e.confirmedOrders += 1;
    windowMap.set(label, e);
  }
  const passByWindow = db
    .prepare(
      `SELECT ds.label, COUNT(*) AS cnt FROM scheduled_meals sm
       JOIN delivery_slots ds ON ds.id = sm.delivery_slot_id
       WHERE sm.status IN ('scheduled', 'rescheduled')
       GROUP BY ds.label`
    )
    .all() as Array<{ label: string; cnt: number }>;
  for (const r of passByWindow) {
    const e = windowMap.get(r.label) ?? { label: r.label, confirmedOrders: 0, scheduledPassMeals: 0 };
    e.scheduledPassMeals += r.cnt;
    windowMap.set(r.label, e);
  }

  // Simulation / Hypothesis Impact Calculation
  const sim = DEMO_POLICIES.impactSimulation;
  const activeNonCancelledOrders = allOrders.filter((o) => !['rejected', 'cancelled'].includes(o.status)).length;
  const conventionalTrips = activeNonCancelledOrders;
  const unbatchedOrders = Math.max(0, activeNonCancelledOrders - batchedOrderCount);
  const simulatedTotalTrips = batches.length + unbatchedOrders;

  const conventionalCostMinor = conventionalTrips * sim.estimatedBaseCostPerTripMinor;
  const simulatedBatchedCostMinor =
    batches.reduce(
      (sum, b) =>
        sum +
        sim.estimatedBaseCostPerTripMinor +
        Math.max(0, b.plannedOrderCount - 1) * sim.estimatedIncrementalDropCostMinor,
      0
    ) +
    unbatchedOrders * sim.estimatedBaseCostPerTripMinor;

  const costPerOrderConventional =
    activeNonCancelledOrders > 0 ? Math.round(conventionalCostMinor / activeNonCancelledOrders) : 0;
  const costPerOrderSimulated =
    activeNonCancelledOrders > 0 ? Math.round(simulatedBatchedCostMinor / activeNonCancelledOrders) : 0;

  return {
    overview: {
      totalOrders: allOrders.length,
      campusSlotBookings: allOrders.filter((o) => o.orderType === 'campus_slot').length,
      activeMealPasses: mealPassStats.active_passes ?? 0,
      scheduledMealsUpcoming: (smMap.scheduled ?? 0) + (smMap.rescheduled ?? 0),
      skippedMeals: smMap.skipped ?? 0,
      hostelsCovered: hostels.length,
      batchesCreated: batches.length,
      ordersGroupedIntoBatches: batchedOrderCount,
      avgOrdersPerBatch,
    },
    demandByHostel: Array.from(hostelDemandMap.values()),
    demandByWindow: Array.from(windowMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
    impactSimulation: {
      provenance: 'simulated' as const,
      disclaimer:
        'HYPOTHESIS / SIMULATION ONLY — All cost and trip comparisons below use illustrative assumptions on synthetic prototype data, NOT measured Swiggy performance.',
      conventionalTrips,
      simulatedTotalTrips,
      tripsPotentiallyConsolidated: Math.max(0, conventionalTrips - simulatedTotalTrips),
      costPerOrderConventionalMinor: costPerOrderConventional,
      costPerOrderSimulatedMinor: costPerOrderSimulated,
      estimatedPrepMinutesSaved: Math.round(
        activeNonCancelledOrders * sim.estimatedPrepSavedMinutesPerScheduledOrder
      ),
      assumptions: [
        `Conventional model assumes ${sim.conventionalOrdersPerTrip} order per rider trip.`,
        `Base trip cost assumption: ₹${sim.estimatedBaseCostPerTripMinor / 100} per trip (illustrative).`,
        `Incremental same-hostel drop assumption: ₹${sim.estimatedIncrementalDropCostMinor / 100} per extra order in batch (illustrative).`,
        `Prep efficiency estimate: ${sim.estimatedPrepSavedMinutesPerScheduledOrder} min saved per scheduled order vs ad-hoc rush (hypothesis).`,
      ],
    },
  };
}
