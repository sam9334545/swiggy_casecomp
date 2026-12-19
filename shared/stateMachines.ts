import type {
  BatchStatus,
  MealPassStatus,
  OrderStatus,
  ScheduledMealStatus,
} from './types.js';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['booked', 'cancelled'],
  booked: ['awaiting_restaurant', 'accepted', 'rejected', 'cancelled', 'provider_failed'],
  awaiting_restaurant: ['accepted', 'rejected', 'cancelled', 'provider_failed'],
  accepted: ['preparing', 'cancelled'],
  rejected: [],
  preparing: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [],
  cancelled: [],
  provider_failed: ['booked', 'cancelled'],
};

export const MEAL_PASS_TRANSITIONS: Record<MealPassStatus, MealPassStatus[]> = {
  pending_payment: ['active', 'cancelled'],
  active: ['paused', 'expired', 'cancelled', 'refunded'],
  paused: ['active', 'expired', 'cancelled', 'refunded'],
  expired: [],
  cancelled: ['refunded'],
  refunded: [],
};

export const SCHEDULED_MEAL_TRANSITIONS: Record<ScheduledMealStatus, ScheduledMealStatus[]> = {
  scheduled: ['skipped', 'reschedule_requested', 'rescheduled', 'released_to_order', 'cancelled'],
  reschedule_requested: ['rescheduled', 'scheduled', 'cancelled'],
  rescheduled: ['skipped', 'rescheduled', 'released_to_order', 'cancelled'],
  skipped: [],
  released_to_order: ['preparing', 'ready', 'picked_up', 'delivered', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const BATCH_TRANSITIONS: Record<BatchStatus, BatchStatus[]> = {
  created: ['pickup_pending', 'cancelled'],
  pickup_pending: ['picked_up', 'cancelled'],
  picked_up: ['in_transit'],
  in_transit: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionMealPass(from: MealPassStatus, to: MealPassStatus): boolean {
  return MEAL_PASS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionScheduledMeal(
  from: ScheduledMealStatus,
  to: ScheduledMealStatus
): boolean {
  return SCHEDULED_MEAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionBatch(from: BatchStatus, to: BatchStatus): boolean {
  return BATCH_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Draft',
  booked: 'Booked',
  awaiting_restaurant: 'Awaiting Restaurant',
  accepted: 'Accepted',
  rejected: 'Rejected',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready for Pickup',
  picked_up: 'Picked Up',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  provider_failed: 'Provider Failed',
};

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  created: 'Created',
  pickup_pending: 'Pickup Pending',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const ACTIVE_BATCHABLE_ORDER_STATUSES: OrderStatus[] = [
  'booked',
  'awaiting_restaurant',
  'accepted',
  'preparing',
  'ready_for_pickup',
];

export const TERMINAL_ORDER_STATUSES: OrderStatus[] = ['delivered', 'rejected', 'cancelled'];
