import type { DbInstance } from '../../db/database.js';
import { AppError } from '../../lib/errors.js';
import type {
  DayOfWeek,
  TiffinMealType,
  TiffinProvider,
  TiffinWeeklyMenuItem,
} from '../../../shared/tiffin.js';
import { calculateTiffinScore } from './tiffinScoringService.js';

function hydrateProvider(db: DbInstance, row: Record<string, unknown>): TiffinProvider {
  const id = String(row.id);
  const serviceHostels = (
    db
      .prepare('SELECT hostel_id FROM tiffin_provider_service_areas WHERE provider_id = ?')
      .all(id) as Array<{ hostel_id: string }>
  ).map((r) => r.hostel_id);
  const subCount = (
    db
      .prepare("SELECT COUNT(*) AS cnt FROM tiffin_subscriptions WHERE provider_id = ? AND status IN ('active','paused')")
      .get(id) as { cnt: number }
  ).cnt;

  return {
    id,
    userId: row.user_id ? String(row.user_id) : null,
    name: String(row.name),
    kitchenName: String(row.kitchen_name),
    tagline: String(row.tagline),
    story: String(row.story),
    city: String(row.city),
    campusId: String(row.campus_id),
    locality: String(row.locality),
    yearsExperience: Number(row.years_experience),
    dietTypes: JSON.parse(String(row.diet_types_json || '["veg"]')) as string[],
    mealTypes: JSON.parse(String(row.meal_types_json || '["lunch","dinner"]')) as TiffinMealType[],
    imageUrl: String(row.image_url),
    breakfastPriceMinor: Number(row.breakfast_price_minor),
    lunchPriceMinor: Number(row.lunch_price_minor),
    dinnerPriceMinor: Number(row.dinner_price_minor),
    trialPriceMinor: Number(row.trial_price_minor),
    dailyCapacity: Number(row.daily_capacity),
    breakfastCapacity: Number(row.breakfast_capacity),
    lunchCapacity: Number(row.lunch_capacity),
    dinnerCapacity: Number(row.dinner_capacity),
    activeSubscribers: subCount,
    approvalStatus: row.approval_status as TiffinProvider['approvalStatus'],
    hygieneVerified: Boolean(row.hygiene_verified),
    hygieneVerifiedBy: row.hygiene_verified_by ? String(row.hygiene_verified_by) : null,
    hygieneNotes: row.hygiene_notes ? String(row.hygiene_notes) : null,
    serviceHostels,
    score: calculateTiffinScore(db, id),
    acceptingSubscriptions: Boolean(row.accepting_subscriptions),
    dataSource: 'demo',
  };
}

export interface TiffinDiscoveryFilter {
  q?: string;
  hostelId?: string;
  diet?: string;
  mealType?: string;
  maxPriceMinor?: number;
  sortBy?: 'score' | 'price_asc' | 'experience';
  includeUnapproved?: boolean;
}

export function listTiffinProviders(
  db: DbInstance,
  filter: TiffinDiscoveryFilter = {}
): TiffinProvider[] {
  const rows = db
    .prepare(
      filter.includeUnapproved
        ? 'SELECT * FROM tiffin_providers ORDER BY created_at ASC'
        : "SELECT * FROM tiffin_providers WHERE approval_status = 'approved' ORDER BY created_at ASC"
    )
    .all() as Array<Record<string, unknown>>;

  let providers = rows.map((r) => hydrateProvider(db, r));

  if (filter.hostelId) {
    providers = providers.filter((p) => p.serviceHostels.includes(filter.hostelId!));
  }
  if (filter.diet === 'veg') {
    providers = providers.filter((p) => p.dietTypes.includes('veg'));
  } else if (filter.diet === 'non_veg') {
    providers = providers.filter((p) => p.dietTypes.includes('non_veg'));
  }
  if (filter.mealType && ['breakfast', 'lunch', 'dinner'].includes(filter.mealType)) {
    providers = providers.filter((p) => p.mealTypes.includes(filter.mealType as TiffinMealType));
  }
  if (typeof filter.maxPriceMinor === 'number' && !Number.isNaN(filter.maxPriceMinor)) {
    providers = providers.filter(
      (p) => Math.min(p.lunchPriceMinor, p.dinnerPriceMinor) <= filter.maxPriceMinor!
    );
  }
  if (filter.q?.trim()) {
    const q = filter.q.trim().toLowerCase();
    providers = providers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.kitchenName.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.locality.toLowerCase().includes(q)
    );
  }

  if (filter.sortBy === 'price_asc') {
    providers.sort((a, b) => a.lunchPriceMinor - b.lunchPriceMinor);
  } else if (filter.sortBy === 'experience') {
    providers.sort((a, b) => b.yearsExperience - a.yearsExperience);
  } else {
    providers.sort((a, b) => (b.score.overallScore ?? -1) - (a.score.overallScore ?? -1));
  }

  return providers;
}

export function getTiffinProviderById(
  db: DbInstance,
  providerId: string,
  options?: { allowUnapproved?: boolean }
): TiffinProvider {
  const row = db
    .prepare('SELECT * FROM tiffin_providers WHERE id = ?')
    .get(providerId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new AppError(404, 'TIFFIN_PROVIDER_NOT_FOUND', 'Tiffin Uncle provider not found.');
  }
  const provider = hydrateProvider(db, row);
  if (!options?.allowUnapproved && provider.approvalStatus !== 'approved') {
    throw new AppError(
      403,
      'PROVIDER_NOT_APPROVED',
      'This provider is not currently approved in the Tiffin Wala network.'
    );
  }
  return provider;
}

export function getProviderWeeklyMenu(db: DbInstance, providerId: string): TiffinWeeklyMenuItem[] {
  const rows = db
    .prepare(
      `SELECT * FROM tiffin_weekly_menus WHERE provider_id = ?
       ORDER BY CASE day_of_week
         WHEN 'monday' THEN 1 WHEN 'tuesday' THEN 2 WHEN 'wednesday' THEN 3
         WHEN 'thursday' THEN 4 WHEN 'friday' THEN 5 WHEN 'saturday' THEN 6 ELSE 7 END,
       CASE meal_type WHEN 'breakfast' THEN 1 WHEN 'lunch' THEN 2 ELSE 3 END`
    )
    .all(providerId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    providerId: String(r.provider_id),
    dayOfWeek: r.day_of_week as DayOfWeek,
    mealType: r.meal_type as TiffinMealType,
    dishName: String(r.dish_name),
    description: String(r.description),
    isVeg: Boolean(r.is_veg),
    caloriesKcal: r.calories_kcal !== null ? Number(r.calories_kcal) : null,
    proteinGrams: r.protein_grams !== null ? Number(r.protein_grams) : null,
    imageUrl: String(r.image_url),
  }));
}

export function getProviderReviews(db: DbInstance, providerId: string) {
  const rows = db
    .prepare(
      `SELECT r.*, s.full_name AS student_name
       FROM tiffin_reviews r
       JOIN students s ON s.id = r.student_id
       WHERE r.provider_id = ?
       ORDER BY r.created_at DESC LIMIT 30`
    )
    .all(providerId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    studentName: String(r.student_name),
    rating: Number(r.rating),
    foodQualityRating: Number(r.food_quality_rating),
    accuracyRating: Number(r.accuracy_rating),
    comment: String(r.comment),
    verifiedSourceType: String(r.verified_source_type),
    createdAt: String(r.created_at),
  }));
}

export function upsertProviderMenuSlot(
  db: DbInstance,
  providerId: string,
  input: {
    dayOfWeek: DayOfWeek;
    mealType: TiffinMealType;
    dishName: string;
    description: string;
    isVeg: boolean;
    caloriesKcal?: number | null;
    proteinGrams?: number | null;
    imageUrl?: string;
  }
): TiffinWeeklyMenuItem[] {
  const nowIso = new Date().toISOString();
  const id = `tm-${providerId}-${input.dayOfWeek}-${input.mealType}`;
  db.prepare(`
    INSERT INTO tiffin_weekly_menus (
      id, provider_id, day_of_week, meal_type, dish_name, description, is_veg,
      calories_kcal, protein_grams, image_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (provider_id, day_of_week, meal_type) DO UPDATE SET
      dish_name = excluded.dish_name,
      description = excluded.description,
      is_veg = excluded.is_veg,
      calories_kcal = excluded.calories_kcal,
      protein_grams = excluded.protein_grams,
      image_url = excluded.image_url,
      updated_at = excluded.updated_at
  `).run(
    id,
    providerId,
    input.dayOfWeek,
    input.mealType,
    input.dishName.trim(),
    input.description.trim(),
    input.isVeg ? 1 : 0,
    input.caloriesKcal ?? null,
    input.proteinGrams ?? null,
    input.imageUrl || '/images/tiffin-annapurna.jpg',
    nowIso
  );
  // Note: past delivered meals in tiffin_subscription_meals keep their immutable dish_name_snapshot!
  return getProviderWeeklyMenu(db, providerId);
}

export function updateProviderCapacity(
  db: DbInstance,
  providerId: string,
  input: {
    dailyCapacity: number;
    breakfastCapacity: number;
    lunchCapacity: number;
    dinnerCapacity: number;
    acceptingSubscriptions?: boolean;
  }
): TiffinProvider {
  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE tiffin_providers
    SET daily_capacity = ?, breakfast_capacity = ?, lunch_capacity = ?, dinner_capacity = ?,
        accepting_subscriptions = COALESCE(?, accepting_subscriptions), updated_at = ?
    WHERE id = ?
  `).run(
    input.dailyCapacity,
    input.breakfastCapacity,
    input.lunchCapacity,
    input.dinnerCapacity,
    typeof input.acceptingSubscriptions === 'boolean' ? (input.acceptingSubscriptions ? 1 : 0) : null,
    nowIso,
    providerId
  );
  return getTiffinProviderById(db, providerId, { allowUnapproved: true });
}
