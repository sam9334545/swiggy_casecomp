export type UserRole =
  | 'student'
  | 'restaurant_partner'
  | 'tiffin_provider'
  | 'operations_admin'
  | 'platform_admin';

export type DataSource = 'swiggy' | 'demo' | 'partner' | 'illustrative';
export type DataProvenance = 'live' | 'demo' | 'confirmed' | 'forecast' | 'illustrative' | 'simulated';
export type CapabilityStatus = 'live' | 'demo' | 'unavailable';

export type ProviderCapabilities = {
  restaurantSearch: CapabilityStatus;
  menuLookup: CapabilityStatus;
  cart: CapabilityStatus;
  orderPlacement: CapabilityStatus;
  orderTracking: CapabilityStatus;
  futureScheduling: CapabilityStatus;
  mealPassBilling: CapabilityStatus;
  restaurantDashboard: CapabilityStatus;
  riderDispatch: CapabilityStatus;
};

export type OrderType = 'campus_slot' | 'meal_pass_redemption' | 'regular_demo';

export type OrderStatus =
  | 'draft'
  | 'booked'
  | 'awaiting_restaurant'
  | 'accepted'
  | 'rejected'
  | 'preparing'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'delivered'
  | 'cancelled'
  | 'provider_failed';

export type MealPassStatus =
  | 'pending_payment'
  | 'active'
  | 'paused'
  | 'expired'
  | 'cancelled'
  | 'refunded';

export type MealSelection = 'lunch' | 'dinner' | 'both';
export type MealPeriod = 'lunch' | 'dinner';

export type ScheduledMealStatus =
  | 'scheduled'
  | 'skipped'
  | 'reschedule_requested'
  | 'rescheduled'
  | 'released_to_order'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export type BatchStatus =
  | 'created'
  | 'pickup_pending'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'created' | 'pending' | 'succeeded' | 'failed' | 'refunded';

export type SlotStatus = 'open' | 'full' | 'closed' | 'cancelled';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  studentId?: string | null;
  restaurantId?: string | null;
  tiffinProviderId?: string | null;
  campusId?: string | null;
  hostelId?: string | null;
}

export interface Campus {
  id: string;
  name: string;
  shortName: string;
  city: string;
  timezone: string;
  active: boolean;
}

export interface Hostel {
  id: string;
  campusId: string;
  name: string;
  code: string;
  address: string;
  deliveryInstructions: string;
  active: boolean;
}

export interface StudentProfile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  campusId: string;
  campusName: string;
  campusTimezone: string;
  hostelId: string;
  hostelName: string;
  dietaryPreferences: string[];
  spicePreference: 'mild' | 'medium' | 'spicy';
  allergies: string;
  onboardingCompleted: boolean;
}

export interface Restaurant {
  id: string;
  provider: 'swiggy' | 'demo';
  providerRestaurantId: string | null;
  name: string;
  cuisine: string;
  description: string;
  pickupLocation: string;
  prepTimeMinutes: number;
  rating: number;
  campusServiceArea: string;
  active: boolean;
  acceptingOrders: boolean;
  imageAccent: string;
  dataSource: DataSource;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  providerItemId: string | null;
  name: string;
  description: string;
  priceMinor: number;
  currency: string;
  category: string;
  dietaryTags: string[];
  mealPeriodTags: MealPeriod[];
  isAvailable: boolean;
  isPassEligible: boolean;
  source: 'swiggy' | 'demo' | 'partner';
}

export interface DeliverySlot {
  id: string;
  campusId: string;
  hostelId: string;
  hostelName?: string;
  serviceDate: string; // YYYY-MM-DD in campus timezone
  mealPeriod: MealPeriod;
  label: string; // e.g. "12:30–13:00"
  startAt: string; // ISO
  endAt: string; // ISO
  capacity: number;
  reservedCount: number;
  remainingCapacity: number;
  status: SlotStatus;
  provenance: DataProvenance;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  itemNameSnapshot: string;
  unitPriceMinorSnapshot: number;
  quantity: number;
  itemTotalMinor: number;
  customizationsSnapshot: Record<string, unknown> | null;
}

export interface StatusEvent {
  id: string;
  entityType: 'order' | 'meal_pass' | 'scheduled_meal' | 'batch' | 'payment';
  entityId: string;
  previousStatus: string | null;
  newStatus: string;
  actorId: string | null;
  actorRole: string;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface Order {
  id: string;
  bookingRef: string;
  studentId: string;
  studentName?: string;
  restaurantId: string;
  restaurantName?: string;
  pickupLocation?: string;
  campusId: string;
  hostelId: string;
  hostelName?: string;
  deliverySlotId: string;
  slotLabel?: string;
  slotServiceDate?: string;
  slotStartAt?: string;
  slotEndAt?: string;
  orderType: OrderType;
  source: DataSource;
  providerOrderId: string | null;
  status: OrderStatus;
  rejectionReason?: string | null;
  subtotalMinor: number;
  taxesMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  totalMinor: number;
  currency: string;
  scheduledFor: string;
  releaseAt?: string | null;
  specialInstructions: string | null;
  isSimulatedRelease: boolean;
  batchId?: string | null;
  batchCode?: string | null;
  items: OrderItem[];
  statusHistory?: StatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface MealPassPlan {
  id: string;
  planDays: 5 | 7;
  mealSelection: MealSelection;
  name: string;
  description: string;
  includedMeals: number;
  priceMinor: number;
  perMealMinor: number;
  regularEstimateMinor: number;
  savingsEstimateMinor: number;
  currency: string;
  skipCutoffMinutes: number;
  rescheduleCutoffMinutes: number;
  termsVersion: string;
  refundPolicySummary: string;
}

export interface MealPass {
  id: string;
  passCode: string;
  studentId: string;
  studentName?: string;
  campusId: string;
  hostelId: string;
  hostelName?: string;
  restaurantId: string;
  restaurantName?: string;
  planDays: 5 | 7;
  mealSelection: MealSelection;
  defaultMenuItemLunchId: string | null;
  defaultMenuItemLunchName?: string | null;
  defaultMenuItemDinnerId: string | null;
  defaultMenuItemDinnerName?: string | null;
  preferredLunchWindow: string | null;
  preferredDinnerWindow: string | null;
  startDate: string;
  endDate: string;
  status: MealPassStatus;
  totalEntitlements: number;
  remainingEntitlements: number;
  skippedCount: number;
  usedCount: number;
  priceMinor: number;
  currency: string;
  termsVersion: string;
  isDemoPayment: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledMeal {
  id: string;
  mealPassId: string;
  passCode?: string;
  studentId: string;
  studentName?: string;
  restaurantId: string;
  restaurantName?: string;
  menuItemId: string;
  mealNameSnapshot: string;
  hostelId: string;
  hostelName?: string;
  deliverySlotId: string;
  slotLabel?: string;
  slotStartAt?: string;
  slotEndAt?: string;
  serviceDate: string;
  mealPeriod: MealPeriod;
  status: ScheduledMealStatus;
  cutoffAt: string;
  linkedOrderId: string | null;
  skipReason: string | null;
  rescheduledFromDate: string | null;
  rescheduledFromSlotId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryPartner {
  id: string;
  displayName: string;
  code: string;
  vehicleType: string;
  provider: 'demo' | 'approved_provider';
  availabilityStatus: 'available' | 'assigned' | 'offline';
  maxBatchCapacity: number;
  isSimulated: boolean;
}

export interface BatchExclusionReason {
  orderId: string;
  bookingRef: string;
  restaurantName: string;
  hostelName: string;
  slotLabel: string;
  slotServiceDate: string;
  status: OrderStatus;
  reasons: string[];
}

export interface BatchCandidateGroup {
  groupKey: string;
  restaurantId: string;
  restaurantName: string;
  pickupLocation: string;
  hostelId: string;
  hostelName: string;
  deliverySlotId: string;
  slotLabel: string;
  slotServiceDate: string;
  slotStartAt: string;
  slotEndAt: string;
  eligibleOrders: Order[];
  excludedOrders: BatchExclusionReason[];
  compatibilityCriteria: string[];
  estimatedTripDistanceNote: string;
  assumptions: string[];
  feasible: boolean;
}

export interface Batch {
  id: string;
  batchCode: string;
  campusId: string;
  restaurantId: string;
  restaurantName?: string;
  pickupLocation?: string;
  hostelId: string;
  hostelName?: string;
  deliverySlotId: string;
  slotLabel?: string;
  slotServiceDate?: string;
  status: BatchStatus;
  assignedDeliveryPartnerId: string | null;
  assignedDeliveryPartnerName?: string | null;
  partnerIsSimulated?: boolean;
  plannedOrderCount: number;
  compatibilityNotes: string;
  createdBy: string;
  isSimulated: boolean;
  orders: Order[];
  statusHistory?: StatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  orderId: string | null;
  mealPassId: string | null;
  provider: string;
  providerPaymentId: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentStatus;
  isSimulated: boolean;
  failureReason: string | null;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'reminder' | 'booking' | 'meal_pass' | 'operations' | 'exception';
  isSimulated: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    nextStep?: string;
    details?: unknown;
  };
}
