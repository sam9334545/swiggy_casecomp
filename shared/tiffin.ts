export type TiffinApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type TiffinMealType = 'breakfast' | 'lunch' | 'dinner';
export type TiffinMealCombo =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'breakfast_lunch'
  | 'lunch_dinner'
  | 'all_three';
export type TiffinPlanDuration = 'daily' | 'weekly' | 'monthly';
export type TiffinDietPref = 'veg' | 'non_veg' | 'mixed';
export type TiffinSubscriptionStatus = 'active' | 'paused' | 'expired' | 'cancelled';
export type TiffinMealStatus = 'scheduled' | 'preparing' | 'packed' | 'ready' | 'dispatched' | 'delivered' | 'skipped' | 'rescheduled' | 'cancelled';
export type TiffinTrialStatus = 'ordered' | 'preparing' | 'delivered' | 'reviewed' | 'converted';
export type TiffinContainerStatus =
  | 'available'
  | 'assigned'
  | 'prepared'
  | 'dispatched'
  | 'delivered'
  | 'return_requested'
  | 'collected'
  | 'returned_to_provider'
  | 'cleaning'
  | 'ready_for_reuse'
  | 'damaged'
  | 'lost';
export type TiffinDepositStatus = 'held' | 'refund_eligible' | 'refunded' | 'forfeited';
export type TiffinGroupStatus = 'forming' | 'confirmed' | 'cancelled';
export type TiffinMarketStatus = 'active' | 'pilot_waitlist' | 'inactive';

export const TIFFIN_SCORE_WEIGHTS = {
  foodQuality: 0.30,
  hygiene: 0.25,
  deliveryConsistency: 0.20,
  mealConsistency: 0.15,
  containerReturn: 0.10,
} as const;

export const TIFFIN_POLICIES = {
  currency: 'INR',
  defaultTimezone: 'Asia/Kolkata',
  containerDepositMinor: 15000, // ₹150 refundable deposit (demo)
  skipCutoffMinutes: 180, // 3 hours before delivery window
  rescheduleCutoffMinutes: 180,
  greenPointsPerReturn: 25,
  trialDiscountPercent: 10, // 10% post-trial conversion offer (backend-validated!)
  groupMinMembersDefault: 3,
  groupDiscountPercent: 12,
  durationDays: {
    daily: 1,
    weekly: 7,
    monthly: 30,
  } as Record<TiffinPlanDuration, number>,
  durationDiscountPercent: {
    daily: 0,
    weekly: 5,
    monthly: 12,
  } as Record<TiffinPlanDuration, number>,
  deliveryWindows: {
    breakfast: ['07:30-08:30', '08:30-09:30'],
    lunch: ['12:30-13:30', '13:30-14:00'],
    dinner: ['19:30-20:30', '20:30-21:00'],
  } as Record<TiffinMealType, string[]>,
  sustainabilityAssumptions: {
    singleUseBoxesAvoidedPerReuse: 1,
    estimatedPlasticGramsAvoidedPerReuse: 38, // illustrative hypothesis only
  },
} as const;

export const MEAL_COMBO_PERIODS: Record<TiffinMealCombo, TiffinMealType[]> = {
  breakfast: ['breakfast'],
  lunch: ['lunch'],
  dinner: ['dinner'],
  breakfast_lunch: ['breakfast', 'lunch'],
  lunch_dinner: ['lunch', 'dinner'],
  all_three: ['breakfast', 'lunch', 'dinner'],
};

export const CONTAINER_TRANSITIONS: Record<TiffinContainerStatus, TiffinContainerStatus[]> = {
  available: ['assigned', 'damaged', 'lost'],
  assigned: ['prepared', 'available', 'damaged', 'lost'],
  prepared: ['dispatched', 'damaged', 'lost'],
  dispatched: ['delivered', 'damaged', 'lost'],
  delivered: ['return_requested', 'damaged', 'lost'],
  return_requested: ['collected', 'damaged', 'lost'],
  collected: ['returned_to_provider', 'damaged', 'lost'],
  returned_to_provider: ['cleaning', 'damaged'],
  cleaning: ['ready_for_reuse', 'damaged'],
  ready_for_reuse: ['assigned', 'available', 'damaged'],
  damaged: ['cleaning', 'lost'],
  lost: [],
};

export function canTransitionContainer(
  from: TiffinContainerStatus,
  to: TiffinContainerStatus
): boolean {
  return CONTAINER_TRANSITIONS[from]?.includes(to) ?? false;
}

export const TIFFIN_MEAL_TRANSITIONS: Record<TiffinMealStatus, TiffinMealStatus[]> = {
  scheduled: ['preparing', 'skipped', 'rescheduled', 'cancelled'],
  rescheduled: ['preparing', 'skipped', 'rescheduled', 'cancelled'],
  preparing: ['packed', 'cancelled'],
  packed: ['ready'],
  ready: ['dispatched'],
  dispatched: ['delivered'],
  delivered: [],
  skipped: [],
  cancelled: [],
};

export function canTransitionTiffinMeal(from: TiffinMealStatus, to: TiffinMealStatus): boolean {
  return TIFFIN_MEAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export interface TiffinScoreBreakdown {
  overallScore: number | null; // null if insufficient data
  insufficientData: boolean;
  foodQualityScore: number | null;
  hygieneScore: number | null;
  deliveryConsistencyScore: number | null;
  mealConsistencyScore: number | null;
  containerReturnScore: number | null;
  verifiedReviewCount: number;
  verifiedOrderCount: number;
  onTimeDeliveryPct: number | null;
  hygieneVerified: boolean;
  trend: 'up' | 'steady' | 'down' | 'new';
  weights: typeof TIFFIN_SCORE_WEIGHTS;
  calculatedAt: string;
}

export interface TiffinProvider {
  id: string;
  userId: string | null;
  name: string;
  kitchenName: string;
  tagline: string;
  story: string;
  city: string;
  campusId: string;
  locality: string;
  yearsExperience: number;
  dietTypes: string[];
  mealTypes: TiffinMealType[];
  imageUrl: string;
  breakfastPriceMinor: number;
  lunchPriceMinor: number;
  dinnerPriceMinor: number;
  trialPriceMinor: number;
  dailyCapacity: number;
  breakfastCapacity: number;
  lunchCapacity: number;
  dinnerCapacity: number;
  activeSubscribers: number;
  approvalStatus: TiffinApprovalStatus;
  hygieneVerified: boolean;
  hygieneVerifiedBy: string | null;
  hygieneNotes: string | null;
  serviceHostels: string[];
  score: TiffinScoreBreakdown;
  acceptingSubscriptions: boolean;
  dataSource: 'demo';
}

export interface TiffinWeeklyMenuItem {
  id: string;
  providerId: string;
  dayOfWeek: DayOfWeek;
  mealType: TiffinMealType;
  dishName: string;
  description: string;
  isVeg: boolean;
  caloriesKcal: number | null;
  proteinGrams: number | null;
  imageUrl: string;
}

export interface TiffinSubscription {
  id: string;
  subscriptionCode: string;
  studentId: string;
  studentName?: string;
  providerId: string;
  providerName?: string;
  kitchenName?: string;
  duration: TiffinPlanDuration;
  mealCombo: TiffinMealCombo;
  dietPref: TiffinDietPref;
  hostelId: string;
  hostelName?: string;
  roomOrBlock: string;
  deliveryWindow: string;
  startDate: string;
  endDate: string;
  pauseStartDate: string | null;
  pauseEndDate: string | null;
  status: TiffinSubscriptionStatus;
  totalMeals: number;
  consumedMeals: number;
  skippedMeals: number;
  remainingMeals: number;
  pricePerMealMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  depositMinor: number;
  totalPaidMinor: number;
  includeReusableContainer: boolean;
  groupId: string | null;
  fromTrialId: string | null;
  isDemoPayment: boolean;
  createdAt: string;
}

export interface TiffinSubscriptionMeal {
  id: string;
  subscriptionId: string;
  subscriptionCode?: string;
  studentId: string;
  studentName?: string;
  providerId: string;
  providerName?: string;
  hostelId: string;
  hostelName?: string;
  serviceDate: string;
  mealType: TiffinMealType;
  deliveryWindow: string;
  dishNameSnapshot: string;
  isVeg: boolean;
  status: TiffinMealStatus;
  cutoffAt: string;
  skipReason: string | null;
  rescheduledFromDate: string | null;
}

export interface TiffinTrialOrder {
  id: string;
  trialCode: string;
  studentId: string;
  studentName?: string;
  providerId: string;
  providerName?: string;
  kitchenName?: string;
  mealType: TiffinMealType;
  dishNameSnapshot: string;
  serviceDate: string;
  deliveryWindow: string;
  hostelId: string;
  hostelName?: string;
  priceMinor: number;
  status: TiffinTrialStatus;
  feedbackRating: number | null;
  feedbackComment: string | null;
  conversionOfferActive: boolean;
  discountPercent: number;
  convertedSubscriptionId: string | null;
  createdAt: string;
}

export interface TiffinContainer {
  id: string;
  containerCode: string;
  providerId: string;
  providerName?: string;
  studentId: string | null;
  studentName?: string | null;
  subscriptionId: string | null;
  status: TiffinContainerStatus;
  depositMinor: number;
  depositStatus: TiffinDepositStatus;
  returnDueDate: string | null;
  reuseCount: number;
  updatedAt: string;
}

export interface TiffinGroup {
  id: string;
  groupCode: string;
  name: string;
  creatorStudentId: string;
  providerId: string;
  providerName?: string;
  hostelId: string;
  hostelName?: string;
  duration: TiffinPlanDuration;
  mealCombo: TiffinMealCombo;
  minMembers: number;
  discountPercent: number;
  status: TiffinGroupStatus;
  members: Array<{
    id: string;
    studentId: string;
    studentName: string;
    dietPref: TiffinDietPref;
    paymentStatus: 'pending' | 'paid';
    subscriptionId: string | null;
    joinedAt: string;
  }>;
  createdAt: string;
}

export interface TiffinMarketConfig {
  id: string;
  city: string;
  campusName: string;
  status: TiffinMarketStatus;
  hostelClusterCount: number;
  activeProvidersCount: number;
  waitlistCount: number;
  notes: string;
}
