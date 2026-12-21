import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type { DbInstance } from '../../db/database.js';
import { AppError } from '../../lib/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { DAYS_OF_WEEK, TIFFIN_POLICIES, type TiffinContainerStatus, type TiffinMealStatus } from '../../../shared/tiffin.js';
import {
  getProviderReviews,
  getProviderWeeklyMenu,
  getTiffinProviderById,
  listTiffinProviders,
  updateProviderCapacity,
  upsertProviderMenuSlot,
} from './tiffinProviderService.js';
import { calculateTiffinScore } from './tiffinScoringService.js';
import {
  createTiffinSubscription,
  getTiffinSubscriptionById,
  listStudentTiffinSubscriptions,
  pauseTiffinSubscription,
  quoteTiffinSubscription,
  rescheduleTiffinMeal,
  resumeTiffinSubscription,
  skipTiffinMeal,
} from './tiffinSubscriptionService.js';
import {
  createTiffinGroup,
  createTrialOrder,
  getProviderDashboardData,
  getStudentContainersAndRewards,
  getTiffinOperationsOverview,
  joinTiffinGroupByCode,
  listMarkets,
  listStudentTrials,
  listTiffinGroups,
  registerMarketWaitlist,
  setProviderApproval,
  setProviderHygieneVerification,
  submitTrialFeedback,
  transitionContainerStatus,
  transitionProviderMealStatus,
  updateMarketStatus,
} from './tiffinOperationsService.js';

function asyncRoute(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function p(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? '' : val ?? '';
}

const subInputSchema = z.object({
  providerId: z.string().min(1),
  duration: z.enum(['daily', 'weekly', 'monthly']),
  mealCombo: z.enum(['breakfast', 'lunch', 'dinner', 'breakfast_lunch', 'lunch_dinner', 'all_three']),
  dietPref: z.enum(['veg', 'non_veg', 'mixed']).default('veg'),
  hostelId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  includeReusableContainer: z.boolean().optional(),
  fromTrialId: z.string().nullable().optional(),
  groupId: z.string().nullable().optional(),
  roomOrBlock: z.string().max(80).optional(),
  deliveryWindow: z.string().max(60).optional(),
  simulatePaymentFailure: z.boolean().optional(),
});

export function createTiffinRouter(db: DbInstance): Router {
  const router = Router();

  // ---- PUBLIC DISCOVERY & PLANS ----
  router.get('/plans', (_req, res) => {
    res.json({ policies: TIFFIN_POLICIES });
  });

  router.get('/markets', (_req, res) => {
    res.json({ markets: listMarkets(db) });
  });

  router.post(
    '/markets/waitlist',
    asyncRoute((req, res) => {
      const parsed = z
        .object({ city: z.string().min(2), email: z.string().email(), campusOrArea: z.string().optional() })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid city and email.');
      res.status(201).json(registerMarketWaitlist(db, parsed.data.city, parsed.data.email, parsed.data.campusOrArea));
    })
  );

  router.get('/providers', (req, res) => {
    const providers = listTiffinProviders(db, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      hostelId: typeof req.query.hostelId === 'string' && req.query.hostelId ? req.query.hostelId : undefined,
      diet: typeof req.query.diet === 'string' && req.query.diet ? req.query.diet : undefined,
      mealType: typeof req.query.mealType === 'string' && req.query.mealType ? req.query.mealType : undefined,
      maxPriceMinor: req.query.maxPriceMinor ? Number(req.query.maxPriceMinor) : undefined,
      sortBy:
        req.query.sortBy === 'price_asc' || req.query.sortBy === 'experience'
          ? req.query.sortBy
          : 'score',
    });
    res.json({ providers, dataSource: 'demo' });
  });

  router.get(
    '/providers/:id',
    asyncRoute((req, res) => {
      const provider = getTiffinProviderById(db, p(req.params.id));
      const weeklyMenu = getProviderWeeklyMenu(db, provider.id);
      const reviews = getProviderReviews(db, provider.id);
      res.json({ provider, weeklyMenu, reviews });
    })
  );

  router.get(
    '/providers/:id/menu',
    asyncRoute((req, res) => {
      const provider = getTiffinProviderById(db, p(req.params.id));
      res.json({ providerId: provider.id, weeklyMenu: getProviderWeeklyMenu(db, provider.id) });
    })
  );

  router.get(
    '/providers/:id/score',
    asyncRoute((req, res) => {
      const id = p(req.params.id);
      getTiffinProviderById(db, id, { allowUnapproved: true });
      res.json({ providerId: id, score: calculateTiffinScore(db, id) });
    })
  );

  // ---- STUDENT SUBSCRIPTIONS ----
  router.post(
    '/subscriptions/quote',
    requireAuth,
    asyncRoute((req, res) => {
      const parsed = subInputSchema.safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid subscription quote request.');
      res.json(quoteTiffinSubscription(db, parsed.data));
    })
  );

  router.post(
    '/subscriptions',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = subInputSchema.safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid subscription checkout payload.');
      const idemKey =
        typeof req.headers['x-idempotency-key'] === 'string'
          ? req.headers['x-idempotency-key']
          : undefined;
      const result = createTiffinSubscription(db, req.authUser!, { ...parsed.data, idempotencyKey: idemKey });
      res.status(result.replayed ? 200 : 201).json(result);
    })
  );

  router.get(
    '/me/subscriptions',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      res.json({ subscriptions: listStudentTiffinSubscriptions(db, req.authUser!.studentId!) });
    })
  );

  router.get(
    '/me/subscriptions/:id',
    requireAuth,
    asyncRoute((req, res) => {
      const data = getTiffinSubscriptionById(db, p(req.params.id));
      if (req.authUser!.role === 'student' && data.subscription.studentId !== req.authUser!.studentId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own subscription.');
      }
      res.json(data);
    })
  );

  router.post(
    '/subscriptions/:id/skip',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z.object({ mealId: z.string().min(1), reason: z.string().max(200).optional() }).safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide mealId to skip.');
      res.json(skipTiffinMeal(db, req.authUser!, p(req.params.id), parsed.data.mealId, parsed.data.reason));
    })
  );

  router.post(
    '/subscriptions/:id/pause',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide valid startDate and endDate.');
      res.json(pauseTiffinSubscription(db, req.authUser!, p(req.params.id), parsed.data.startDate, parsed.data.endDate));
    })
  );

  router.post(
    '/subscriptions/:id/resume',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      res.json(resumeTiffinSubscription(db, req.authUser!, p(req.params.id)));
    })
  );

  router.post(
    '/subscriptions/:id/reschedule',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          mealId: z.string().min(1),
          targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          targetWindow: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide mealId and targetDate.');
      res.json(
        rescheduleTiffinMeal(
          db,
          req.authUser!,
          p(req.params.id),
          parsed.data.mealId,
          parsed.data.targetDate,
          parsed.data.targetWindow
        )
      );
    })
  );

  // ---- FIRST BITE TRIALS ----
  router.post(
    '/trials',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          providerId: z.string().min(1),
          mealType: z.enum(['breakfast', 'lunch', 'dinner']),
          serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          hostelId: z.string().min(1),
          deliveryWindow: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid trial order request.');
      res.status(201).json({ trial: createTrialOrder(db, req.authUser!, parsed.data) });
    })
  );

  router.get(
    '/me/trials',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      res.json({ trials: listStudentTrials(db, req.authUser!.studentId!) });
    })
  );

  router.post(
    '/trials/:id/feedback',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({ rating: z.number().int().min(1).max(5), comment: z.string().min(2).max(300) })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a rating (1-5) and short comment.');
      res.json({ trial: submitTrialFeedback(db, req.authUser!, p(req.params.id), parsed.data.rating, parsed.data.comment) });
    })
  );

  // ---- TIFFINLOOP CONTAINERS ----
  router.get(
    '/me/containers',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      res.json(getStudentContainersAndRewards(db, req.authUser!.studentId!));
    })
  );

  router.post(
    '/containers/:id/return-request',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : 'Student requested pickup/return';
      res.json({ container: transitionContainerStatus(db, req.authUser!, p(req.params.id), 'return_requested', notes) });
    })
  );

  // ---- GROUP TIFFIN ----
  router.get(
    '/groups',
    requireAuth,
    asyncRoute((_req, res) => {
      res.json({ groups: listTiffinGroups(db) });
    })
  );

  router.post(
    '/groups',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          name: z.string().min(3).max(80),
          providerId: z.string().min(1),
          hostelId: z.string().min(1),
          duration: z.enum(['daily', 'weekly', 'monthly']),
          mealCombo: z.enum(['breakfast', 'lunch', 'dinner', 'breakfast_lunch', 'lunch_dinner', 'all_three']),
          dietPref: z.enum(['veg', 'non_veg', 'mixed']).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid group tiffin details.');
      res.status(201).json({ group: createTiffinGroup(db, req.authUser!, parsed.data) });
    })
  );

  router.post(
    '/groups/join',
    requireAuth,
    requireRole('student'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({ groupCode: z.string().min(4), dietPref: z.enum(['veg', 'non_veg', 'mixed']).optional() })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid group invite code.');
      res.json({ group: joinTiffinGroupByCode(db, req.authUser!, parsed.data.groupCode, parsed.data.dietPref) });
    })
  );

  // ---- TIFFIN UNCLE PROVIDER PORTAL (strictly isolated from restaurant_partner!) ----
  const resolveTiffinProviderId = (req: Request): string => {
    const user = req.authUser!;
    if (user.role === 'tiffin_provider') {
      if (!user.tiffinProviderId) {
        throw new AppError(403, 'NO_TIFFIN_PROVIDER', 'No Tiffin Uncle profile linked to this account.');
      }
      return user.tiffinProviderId;
    }
    return typeof req.query.providerId === 'string' && req.query.providerId
      ? req.query.providerId
      : 'tp-annapurna';
  };

  router.get(
    '/provider/dashboard',
    requireAuth,
    requireRole('tiffin_provider', 'operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      res.json(getProviderDashboardData(db, resolveTiffinProviderId(req)));
    })
  );

  router.patch(
    '/provider/meals/:id/status',
    requireAuth,
    requireRole('tiffin_provider', 'operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({ status: z.enum(['preparing', 'packed', 'ready', 'dispatched', 'delivered']) })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'INVALID_STATUS', 'Invalid meal preparation status.');
      res.json(transitionProviderMealStatus(db, req.authUser!, p(req.params.id), parsed.data.status as TiffinMealStatus));
    })
  );

  router.put(
    '/provider/menu',
    requireAuth,
    requireRole('tiffin_provider', 'operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          dayOfWeek: z.enum(DAYS_OF_WEEK),
          mealType: z.enum(['breakfast', 'lunch', 'dinner']),
          dishName: z.string().min(2).max(100),
          description: z.string().max(240).default(''),
          isVeg: z.boolean().default(true),
          caloriesKcal: z.number().int().positive().nullable().optional(),
          proteinGrams: z.number().int().nonnegative().nullable().optional(),
          imageUrl: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid weekly menu item.');
      const weeklyMenu = upsertProviderMenuSlot(db, resolveTiffinProviderId(req), parsed.data);
      res.json({ weeklyMenu });
    })
  );

  router.put(
    '/provider/capacity',
    requireAuth,
    requireRole('tiffin_provider', 'operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          dailyCapacity: z.number().int().min(1).max(1000),
          breakfastCapacity: z.number().int().min(0).max(500),
          lunchCapacity: z.number().int().min(0).max(500),
          dinnerCapacity: z.number().int().min(0).max(500),
          acceptingSubscriptions: z.boolean().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid capacity values.');
      res.json({ provider: updateProviderCapacity(db, resolveTiffinProviderId(req), parsed.data) });
    })
  );

  router.patch(
    '/provider/containers/:id/status',
    requireAuth,
    requireRole('tiffin_provider', 'operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z
        .object({
          status: z.enum([
            'assigned', 'prepared', 'dispatched', 'delivered',
            'collected', 'returned_to_provider', 'cleaning', 'ready_for_reuse', 'damaged', 'lost',
          ]),
          notes: z.string().max(200).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'INVALID_STATUS', 'Invalid container status.');
      res.json({
        container: transitionContainerStatus(
          db,
          req.authUser!,
          p(req.params.id),
          parsed.data.status as TiffinContainerStatus,
          parsed.data.notes
        ),
      });
    })
  );

  // ---- OPERATIONS ADMIN TIFFIN MANAGEMENT ----
  router.get(
    '/operations/overview',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncRoute((_req, res) => {
      res.json(getTiffinOperationsOverview(db));
    })
  );

  router.post(
    '/operations/providers/:id/approve',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';
      res.json({ provider: setProviderApproval(db, req.authUser!, p(req.params.id), 'approve', notes) });
    })
  );

  router.post(
    '/operations/providers/:id/suspend',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';
      res.json({ provider: setProviderApproval(db, req.authUser!, p(req.params.id), 'suspend', notes) });
    })
  );

  router.post(
    '/operations/providers/:id/hygiene',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z.object({ verified: z.boolean(), notes: z.string().min(2).max(240) }).safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide verified flag and audit notes.');
      res.json({
        provider: setProviderHygieneVerification(db, req.authUser!, p(req.params.id), parsed.data.verified, parsed.data.notes),
      });
    })
  );

  router.patch(
    '/operations/markets/:id',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncRoute((req, res) => {
      const parsed = z.object({ status: z.enum(['active', 'pilot_waitlist', 'inactive']) }).safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid market status.');
      res.json({ markets: updateMarketStatus(db, p(req.params.id), parsed.data.status) });
    })
  );

  return router;
}
