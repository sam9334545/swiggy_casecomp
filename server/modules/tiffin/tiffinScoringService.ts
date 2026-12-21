import type { DbInstance } from '../../db/database.js';
import { newId } from '../../lib/crypto.js';
import { TIFFIN_SCORE_WEIGHTS, type TiffinScoreBreakdown } from '../../../shared/tiffin.js';

/**
 * Calculates Tiffin Score (0–100) using backend-owned verified operational data.
 * Missing metrics are excluded from the denominator rather than penalized as 0,
 * and flagged honestly via `insufficientData`.
 */
export function calculateTiffinScore(db: DbInstance, providerId: string): TiffinScoreBreakdown {
  const provider = db
    .prepare(
      `SELECT hygiene_verified, on_time_delivery_pct, meal_consistency_score, container_return_rate
       FROM tiffin_providers WHERE id = ?`
    )
    .get(providerId) as
    | {
        hygiene_verified: number;
        on_time_delivery_pct: number | null;
        meal_consistency_score: number | null;
        container_return_rate: number | null;
      }
    | undefined;

  const reviewStats = db
    .prepare(
      `SELECT COUNT(*) AS cnt,
              AVG(food_quality_rating) AS avg_food,
              AVG(accuracy_rating) AS avg_acc
       FROM tiffin_reviews WHERE provider_id = ?`
    )
    .get(providerId) as { cnt: number; avg_food: number | null; avg_acc: number | null };

  const deliveredCountRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM tiffin_subscription_meals
       WHERE provider_id = ? AND status = 'delivered'`
    )
    .get(providerId) as { cnt: number };

  const hygieneVerified = Boolean(provider?.hygiene_verified);
  const hygieneScore = hygieneVerified ? 100 : null;
  const foodQualityScore =
    reviewStats.cnt > 0 && reviewStats.avg_food !== null
      ? Math.round((reviewStats.avg_food / 5) * 100)
      : null;
  const deliveryConsistencyScore =
    provider?.on_time_delivery_pct !== null && provider?.on_time_delivery_pct !== undefined
      ? Math.round(provider.on_time_delivery_pct)
      : null;

  const accuracyFromReviews =
    reviewStats.cnt > 0 && reviewStats.avg_acc !== null
      ? (reviewStats.avg_acc / 5) * 100
      : null;
  const mealConsistencyScore =
    accuracyFromReviews !== null && provider?.meal_consistency_score !== null && provider?.meal_consistency_score !== undefined
      ? Math.round((accuracyFromReviews + provider.meal_consistency_score) / 2)
      : provider?.meal_consistency_score !== null && provider?.meal_consistency_score !== undefined
      ? Math.round(provider.meal_consistency_score)
      : accuracyFromReviews !== null
      ? Math.round(accuracyFromReviews)
      : null;

  const containerReturnScore =
    provider?.container_return_rate !== null && provider?.container_return_rate !== undefined
      ? Math.round(provider.container_return_rate)
      : null;

  // Weighted average over available components only (never penalize missing data as zero)
  const components: Array<{ value: number | null; weight: number }> = [
    { value: foodQualityScore, weight: TIFFIN_SCORE_WEIGHTS.foodQuality },
    { value: hygieneScore, weight: TIFFIN_SCORE_WEIGHTS.hygiene },
    { value: deliveryConsistencyScore, weight: TIFFIN_SCORE_WEIGHTS.deliveryConsistency },
    { value: mealConsistencyScore, weight: TIFFIN_SCORE_WEIGHTS.mealConsistency },
    { value: containerReturnScore, weight: TIFFIN_SCORE_WEIGHTS.containerReturn },
  ];

  let weightedSum = 0;
  let totalWeight = 0;
  let presentCount = 0;
  for (const c of components) {
    if (c.value !== null) {
      weightedSum += c.value * c.weight;
      totalWeight += c.weight;
      presentCount += 1;
    }
  }

  const insufficientData = presentCount < 2;
  const overallScore = !insufficientData && totalWeight > 0 ? Math.round(weightedSum / totalWeight) : null;

  const trend: TiffinScoreBreakdown['trend'] =
    overallScore === null ? 'new' : overallScore >= 92 ? 'up' : overallScore >= 82 ? 'steady' : 'down';

  return {
    overallScore,
    insufficientData,
    foodQualityScore,
    hygieneScore,
    deliveryConsistencyScore,
    mealConsistencyScore,
    containerReturnScore,
    verifiedReviewCount: reviewStats.cnt,
    verifiedOrderCount: Math.max(deliveredCountRow.cnt, reviewStats.cnt),
    onTimeDeliveryPct: deliveryConsistencyScore,
    hygieneVerified,
    trend,
    weights: TIFFIN_SCORE_WEIGHTS,
    calculatedAt: new Date().toISOString(),
  };
}

export function snapshotTiffinScore(db: DbInstance, providerId: string): TiffinScoreBreakdown {
  const score = calculateTiffinScore(db, providerId);
  db.prepare(`
    INSERT INTO tiffin_score_snapshots (
      id, provider_id, overall_score, food_quality_score, hygiene_score,
      delivery_consistency_score, meal_consistency_score, container_return_score,
      verified_review_count, verified_order_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('tss'),
    providerId,
    score.overallScore,
    score.foodQualityScore,
    score.hygieneScore,
    score.deliveryConsistencyScore,
    score.mealConsistencyScore,
    score.containerReturnScore,
    score.verifiedReviewCount,
    score.verifiedOrderCount,
    score.calculatedAt
  );
  return score;
}
