import type { MealPassPlan, MealSelection } from './types.js';

/**
 * Configurable demo defaults for CampusBite prototype.
 * All policies below are safe illustrative defaults and can be overridden centrally.
 */
export const DEMO_POLICIES = {
  currency: 'INR',
  defaultTimezone: 'Asia/Kolkata',
  gstRatePercent: 5,
  campusSlotDeliveryFeeMinor: 1500, // ₹15.00
  mealPassDeliveryFeeMinor: 0, // waived on demo pass redemptions
  skipCutoffMinutes: 120, // 2 hours before slot start
  rescheduleCutoffMinutes: 120, // 2 hours before slot start
  scheduledReleaseLeadMinutes: 45, // 45 mins before slot start (simulated)
  maxOrdersPerBatch: 6,
  minOrdersForSuggestedBatch: 2,
  termsVersion: 'demo-v1.0',
  /**
   * Illustrative assumptions for Business Impact Analytics (simulation/hypothesis ONLY).
   * Never present these as measured Swiggy performance.
   */
  impactSimulation: {
    conventionalOrdersPerTrip: 1.0,
    estimatedBaseCostPerTripMinor: 3800, // ₹38.00 illustrative hypothesis
    estimatedIncrementalDropCostMinor: 800, // ₹8.00 per additional batched order
    estimatedPrepSavedMinutesPerScheduledOrder: 2.5,
  },
} as const;

export const DELIVERY_WINDOWS = {
  lunch: [
    { code: '12:30-13:00', label: '12:30–1:00 PM', startHour: 12, startMin: 30, endHour: 13, endMin: 0 },
    { code: '13:00-13:30', label: '1:00–1:30 PM', startHour: 13, startMin: 0, endHour: 13, endMin: 30 },
  ],
  dinner: [
    { code: '19:30-20:00', label: '7:30–8:00 PM', startHour: 19, startMin: 30, endHour: 20, endMin: 0 },
    { code: '20:00-20:30', label: '8:00–8:30 PM', startHour: 20, startMin: 0, endHour: 20, endMin: 30 },
  ],
} as const;

function makePlan(
  planDays: 5 | 7,
  mealSelection: MealSelection,
  priceMinor: number,
  regularPerMealMinor: number
): MealPassPlan {
  const mealsPerDay = mealSelection === 'both' ? 2 : 1;
  const includedMeals = planDays * mealsPerDay;
  const selectionLabel =
    mealSelection === 'both'
      ? 'Lunch & Dinner'
      : mealSelection === 'lunch'
      ? 'Lunch Only'
      : 'Dinner Only';
  const regularEstimateMinor = includedMeals * regularPerMealMinor;
  return {
    id: `plan-${planDays}d-${mealSelection}`,
    planDays,
    mealSelection,
    name: `${planDays}-Day ${selectionLabel}`,
    description:
      planDays === 7
        ? `Full exam-week coverage with ${includedMeals} scheduled campus meals.`
        : `Weekday crunch coverage with ${includedMeals} scheduled campus meals.`,
    includedMeals,
    priceMinor,
    perMealMinor: Math.round(priceMinor / includedMeals),
    regularEstimateMinor,
    savingsEstimateMinor: Math.max(0, regularEstimateMinor - priceMinor),
    currency: DEMO_POLICIES.currency,
    skipCutoffMinutes: DEMO_POLICIES.skipCutoffMinutes,
    rescheduleCutoffMinutes: DEMO_POLICIES.rescheduleCutoffMinutes,
    termsVersion: DEMO_POLICIES.termsVersion,
    refundPolicySummary:
      'Demo policy: Skips before the 2-hour cutoff restore 1 eligible credit (history preserved). No cash refunds in demo mode; Swiggy production settlement terms would require approval.',
  };
}

export const MEAL_PASS_PLANS: MealPassPlan[] = [
  makePlan(5, 'lunch', 54900, 14500),
  makePlan(5, 'dinner', 59900, 15500),
  makePlan(5, 'both', 104900, 15000),
  makePlan(7, 'lunch', 74900, 14500),
  makePlan(7, 'dinner', 81900, 15500),
  makePlan(7, 'both', 139900, 15000),
];

export function findMealPassPlan(planDays: 5 | 7, mealSelection: MealSelection): MealPassPlan {
  const found = MEAL_PASS_PLANS.find(
    (p) => p.planDays === planDays && p.mealSelection === mealSelection
  );
  if (!found) {
    throw new Error(`Unsupported meal pass plan: ${planDays}d / ${mealSelection}`);
  }
  return found;
}
