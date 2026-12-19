import { describe, expect, it } from 'vitest';
import { calculateOrderTotals, formatInr } from '../../shared/money.js';
import {
  canTransitionBatch,
  canTransitionMealPass,
  canTransitionOrder,
  canTransitionScheduledMeal,
} from '../../shared/stateMachines.js';
import { findMealPassPlan } from '../../shared/policies.js';
import { localDateTimeToIso } from '../../shared/dates.js';
import {
  normalizeExternalMenuItems,
  SwiggyFoodProvider,
} from '../modules/integrations/swiggy/swiggyFoodProvider.js';
import { evaluateBatchCompatibility } from '../modules/batching/batchingService.js';
import type { Order } from '../../shared/types.js';

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: 'o1',
    bookingRef: 'CB-1',
    studentId: 'stu-1',
    restaurantId: 'rest-a',
    restaurantName: 'Rest A',
    campusId: 'campus-1',
    hostelId: 'hostel-b',
    hostelName: 'Hostel B',
    deliverySlotId: 'slot-1',
    slotLabel: '12:30–1:00 PM',
    slotServiceDate: '2026-12-20',
    orderType: 'campus_slot',
    source: 'demo',
    providerOrderId: null,
    status: 'accepted',
    subtotalMinor: 15000,
    taxesMinor: 750,
    deliveryFeeMinor: 1500,
    discountMinor: 0,
    totalMinor: 17250,
    currency: 'INR',
    scheduledFor: '2026-12-20T07:00:00.000Z',
    specialInstructions: null,
    isSimulatedRelease: true,
    items: [],
    createdAt: '2026-12-19T00:00:00.000Z',
    updatedAt: '2026-12-19T00:00:00.000Z',
    ...overrides,
  };
}

describe('Money utilities (integer paise)', () => {
  it('calculates subtotal, GST, delivery fee and total safely without floating point drift', () => {
    const totals = calculateOrderTotals({
      items: [
        { unitPriceMinor: 14900, quantity: 2 },
        { unitPriceMinor: 7900, quantity: 1 },
      ],
      gstRatePercent: 5,
      deliveryFeeMinor: 1500,
    });
    expect(totals.subtotalMinor).toBe(37700);
    expect(totals.taxesMinor).toBe(1885);
    expect(totals.totalMinor).toBe(41085);
    expect(formatInr(14900)).toBe('₹149');
  });
});

describe('Meal pass plans', () => {
  it('returns exact entitlement counts for 5-day and 7-day options', () => {
    expect(findMealPassPlan(5, 'lunch').includedMeals).toBe(5);
    expect(findMealPassPlan(5, 'both').includedMeals).toBe(10);
    expect(findMealPassPlan(7, 'dinner').includedMeals).toBe(7);
    expect(findMealPassPlan(7, 'both').includedMeals).toBe(14);
  });
});

describe('Timezone conversion', () => {
  it('converts Asia/Kolkata wall clock time accurately to UTC ISO', () => {
    const iso = localDateTimeToIso('2026-12-20', 12, 30, 'Asia/Kolkata');
    expect(iso).toBe('2026-12-20T07:00:00.000Z');
  });
});

describe('State machines', () => {
  it('enforces valid order transitions and blocks backward transitions', () => {
    expect(canTransitionOrder('booked', 'accepted')).toBe(true);
    expect(canTransitionOrder('accepted', 'preparing')).toBe(true);
    expect(canTransitionOrder('preparing', 'ready_for_pickup')).toBe(true);
    expect(canTransitionOrder('delivered', 'preparing')).toBe(false);
    expect(canTransitionOrder('rejected', 'accepted')).toBe(false);
  });

  it('enforces meal pass, scheduled meal, and batch state machines', () => {
    expect(canTransitionMealPass('active', 'paused')).toBe(true);
    expect(canTransitionMealPass('expired', 'active')).toBe(false);
    expect(canTransitionScheduledMeal('scheduled', 'skipped')).toBe(true);
    expect(canTransitionScheduledMeal('skipped', 'scheduled')).toBe(false);
    expect(canTransitionBatch('created', 'pickup_pending')).toBe(true);
    expect(canTransitionBatch('delivered', 'in_transit')).toBe(false);
  });
});

describe('Swiggy provider boundary & normalization', () => {
  it('honestly marks all capabilities unavailable when unconfigured', () => {
    const provider = new SwiggyFoodProvider();
    const caps = provider.getCapabilities();
    expect(caps.restaurantSearch).toBe('unavailable');
    expect(caps.menuLookup).toBe('unavailable');
    expect(caps.orderPlacement).toBe('unavailable');
    expect(caps.futureScheduling).toBe('unavailable');
    expect(caps.riderDispatch).toBe('unavailable');
  });

  it('normalizes external menu payloads and drops empty/duplicate items', () => {
    const normalized = normalizeExternalMenuItems('rest-x', [
      { id: '1', name: 'Paneer Bowl', priceMinor: 15000, category: 'Bowls' },
      { id: '1', name: 'Paneer Bowl Duplicate', priceMinor: 15000 },
      { id: '2', name: '   ', priceMinor: 10000 },
      { id: '3', name: 'Bad Price', priceMinor: -50 },
      { id: '4', name: 'Dal Fry', priceMinor: 12000 },
    ]);
    expect(normalized).toHaveLength(2);
    expect(normalized.map((i) => i.name)).toEqual(['Paneer Bowl', 'Dal Fry']);
  });
});

describe('Deterministic batch compatibility rules', () => {
  it('groups only compatible orders and reports reasons for exclusions', () => {
    const orders = [
      makeOrder({ id: 'o1', bookingRef: 'CB-1' }),
      makeOrder({ id: 'o2', bookingRef: 'CB-2', status: 'preparing' }),
      makeOrder({ id: 'o3', bookingRef: 'CB-3', restaurantId: 'rest-b', restaurantName: 'Rest B' }),
      makeOrder({ id: 'o4', bookingRef: 'CB-4', hostelId: 'hostel-a', hostelName: 'Hostel A' }),
      makeOrder({ id: 'o5', bookingRef: 'CB-5', deliverySlotId: 'slot-2', slotLabel: '1:00–1:30 PM' }),
      makeOrder({ id: 'o6', bookingRef: 'CB-6', status: 'delivered' }),
      makeOrder({ id: 'o7', bookingRef: 'CB-7', batchId: 'b-existing', batchCode: 'BCH-9' }),
    ];

    const { eligibleOrders, excludedOrders } = evaluateBatchCompatibility(orders, {
      restaurantId: 'rest-a',
      hostelId: 'hostel-b',
      deliverySlotId: 'slot-1',
    });

    expect(eligibleOrders.map((o) => o.bookingRef)).toEqual(['CB-1', 'CB-2']);
    expect(excludedOrders).toHaveLength(5);
    expect(excludedOrders.find((e) => e.bookingRef === 'CB-3')?.reasons[0]).toMatch(/Different pickup restaurant/);
    expect(excludedOrders.find((e) => e.bookingRef === 'CB-4')?.reasons[0]).toMatch(/Different destination hostel/);
    expect(excludedOrders.find((e) => e.bookingRef === 'CB-5')?.reasons[0]).toMatch(/Different delivery window/);
    expect(excludedOrders.find((e) => e.bookingRef === 'CB-6')?.reasons[0]).toMatch(/not eligible for batching/);
    expect(excludedOrders.find((e) => e.bookingRef === 'CB-7')?.reasons[0]).toMatch(/Already assigned/);
  });

  it('caps batch size at maxBatchSize', () => {
    const orders = Array.from({ length: 8 }, (_, i) =>
      makeOrder({ id: `o-${i}`, bookingRef: `CB-${i}` })
    );
    const { eligibleOrders, excludedOrders } = evaluateBatchCompatibility(
      orders,
      { restaurantId: 'rest-a', hostelId: 'hostel-b', deliverySlotId: 'slot-1' },
      6
    );
    expect(eligibleOrders).toHaveLength(6);
    expect(excludedOrders).toHaveLength(2);
    expect(excludedOrders[0].reasons[0]).toMatch(/maximum batch capacity/);
  });
});
