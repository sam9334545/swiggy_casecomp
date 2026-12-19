import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { calculateOrderTotals } from '../../../shared/money.js';
import { DEMO_POLICIES } from '../../../shared/policies.js';
import { canTransitionOrder } from '../../../shared/stateMachines.js';
import type { AuthUser, Order } from '../../../shared/types.js';
import {
  checkIdempotency,
  createNotification,
  recordIntegrationEvent,
  recordStatusEvent,
  saveIdempotency,
} from '../audit/auditService.js';
import { getFoodProvider } from '../integrations/providerRouter.js';
import { processDemoPayment } from '../payments/paymentAdapter.js';
import { getOrderById } from '../orders/orderMapper.js';

export interface CartItemInput {
  menuItemId: string;
  quantity: number;
}

export interface QuoteInput {
  restaurantId: string;
  hostelId: string;
  deliverySlotId: string;
  items: CartItemInput[];
}

export interface QuoteResult {
  restaurant: { id: string; name: string; pickupLocation: string; acceptingOrders: boolean };
  hostel: { id: string; name: string };
  slot: {
    id: string;
    label: string;
    serviceDate: string;
    startAt: string;
    endAt: string;
    capacity: number;
    reservedCount: number;
    remainingCapacity: number;
    status: string;
    provenance: string;
  };
  items: Array<{
    menuItemId: string;
    name: string;
    unitPriceMinor: number;
    quantity: number;
    itemTotalMinor: number;
  }>;
  subtotalMinor: number;
  taxesMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  totalMinor: number;
  currency: string;
  gstRatePercent: number;
  releaseAt: string;
  dataSource: 'demo';
}

function validateAndPriceBooking(db: DbInstance, input: QuoteInput): QuoteResult {
  if (!input.items.length) {
    throw new AppError(400, 'EMPTY_CART', 'Add at least one menu item before reviewing your slot.', {
      nextStep: 'Browse the menu and add an item to your cart.',
    });
  }

  const restaurant = db
    .prepare(
      'SELECT id, name, pickup_location, active, accepting_orders FROM restaurants WHERE id = ?'
    )
    .get(input.restaurantId) as
    | { id: string; name: string; pickup_location: string; active: number; accepting_orders: number }
    | undefined;

  if (!restaurant || !restaurant.active) {
    throw new AppError(404, 'RESTAURANT_NOT_FOUND', 'Selected restaurant was not found.');
  }
  if (!restaurant.accepting_orders) {
    throw new AppError(
      409,
      'RESTAURANT_UNAVAILABLE',
      'This restaurant is not accepting scheduled orders for that window.',
      { nextStep: 'Choose another open restaurant on campus.' }
    );
  }

  const hostel = db
    .prepare('SELECT id, campus_id, name, active FROM hostels WHERE id = ?')
    .get(input.hostelId) as { id: string; campus_id: string; name: string; active: number } | undefined;
  if (!hostel || !hostel.active) {
    throw new AppError(404, 'HOSTEL_NOT_FOUND', 'Selected campus delivery point was not found.');
  }

  const slot = db
    .prepare('SELECT * FROM delivery_slots WHERE id = ?')
    .get(input.deliverySlotId) as
    | {
        id: string;
        campus_id: string;
        hostel_id: string;
        service_date: string;
        label: string;
        start_at: string;
        end_at: string;
        capacity: number;
        reserved_count: number;
        status: string;
        provenance: string;
      }
    | undefined;

  if (!slot) {
    throw new AppError(404, 'SLOT_NOT_FOUND', 'Selected delivery window does not exist.');
  }
  if (slot.hostel_id !== input.hostelId) {
    throw new AppError(
      400,
      'SLOT_HOSTEL_MISMATCH',
      'Selected delivery window does not belong to your chosen hostel.',
      { nextStep: 'Select a slot available for your hostel delivery point.' }
    );
  }
  if (slot.status !== 'open' || slot.reserved_count >= slot.capacity) {
    throw new AppError(
      409,
      'SLOT_FULL',
      'This delivery window just filled up. Choose another slot.',
      { nextStep: 'Pick the next open delivery window for this hostel.' }
    );
  }

  // Merge duplicate menuItemIds cleanly
  const qtyByItem = new Map<string, number>();
  for (const line of input.items) {
    if (line.quantity <= 0 || !Number.isInteger(line.quantity)) {
      throw new AppError(400, 'INVALID_QUANTITY', 'Item quantity must be a positive integer.');
    }
    qtyByItem.set(line.menuItemId, (qtyByItem.get(line.menuItemId) ?? 0) + line.quantity);
  }

  const pricedItems: QuoteResult['items'] = [];
  for (const [menuItemId, quantity] of qtyByItem.entries()) {
    const item = db
      .prepare(
        'SELECT id, restaurant_id, name, price_minor, is_available FROM menu_items WHERE id = ?'
      )
      .get(menuItemId) as
      | { id: string; restaurant_id: string; name: string; price_minor: number; is_available: number }
      | undefined;

    if (!item || item.restaurant_id !== input.restaurantId) {
      throw new AppError(
        400,
        'MENU_ITEM_INVALID',
        'One or more items do not belong to the selected restaurant.'
      );
    }
    if (!item.is_available) {
      throw new AppError(
        409,
        'MENU_ITEM_UNAVAILABLE',
        `${item.name} is currently unavailable.`,
        { nextStep: 'Remove the unavailable item from your cart and try again.' }
      );
    }
    pricedItems.push({
      menuItemId: item.id,
      name: item.name,
      unitPriceMinor: item.price_minor,
      quantity,
      itemTotalMinor: item.price_minor * quantity,
    });
  }

  const totals = calculateOrderTotals({
    items: pricedItems.map((i) => ({ unitPriceMinor: i.unitPriceMinor, quantity: i.quantity })),
    gstRatePercent: DEMO_POLICIES.gstRatePercent,
    deliveryFeeMinor: DEMO_POLICIES.campusSlotDeliveryFeeMinor,
  });

  const releaseAt = new Date(
    new Date(slot.start_at).getTime() - DEMO_POLICIES.scheduledReleaseLeadMinutes * 60_000
  ).toISOString();

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      pickupLocation: restaurant.pickup_location,
      acceptingOrders: Boolean(restaurant.accepting_orders),
    },
    hostel: { id: hostel.id, name: hostel.name },
    slot: {
      id: slot.id,
      label: slot.label,
      serviceDate: slot.service_date,
      startAt: slot.start_at,
      endAt: slot.end_at,
      capacity: slot.capacity,
      reservedCount: slot.reserved_count,
      remainingCapacity: slot.capacity - slot.reserved_count,
      status: slot.status,
      provenance: slot.provenance,
    },
    items: pricedItems,
    ...totals,
    currency: DEMO_POLICIES.currency,
    gstRatePercent: DEMO_POLICIES.gstRatePercent,
    releaseAt,
    dataSource: 'demo',
  };
}

export function quoteCampusSlotBooking(db: DbInstance, input: QuoteInput): QuoteResult {
  return validateAndPriceBooking(db, input);
}

export interface CreateBookingInput extends QuoteInput {
  specialInstructions?: string;
  idempotencyKey?: string;
  simulatePaymentFailure?: boolean;
  simulateProviderTimeout?: boolean;
}

export async function createCampusSlotBooking(
  db: DbInstance,
  user: AuthUser,
  input: CreateBookingInput
): Promise<{ order: Order; replayed: boolean; providerMessage: string }> {
  if (!user.studentId) {
    throw new AppError(403, 'STUDENT_REQUIRED', 'Only student accounts can place CampusSlot bookings.');
  }
  const studentId = user.studentId;
  const scope = `booking:${user.id}`;
  const payloadForHash = {
    restaurantId: input.restaurantId,
    hostelId: input.hostelId,
    deliverySlotId: input.deliverySlotId,
    items: [...input.items].sort((a, b) => a.menuItemId.localeCompare(b.menuItemId)),
    specialInstructions: input.specialInstructions ?? '',
    simulatePaymentFailure: Boolean(input.simulatePaymentFailure),
    simulateProviderTimeout: Boolean(input.simulateProviderTimeout),
  };

  // Atomic check + slot lock + insert inside BEGIN IMMEDIATE
  const txResult = runInTransaction(db, () => {
    const idem = checkIdempotency(db, input.idempotencyKey, scope, payloadForHash);
    if (idem.hit && idem.responseReference) {
      const existingOrder = getOrderById(db, idem.responseReference, true);
      if (existingOrder) {
        return { replayed: true as const, orderId: existingOrder.id, quote: null };
      }
    }

    const quote = validateAndPriceBooking(db, input);

    // Optional simulated payment failure check (no slot consumed!)
    if (input.simulatePaymentFailure) {
      processDemoPayment(db, {
        studentId,
        amountMinor: quote.totalMinor,
        simulateFailure: true,
        failureReason: 'Simulated demo payment decline before slot confirmation.',
      });
      throw new AppError(
        402,
        'PAYMENT_FAILED',
        'Demo payment failed. No booking was created and your slot was not charged.',
        { nextStep: 'Turn off simulated failure or retry with another payment option.' }
      );
    }

    // Atomic conditional slot capacity reservation (prevents overbooking under race conditions)
    const nowIso = new Date().toISOString();
    const updateSlot = db
      .prepare(
        `UPDATE delivery_slots
         SET reserved_count = reserved_count + 1,
             status = CASE WHEN reserved_count + 1 >= capacity THEN 'full' ELSE 'open' END,
             updated_at = ?
         WHERE id = ? AND status = 'open' AND reserved_count < capacity`
      )
      .run(nowIso, input.deliverySlotId);

    if (updateSlot.changes !== 1) {
      throw new AppError(
        409,
        'SLOT_FULL',
        'This delivery window just filled up. Choose another slot.',
        { nextStep: 'Select another available delivery window for your hostel.' }
      );
    }

    const hostelRow = db
      .prepare('SELECT campus_id FROM hostels WHERE id = ?')
      .get(input.hostelId) as { campus_id: string };

    const orderId = newId('ord');
    const bookingRef = shortCode('CB');
    const initialStatus = 'booked';

    db.prepare(`
      INSERT INTO orders (
        id, booking_ref, student_id, restaurant_id, campus_id, hostel_id, delivery_slot_id,
        order_type, source, provider_order_id, status, rejection_reason,
        subtotal_minor, taxes_minor, delivery_fee_minor, discount_minor, total_minor,
        currency, scheduled_for, release_at, special_instructions, is_simulated_release,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'campus_slot', 'demo', NULL, ?, NULL, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, 1, ?, ?)
    `).run(
      orderId,
      bookingRef,
      studentId,
      input.restaurantId,
      hostelRow.campus_id,
      input.hostelId,
      input.deliverySlotId,
      initialStatus,
      quote.subtotalMinor,
      quote.taxesMinor,
      quote.deliveryFeeMinor,
      quote.discountMinor,
      quote.totalMinor,
      quote.slot.startAt,
      quote.releaseAt,
      input.specialInstructions?.trim() || null,
      nowIso,
      nowIso
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        id, order_id, menu_item_id, item_name_snapshot, unit_price_minor_snapshot,
        quantity, item_total_minor, customizations_snapshot_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
    `);
    for (const item of quote.items) {
      insertItem.run(
        newId('oi'),
        orderId,
        item.menuItemId,
        item.name,
        item.unitPriceMinor,
        item.quantity,
        item.itemTotalMinor
      );
    }

    processDemoPayment(db, {
      studentId,
      orderId,
      amountMinor: quote.totalMinor,
    });

    recordStatusEvent(db, {
      entityType: 'order',
      entityId: orderId,
      previousStatus: null,
      newStatus: initialStatus,
      actorId: user.id,
      actorRole: user.role,
      reason: 'Student confirmed CampusSlot booking (demo mode)',
      metadata: { slotId: input.deliverySlotId, simulatedPayment: true },
    });

    createNotification(db, {
      userId: user.id,
      title: `Booking confirmed: ${bookingRef}`,
      message: `${quote.restaurant.name} scheduled for ${quote.hostel.name} (${quote.slot.label}, ${quote.slot.serviceDate}).`,
      category: 'booking',
    });

    saveIdempotency(db, input.idempotencyKey, scope, idem.requestHash, orderId);

    return { replayed: false as const, orderId, quote, bookingRef };
  });

  if (txResult.replayed) {
    const order = getOrderById(db, txResult.orderId, true)!;
    return {
      order,
      replayed: true,
      providerMessage: 'Returned previously confirmed booking for this idempotency key.',
    };
  }

  // Trigger provider adapter boundary (simulated demo release or timeout test)
  const provider = getFoodProvider(db);
  const providerResult = await provider.placeOrder({
    bookingRef: txResult.bookingRef!,
    restaurantId: input.restaurantId,
    items: txResult.quote!.items.map((it) => ({
      menuItemId: it.menuItemId,
      name: it.name,
      quantity: it.quantity,
      unitPriceMinor: it.unitPriceMinor,
    })),
    totalMinor: txResult.quote!.totalMinor,
    simulateTimeout: input.simulateProviderTimeout,
  });

  const nowIso = new Date().toISOString();
  if (!providerResult.accepted) {
    // Do NOT leave order looking confirmed when provider step failed/timed out!
    runInTransaction(db, () => {
      db.prepare(
        `UPDATE orders SET status = 'provider_failed', updated_at = ? WHERE id = ?`
      ).run(nowIso, txResult.orderId);
      recordStatusEvent(db, {
        entityType: 'order',
        entityId: txResult.orderId,
        previousStatus: 'booked',
        newStatus: 'provider_failed',
        actorId: null,
        actorRole: 'system',
        reason: providerResult.message,
        metadata: { providerStatus: providerResult.status },
      });
      recordIntegrationEvent(db, {
        provider: provider.providerName,
        eventType: 'place_order',
        idempotencyKey: input.idempotencyKey ?? null,
        requestSummary: { orderId: txResult.orderId, bookingRef: txResult.bookingRef },
        responseSummary: { status: providerResult.status, message: providerResult.message },
        status: 'failed',
        errorCode: providerResult.status.toUpperCase(),
      });
      createNotification(db, {
        userId: user.id,
        title: `Action needed: ${txResult.bookingRef}`,
        message: providerResult.message,
        category: 'exception',
      });
    });
  } else {
    runInTransaction(db, () => {
      db.prepare(
        `UPDATE orders SET provider_order_id = ?, status = 'awaiting_restaurant', updated_at = ? WHERE id = ?`
      ).run(providerResult.providerOrderId, nowIso, txResult.orderId);
      recordStatusEvent(db, {
        entityType: 'order',
        entityId: txResult.orderId,
        previousStatus: 'booked',
        newStatus: 'awaiting_restaurant',
        actorId: null,
        actorRole: 'system',
        reason: providerResult.message,
        metadata: { providerOrderId: providerResult.providerOrderId, isSimulated: providerResult.isSimulated },
      });
      recordIntegrationEvent(db, {
        provider: provider.providerName,
        eventType: 'place_order',
        idempotencyKey: input.idempotencyKey ?? null,
        requestSummary: { orderId: txResult.orderId, bookingRef: txResult.bookingRef },
        responseSummary: {
          providerOrderId: providerResult.providerOrderId,
          isSimulated: providerResult.isSimulated,
        },
        status: providerResult.isSimulated ? 'simulated' : 'succeeded',
      });
    });
  }

  const finalOrder = getOrderById(db, txResult.orderId, true)!;
  return {
    order: finalOrder,
    replayed: false,
    providerMessage: providerResult.message,
  };
}

export function cancelStudentBooking(
  db: DbInstance,
  user: AuthUser,
  orderId: string,
  reason = 'Cancelled by student'
): Order {
  return runInTransaction(db, () => {
    const existing = getOrderById(db, orderId, false);
    if (!existing) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking not found.');
    }
    if (user.role === 'student' && existing.studentId !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own bookings.');
    }
    if (!canTransitionOrder(existing.status, 'cancelled')) {
      throw new AppError(
        409,
        'INVALID_TRANSITION',
        `Cannot cancel an order in "${existing.status}" status.`,
        { nextStep: 'Orders that are already picked up, delivered, or rejected cannot be cancelled.' }
      );
    }

    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?`).run(
      nowIso,
      orderId
    );
    // Safely release reserved slot capacity
    db.prepare(`
      UPDATE delivery_slots
      SET reserved_count = MAX(0, reserved_count - 1),
          status = CASE WHEN status = 'full' AND reserved_count - 1 < capacity THEN 'open' ELSE status END,
          updated_at = ?
      WHERE id = ?
    `).run(nowIso, existing.deliverySlotId);

    // Release from any active batch membership
    db.prepare('DELETE FROM batch_orders WHERE order_id = ?').run(orderId);

    recordStatusEvent(db, {
      entityType: 'order',
      entityId: orderId,
      previousStatus: existing.status,
      newStatus: 'cancelled',
      actorId: user.id,
      actorRole: user.role,
      reason,
    });

    return getOrderById(db, orderId, true)!;
  });
}
