import type { DbInstance } from '../../db/database.js';
import { runInTransaction } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import {
  canTransitionContainer,
  canTransitionTiffinMeal,
  TIFFIN_POLICIES,
  type TiffinApprovalStatus,
  type TiffinContainer,
  type TiffinContainerStatus,
  type TiffinDietPref,
  type TiffinGroup,
  type TiffinMarketConfig,
  type TiffinMarketStatus,
  type TiffinMealCombo,
  type TiffinMealStatus,
  type TiffinMealType,
  type TiffinPlanDuration,
  type TiffinTrialOrder,
} from '../../../shared/tiffin.js';
import type { AuthUser } from '../../../shared/types.js';
import { createNotification } from '../audit/auditService.js';
import { processDemoPayment } from '../payments/paymentAdapter.js';
import { getProviderWeeklyMenu, getTiffinProviderById, listTiffinProviders } from './tiffinProviderService.js';
import { snapshotTiffinScore } from './tiffinScoringService.js';

// ========================
// FIRST BITE TRIAL MEALS
// ========================
const TRIAL_SELECT = `
  SELECT t.*, s.full_name AS student_name, p.name AS provider_name, p.kitchen_name, h.name AS hostel_name
  FROM tiffin_trial_orders t
  JOIN students s ON s.id = t.student_id
  JOIN tiffin_providers p ON p.id = t.provider_id
  JOIN hostels h ON h.id = t.hostel_id
`;

function hydrateTrial(row: Record<string, unknown>): TiffinTrialOrder {
  return {
    id: String(row.id),
    trialCode: String(row.trial_code),
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    providerId: String(row.provider_id),
    providerName: row.provider_name ? String(row.provider_name) : undefined,
    kitchenName: row.kitchen_name ? String(row.kitchen_name) : undefined,
    mealType: row.meal_type as TiffinMealType,
    dishNameSnapshot: String(row.dish_name_snapshot),
    serviceDate: String(row.service_date),
    deliveryWindow: String(row.delivery_window),
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    priceMinor: Number(row.price_minor),
    status: row.status as TiffinTrialOrder['status'],
    feedbackRating: row.feedback_rating !== null ? Number(row.feedback_rating) : null,
    feedbackComment: row.feedback_comment ? String(row.feedback_comment) : null,
    conversionOfferActive: ['delivered', 'reviewed'].includes(String(row.status)) && !row.converted_subscription_id,
    discountPercent: Number(row.discount_percent),
    convertedSubscriptionId: row.converted_subscription_id ? String(row.converted_subscription_id) : null,
    createdAt: String(row.created_at),
  };
}

export function createTrialOrder(
  db: DbInstance,
  user: AuthUser,
  input: {
    providerId: string;
    mealType: TiffinMealType;
    serviceDate: string;
    hostelId: string;
    deliveryWindow?: string;
  }
): TiffinTrialOrder {
  if (!user.studentId) throw new AppError(403, 'STUDENT_REQUIRED', 'Only students can order First Bite trials.');
  return runInTransaction(db, () => {
    const provider = getTiffinProviderById(db, input.providerId);
    if (!provider.serviceHostels.includes(input.hostelId)) {
      throw new AppError(409, 'HOSTEL_NOT_SERVED', `${provider.name} does not serve this hostel.`);
    }
    const menu = getProviderWeeklyMenu(db, provider.id).find((m) => m.mealType === input.mealType);
    const dishName = menu?.dishName || `Home-style ${input.mealType} trial tiffin`;
    const id = newId('ttrial');
    const code = shortCode('FB');
    const nowIso = new Date().toISOString();
    const win = input.deliveryWindow || TIFFIN_POLICIES.deliveryWindows[input.mealType][0];

    processDemoPayment(db, { studentId: user.studentId!, amountMinor: provider.trialPriceMinor });

    db.prepare(`
      INSERT INTO tiffin_trial_orders (
        id, trial_code, student_id, provider_id, meal_type, dish_name_snapshot,
        service_date, delivery_window, hostel_id, price_minor, status,
        feedback_rating, feedback_comment, discount_percent, converted_subscription_id,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ordered', NULL, NULL, ?, NULL, ?, ?)
    `).run(
      id, code, user.studentId!, provider.id, input.mealType, dishName,
      input.serviceDate, win, input.hostelId, provider.trialPriceMinor,
      TIFFIN_POLICIES.trialDiscountPercent, nowIso, nowIso
    );

    createNotification(db, {
      userId: user.id,
      title: `First Bite trial ${code} booked!`,
      message: `Trying ${provider.name}'s ${dishName} on ${input.serviceDate}. Share feedback after delivery to unlock your ${TIFFIN_POLICIES.trialDiscountPercent}% pass offer.`,
      category: 'booking',
    });

    const row = db.prepare(`${TRIAL_SELECT} WHERE t.id = ?`).get(id) as Record<string, unknown>;
    return hydrateTrial(row);
  });
}

export function listStudentTrials(db: DbInstance, studentId: string): TiffinTrialOrder[] {
  const rows = db
    .prepare(`${TRIAL_SELECT} WHERE t.student_id = ? ORDER BY t.created_at DESC`)
    .all(studentId) as Array<Record<string, unknown>>;
  return rows.map(hydrateTrial);
}

export function submitTrialFeedback(
  db: DbInstance,
  user: AuthUser,
  trialId: string,
  rating: number,
  comment: string
): TiffinTrialOrder {
  return runInTransaction(db, () => {
    const row = db.prepare(`${TRIAL_SELECT} WHERE t.id = ?`).get(trialId) as Record<string, unknown> | undefined;
    if (!row) throw new AppError(404, 'TRIAL_NOT_FOUND', 'Trial order not found.');
    if (user.role === 'student' && String(row.student_id) !== user.studentId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only review your own trial order.');
    }
    if (!['ordered', 'preparing', 'delivered', 'reviewed'].includes(String(row.status))) {
      throw new AppError(409, 'TRIAL_NOT_REVIEWABLE', 'Feedback can only be submitted on an eligible trial order.');
    }
    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE tiffin_trial_orders
      SET status = 'reviewed', feedback_rating = ?, feedback_comment = ?, updated_at = ?
      WHERE id = ?
    `).run(rating, comment.trim(), nowIso, trialId);

    // Record verified review (idempotent UNIQUE constraint prevents duplicates!)
    db.prepare(`
      INSERT OR IGNORE INTO tiffin_reviews (
        id, provider_id, student_id, verified_source_type, verified_source_id,
        rating, food_quality_rating, accuracy_rating, comment, created_at
      ) VALUES (?, ?, ?, 'trial_order', ?, ?, ?, ?, ?, ?)
    `).run(newId('trev'), String(row.provider_id), String(row.student_id), trialId, rating, rating, rating, comment.trim(), nowIso);

    snapshotTiffinScore(db, String(row.provider_id));

    const updated = db.prepare(`${TRIAL_SELECT} WHERE t.id = ?`).get(trialId) as Record<string, unknown>;
    return hydrateTrial(updated);
  });
}

// ========================
// TIFFINLOOP CONTAINERS
// ========================
const CONTAINER_SELECT = `
  SELECT c.*, p.name AS provider_name, s.full_name AS student_name
  FROM tiffin_containers c
  JOIN tiffin_providers p ON p.id = c.provider_id
  LEFT JOIN students s ON s.id = c.student_id
`;

function hydrateContainer(row: Record<string, unknown>): TiffinContainer {
  return {
    id: String(row.id),
    containerCode: String(row.container_code),
    providerId: String(row.provider_id),
    providerName: row.provider_name ? String(row.provider_name) : undefined,
    studentId: row.student_id ? String(row.student_id) : null,
    studentName: row.student_name ? String(row.student_name) : null,
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
    status: row.status as TiffinContainerStatus,
    depositMinor: Number(row.deposit_minor),
    depositStatus: row.deposit_status as TiffinContainer['depositStatus'],
    returnDueDate: row.return_due_date ? String(row.return_due_date) : null,
    reuseCount: Number(row.reuse_count),
    updatedAt: String(row.updated_at),
  };
}

export function getStudentContainersAndRewards(db: DbInstance, studentId: string) {
  const containers = (
    db
      .prepare(`${CONTAINER_SELECT} WHERE c.student_id = ? ORDER BY c.updated_at DESC`)
      .all(studentId) as Array<Record<string, unknown>>
  ).map(hydrateContainer);

  const rewards = db
    .prepare('SELECT * FROM tiffin_green_rewards WHERE student_id = ? ORDER BY created_at DESC')
    .all(studentId) as Array<Record<string, unknown>>;
  const totalPoints = rewards.reduce((sum, r) => sum + Number(r.points), 0);
  const totalReuses = containers.reduce((sum, c) => sum + c.reuseCount, 0);

  return {
    containers,
    greenPoints: totalPoints,
    returnStreak: rewards.length,
    sustainabilityImpact: {
      provenance: 'illustrative' as const,
      singleUseBoxesAvoided: totalReuses * TIFFIN_POLICIES.sustainabilityAssumptions.singleUseBoxesAvoidedPerReuse,
      estimatedPlasticGramsAvoided: totalReuses * TIFFIN_POLICIES.sustainabilityAssumptions.estimatedPlasticGramsAvoidedPerReuse,
      assumptionNote: `Illustrative calculation: ${TIFFIN_POLICIES.sustainabilityAssumptions.estimatedPlasticGramsAvoidedPerReuse}g single-use packaging per steel tiffin reuse (demo hypothesis).`,
    },
    rewards: rewards.map((r) => ({
      id: String(r.id),
      points: Number(r.points),
      reason: String(r.reason),
      createdAt: String(r.created_at),
    })),
  };
}

export function transitionContainerStatus(
  db: DbInstance,
  user: AuthUser,
  containerId: string,
  targetStatus: TiffinContainerStatus,
  notes = ''
): TiffinContainer {
  return runInTransaction(db, () => {
    const row = db
      .prepare(`${CONTAINER_SELECT} WHERE c.id = ?`)
      .get(containerId) as Record<string, unknown> | undefined;
    if (!row) throw new AppError(404, 'CONTAINER_NOT_FOUND', 'Reusable tiffin container not found.');
    const container = hydrateContainer(row);

    // Ownership checks
    if (user.role === 'student') {
      if (container.studentId !== user.studentId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only request return for your own container.');
      }
      if (targetStatus !== 'return_requested') {
        throw new AppError(403, 'FORBIDDEN', 'Students can only submit return requests.');
      }
    }
    if (user.role === 'tiffin_provider' && container.providerId !== user.tiffinProviderId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update containers belonging to your kitchen.');
    }

    if (container.status === targetStatus) return container; // idempotent guard!
    if (!canTransitionContainer(container.status, targetStatus)) {
      throw new AppError(
        409,
        'INVALID_CONTAINER_TRANSITION',
        `Cannot transition container from "${container.status}" to "${targetStatus}".`
      );
    }

    const nowIso = new Date().toISOString();
    let nextDepositStatus = container.depositStatus;
    let nextReuseCount = container.reuseCount;

    // Refund deposit STRICTLY tied to actual container return (never on meal delivery!)
    if (targetStatus === 'collected' || targetStatus === 'returned_to_provider') {
      nextDepositStatus = 'refund_eligible';
    } else if (targetStatus === 'ready_for_reuse') {
      nextDepositStatus = 'refunded';
      nextReuseCount += 1;
      if (container.studentId) {
        db.prepare(`
          INSERT INTO tiffin_green_rewards (id, student_id, container_id, points, reason, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          newId('tgr'),
          container.studentId,
          container.id,
          TIFFIN_POLICIES.greenPointsPerReturn,
          `Tiffin ${container.containerCode} returned & sanitized (demo)`,
          nowIso
        );
      }
    } else if (targetStatus === 'lost') {
      nextDepositStatus = 'forfeited';
    }

    db.prepare(`
      UPDATE tiffin_containers
      SET status = ?, deposit_status = ?, reuse_count = ?, updated_at = ?
      WHERE id = ?
    `).run(targetStatus, nextDepositStatus, nextReuseCount, nowIso, containerId);

    db.prepare(`
      INSERT INTO tiffin_container_events (id, container_id, previous_status, new_status, actor_id, actor_role, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId('tce'), containerId, container.status, targetStatus, user.id, user.role, notes || `Moved to ${targetStatus}`, nowIso);

    const updated = db.prepare(`${CONTAINER_SELECT} WHERE c.id = ?`).get(containerId) as Record<string, unknown>;
    return hydrateContainer(updated);
  });
}

// ========================
// GROUP TIFFIN
// ========================
export function listTiffinGroups(db: DbInstance): TiffinGroup[] {
  const rows = db
    .prepare(`
      SELECT g.*, p.name AS provider_name, h.name AS hostel_name
      FROM tiffin_groups g
      JOIN tiffin_providers p ON p.id = g.provider_id
      JOIN hostels h ON h.id = g.hostel_id
      ORDER BY g.created_at DESC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const id = String(r.id);
    const members = db
      .prepare(`
        SELECT m.*, s.full_name AS student_name
        FROM tiffin_group_members m
        JOIN students s ON s.id = m.student_id
        WHERE m.group_id = ?
        ORDER BY m.joined_at ASC
      `)
      .all(id) as Array<Record<string, unknown>>;

    return {
      id,
      groupCode: String(r.group_code),
      name: String(r.name),
      creatorStudentId: String(r.creator_student_id),
      providerId: String(r.provider_id),
      providerName: String(r.provider_name),
      hostelId: String(r.hostel_id),
      hostelName: String(r.hostel_name),
      duration: r.duration as TiffinPlanDuration,
      mealCombo: r.meal_combo as TiffinMealCombo,
      minMembers: Number(r.min_members),
      discountPercent: Number(r.discount_percent),
      status: r.status as TiffinGroup['status'],
      members: members.map((m) => ({
        id: String(m.id),
        studentId: String(m.student_id),
        studentName: String(m.student_name),
        dietPref: m.diet_pref as TiffinDietPref,
        paymentStatus: m.payment_status as 'pending' | 'paid',
        subscriptionId: m.subscription_id ? String(m.subscription_id) : null,
        joinedAt: String(m.joined_at),
      })),
      createdAt: String(r.created_at),
    };
  });
}

export function createTiffinGroup(
  db: DbInstance,
  user: AuthUser,
  input: {
    name: string;
    providerId: string;
    hostelId: string;
    duration: TiffinPlanDuration;
    mealCombo: TiffinMealCombo;
    dietPref?: TiffinDietPref;
  }
): TiffinGroup {
  if (!user.studentId) throw new AppError(403, 'STUDENT_REQUIRED', 'Only students can create a Group Tiffin.');
  const provider = getTiffinProviderById(db, input.providerId);
  const nowIso = new Date().toISOString();
  const groupId = newId('tgrp');
  const code = shortCode('GRP');

  runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO tiffin_groups (
        id, group_code, name, creator_student_id, provider_id, hostel_id,
        duration, meal_combo, min_members, discount_percent, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'forming', ?, ?)
    `).run(
      groupId, code, input.name.trim(), user.studentId!, provider.id, input.hostelId,
      input.duration, input.mealCombo, TIFFIN_POLICIES.groupMinMembersDefault,
      TIFFIN_POLICIES.groupDiscountPercent, nowIso, nowIso
    );
    db.prepare(`
      INSERT INTO tiffin_group_members (id, group_id, student_id, diet_pref, payment_status, subscription_id, joined_at)
      VALUES (?, ?, ?, ?, 'pending', NULL, ?)
    `).run(newId('tgm'), groupId, user.studentId!, input.dietPref ?? 'veg', nowIso);
  });

  return listTiffinGroups(db).find((g) => g.id === groupId)!;
}

export function joinTiffinGroupByCode(
  db: DbInstance,
  user: AuthUser,
  groupCode: string,
  dietPref: TiffinDietPref = 'veg'
): TiffinGroup {
  if (!user.studentId) throw new AppError(403, 'STUDENT_REQUIRED', 'Only students can join a Group Tiffin.');
  return runInTransaction(db, () => {
    const grp = db
      .prepare('SELECT * FROM tiffin_groups WHERE upper(group_code) = upper(?)')
      .get(groupCode.trim()) as { id: string; min_members: number; status: string } | undefined;
    if (!grp) throw new AppError(404, 'GROUP_NOT_FOUND', 'Group invite code not found.');
    if (grp.status === 'cancelled') throw new AppError(409, 'GROUP_CANCELLED', 'This group has been cancelled.');

    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT OR IGNORE INTO tiffin_group_members (id, group_id, student_id, diet_pref, payment_status, subscription_id, joined_at)
      VALUES (?, ?, ?, ?, 'pending', NULL, ?)
    `).run(newId('tgm'), grp.id, user.studentId!, dietPref, nowIso);

    const cnt = (
      db.prepare('SELECT COUNT(*) AS cnt FROM tiffin_group_members WHERE group_id = ?').get(grp.id) as { cnt: number }
    ).cnt;
    if (cnt >= grp.min_members) {
      db.prepare("UPDATE tiffin_groups SET status = 'confirmed', updated_at = ? WHERE id = ?").run(nowIso, grp.id);
    }

    return listTiffinGroups(db).find((g) => g.id === grp.id)!;
  });
}

// ========================
// TIFFIN UNCLE PROVIDER PORTAL
// ========================
export function getProviderDashboardData(db: DbInstance, providerId: string) {
  const provider = getTiffinProviderById(db, providerId, { allowUnapproved: true });
  const meals = db
    .prepare(`
      SELECT m.*, s.subscription_code, st.full_name AS student_name, h.name AS hostel_name
      FROM tiffin_subscription_meals m
      JOIN tiffin_subscriptions s ON s.id = m.subscription_id
      JOIN students st ON st.id = m.student_id
      JOIN hostels h ON h.id = m.hostel_id
      WHERE m.provider_id = ?
      ORDER BY m.service_date ASC, m.meal_type ASC
      LIMIT 60
    `)
    .all(providerId) as Array<Record<string, unknown>>;

  const revenueRow = db
    .prepare('SELECT COALESCE(SUM(total_paid_minor - deposit_minor), 0) AS rev, COUNT(*) AS subs FROM tiffin_subscriptions WHERE provider_id = ?')
    .get(providerId) as { rev: number; subs: number };
  const trialCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM tiffin_trial_orders WHERE provider_id = ?').get(providerId) as { cnt: number }
  ).cnt;
  const containers = (
    db
      .prepare(`${CONTAINER_SELECT} WHERE c.provider_id = ? ORDER BY c.updated_at DESC`)
      .all(providerId) as Array<Record<string, unknown>>
  ).map(hydrateContainer);

  return {
    provider,
    metrics: {
      activeSubscribers: provider.activeSubscribers,
      totalSubscriptions: revenueRow.subs,
      mealsQueued: meals.filter((m) => ['scheduled', 'preparing', 'packed', 'ready'].includes(String(m.status))).length,
      mealsDelivered: meals.filter((m) => m.status === 'delivered').length,
      trialOrders: trialCount,
      revenueMinor: revenueRow.rev,
      containersPendingReturn: containers.filter((c) => ['delivered', 'return_requested'].includes(c.status)).length,
    },
    meals: meals.map((m) => ({
      id: String(m.id),
      subscriptionCode: String(m.subscription_code),
      studentName: String(m.student_name),
      hostelName: String(m.hostel_name),
      serviceDate: String(m.service_date),
      mealType: m.meal_type as TiffinMealType,
      deliveryWindow: String(m.delivery_window),
      dishName: String(m.dish_name_snapshot),
      status: m.status as TiffinMealStatus,
      skipReason: m.skip_reason ? String(m.skip_reason) : null,
    })),
    containers,
  };
}

export function transitionProviderMealStatus(
  db: DbInstance,
  user: AuthUser,
  mealId: string,
  targetStatus: TiffinMealStatus
) {
  return runInTransaction(db, () => {
    const row = db
      .prepare('SELECT * FROM tiffin_subscription_meals WHERE id = ?')
      .get(mealId) as Record<string, unknown> | undefined;
    if (!row) throw new AppError(404, 'TIFFIN_MEAL_NOT_FOUND', 'Meal not found.');
    const providerId = String(row.provider_id);
    if (user.role === 'tiffin_provider' && providerId !== user.tiffinProviderId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update meals for your own Tiffin kitchen.');
    }
    const current = row.status as TiffinMealStatus;
    if (!canTransitionTiffinMeal(current, targetStatus)) {
      throw new AppError(
        409,
        'INVALID_MEAL_TRANSITION',
        `Cannot transition meal from "${current}" to "${targetStatus}".`
      );
    }
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE tiffin_subscription_meals SET status = ?, updated_at = ? WHERE id = ?').run(
      targetStatus, nowIso, mealId
    );
    if (targetStatus === 'delivered') {
      db.prepare(`
        UPDATE tiffin_subscriptions
        SET consumed_meals = consumed_meals + 1,
            remaining_meals = MAX(0, remaining_meals - 1),
            updated_at = ?
        WHERE id = ?
      `).run(nowIso, String(row.subscription_id));
    }
    return { id: mealId, status: targetStatus };
  });
}

// ========================
// OPERATIONS: APPROVALS, MARKETS, BI
// ========================
export function setProviderApproval(
  db: DbInstance,
  adminUser: AuthUser,
  providerId: string,
  action: 'approve' | 'suspend' | 'reject',
  notes = ''
) {
  const target: TiffinApprovalStatus =
    action === 'approve' ? 'approved' : action === 'suspend' ? 'suspended' : 'rejected';
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE tiffin_providers SET approval_status = ?, updated_at = ? WHERE id = ?').run(
    target, nowIso, providerId
  );
  db.prepare(`
    INSERT INTO tiffin_provider_verifications (id, provider_id, verified_by_user_id, verification_type, outcome, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('tv'),
    providerId,
    adminUser.id,
    action === 'approve' ? 'approval' : action === 'suspend' ? 'suspension' : 'rejection',
    target,
    notes || `Provider ${target} by operations admin.`,
    nowIso
  );
  return getTiffinProviderById(db, providerId, { allowUnapproved: true });
}

export function setProviderHygieneVerification(
  db: DbInstance,
  adminUser: AuthUser,
  providerId: string,
  verified: boolean,
  notes: string
) {
  const nowIso = new Date().toISOString();
  db.prepare(
    'UPDATE tiffin_providers SET hygiene_verified = ?, hygiene_verified_by = ?, hygiene_notes = ?, updated_at = ? WHERE id = ?'
  ).run(verified ? 1 : 0, adminUser.id, notes, nowIso, providerId);
  db.prepare(`
    INSERT INTO tiffin_provider_verifications (id, provider_id, verified_by_user_id, verification_type, outcome, notes, created_at)
    VALUES (?, ?, ?, 'hygiene', ?, ?, ?)
  `).run(newId('tv'), providerId, adminUser.id, verified ? 'passed' : 'revoked', notes, nowIso);
  snapshotTiffinScore(db, providerId);
  return getTiffinProviderById(db, providerId, { allowUnapproved: true });
}

export function listMarkets(db: DbInstance): TiffinMarketConfig[] {
  const activeProviders = (
    db.prepare("SELECT COUNT(*) AS cnt FROM tiffin_providers WHERE approval_status = 'approved'").get() as { cnt: number }
  ).cnt;
  const rows = db
    .prepare('SELECT * FROM tiffin_market_configs ORDER BY status ASC, city ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    city: String(r.city),
    campusName: String(r.campus_name),
    status: r.status as TiffinMarketStatus,
    hostelClusterCount: Number(r.hostel_cluster_count),
    activeProvidersCount: String(r.city) === 'Jamshedpur' && r.status === 'active' ? activeProviders : 0,
    waitlistCount: Number(r.waitlist_count),
    notes: String(r.notes),
  }));
}

export function updateMarketStatus(db: DbInstance, marketId: string, status: TiffinMarketStatus) {
  db.prepare('UPDATE tiffin_market_configs SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    new Date().toISOString(),
    marketId
  );
  return listMarkets(db);
}

export function registerMarketWaitlist(db: DbInstance, city: string, email: string, campusOrArea = '') {
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO tiffin_waitlist (id, city, email, campus_or_area, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(newId('twl'), city.trim(), email.trim().toLowerCase(), campusOrArea.trim(), nowIso);
  db.prepare(
    'UPDATE tiffin_market_configs SET waitlist_count = waitlist_count + 1, updated_at = ? WHERE lower(city) = lower(?)'
  ).run(nowIso, city.trim());
  return { ok: true, city, email };
}

export function getTiffinOperationsOverview(db: DbInstance) {
  const allProviders = listTiffinProviders(db, { includeUnapproved: true });
  const subStats = db
    .prepare(`
      SELECT COUNT(*) AS total_subs,
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_subs,
             COALESCE(SUM(total_meals), 0) AS total_meals,
             COALESCE(SUM(total_paid_minor - deposit_minor), 0) AS sub_revenue_minor
      FROM tiffin_subscriptions
    `)
    .get() as { total_subs: number; active_subs: number; total_meals: number; sub_revenue_minor: number };

  const trialStats = db
    .prepare(`
      SELECT COUNT(*) AS total_trials,
             SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) AS converted_trials
      FROM tiffin_trial_orders
    `)
    .get() as { total_trials: number; converted_trials: number };

  const containers = (
    db.prepare(`${CONTAINER_SELECT} ORDER BY c.updated_at DESC`).all() as Array<Record<string, unknown>>
  ).map(hydrateContainer);

  const returnedContainers = containers.filter((c) =>
    ['collected', 'returned_to_provider', 'cleaning', 'ready_for_reuse', 'available'].includes(c.status)
  ).length;
  const groupsCount = (db.prepare('SELECT COUNT(*) AS cnt FROM tiffin_groups').get() as { cnt: number }).cnt;

  return {
    metrics: {
      activeProviders: allProviders.filter((p) => p.approvalStatus === 'approved').length,
      pendingApprovals: allProviders.filter((p) => p.approvalStatus === 'pending').length,
      activeSubscriptions: subStats.active_subs ?? 0,
      totalCommittedMeals: subStats.total_meals ?? 0,
      avgMealsPerSubscriber: subStats.total_subs > 0 ? Math.round(subStats.total_meals / subStats.total_subs) : 0,
      subscriptionRevenueMinor: subStats.sub_revenue_minor ?? 0,
      trialOrders: trialStats.total_trials ?? 0,
      trialConversionRatePct:
        trialStats.total_trials > 0
          ? Math.round(((trialStats.converted_trials ?? 0) / trialStats.total_trials) * 100)
          : 0,
      groupTiffins: groupsCount,
      containersTotal: containers.length,
      containersPendingReturn: containers.filter((c) => ['delivered', 'return_requested'].includes(c.status)).length,
      containerReturnRatePct:
        containers.length > 0 ? Math.round((returnedContainers / containers.length) * 100) : 0,
    },
    providers: allProviders,
    containers,
    markets: listMarkets(db),
    headline: 'From one-time orders to everyday food habits.',
    provenance: 'demo' as const,
  };
}
