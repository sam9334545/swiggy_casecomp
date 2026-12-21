import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { getDb, type DbInstance } from './db/database.js';
import { DEMO_ACCOUNTS, seedDatabase } from './db/seed.js';
import { env, getProviderStatusSummary } from './config/env.js';
import { AppError, isAppError } from './lib/errors.js';
import { hashPassword, newId, signSessionToken, verifyPassword } from './lib/crypto.js';
import { requireAuth, requireRole, SESSION_COOKIE_NAME } from './middleware/auth.js';
import { getFoodProvider } from './modules/integrations/providerRouter.js';
import { createSwiggyMcpRouter } from './integrations/swiggy/routes.js';
import type { SwiggyIntegrationService } from './integrations/swiggy/swiggyIntegration.js';
import { createTiffinRouter } from './modules/tiffin/routes.js';
import {
  cancelStudentBooking,
  createCampusSlotBooking,
  quoteCampusSlotBooking,
} from './modules/bookings/bookingService.js';
import {
  getMealPassById,
  getMealPassCalendar,
  listMealPassPlans,
  listStudentMealPasses,
  purchaseMealPass,
  quoteMealPass,
  rescheduleScheduledMeal,
  skipScheduledMeal,
  togglePauseMealPass,
} from './modules/meal-passes/mealPassService.js';
import { getOrderById, queryOrders } from './modules/orders/orderMapper.js';
import {
  getRestaurantDashboardOverview,
  getRestaurantMealPassDemand,
  transitionRestaurantOrder,
} from './modules/restaurant-operations/restaurantOpsService.js';
import {
  assignSimulatedRider,
  createBatch,
  getBatchById,
  getOperationsOverviewAndAnalytics,
  listBatches,
  listDeliveryPartners,
  previewCandidateBatches,
  transitionBatchStatus,
} from './modules/batching/batchingService.js';
import type { OrderStatus, StudentProfile } from '../shared/types.js';

function paramStr(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function getStudentProfile(db: DbInstance, userId: string): StudentProfile | null {
  const row = db
    .prepare(
      `SELECT s.*, c.name AS campus_name, c.timezone AS campus_timezone, h.name AS hostel_name
       FROM students s
       JOIN campuses c ON c.id = s.campus_id
       JOIN hostels h ON h.id = s.hostel_id
       WHERE s.user_id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    fullName: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone),
    campusId: String(row.campus_id),
    campusName: String(row.campus_name),
    campusTimezone: String(row.campus_timezone),
    hostelId: String(row.hostel_id),
    hostelName: String(row.hostel_name),
    dietaryPreferences: JSON.parse(String(row.dietary_preferences_json || '[]')) as string[],
    spicePreference: row.spice_preference as StudentProfile['spicePreference'],
    allergies: String(row.allergies ?? ''),
    onboardingCompleted: Boolean(row.onboarding_completed),
  };
}

export function createApp(options?: {
  db?: DbInstance;
  serveStatic?: boolean;
  swiggyIntegrationService?: SwiggyIntegrationService;
}) {
  const db = options?.db ?? getDb();
  const app = express();

  const isProd = env.appEnv === 'production';
  const cookieOpts = {
    httpOnly: true,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.allowedOrigins.length === 0) {
          callback(null, true);
          return;
        }
        callback(null, env.allowedOrigins.includes(origin));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Health & Provider Capability Status
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'campusbite-api', timestamp: new Date().toISOString() });
  });

  app.get('/api/integration/status', (_req, res) => {
    res.json(getProviderStatusSummary());
  });

  // Phase 1: Official Swiggy Food MCP Connector (MOCK | SWIGGY_MCP)
  app.use('/api/integrations/swiggy', createSwiggyMcpRouter(options?.swiggyIntegrationService));

  // Tiffin Wala Module (Providers, Tiffin Score, Subscriptions, Trials, TiffinLoop, Groups, Ops)
  app.use('/api/tiffin', createTiffinRouter(db));

  app.get('/api/auth/demo-accounts', (_req, res) => {
    res.json({
      accounts: Object.entries(DEMO_ACCOUNTS).map(([key, acc]) => ({
        key,
        email: acc.email,
        role: acc.role,
        label: acc.label,
      })),
      note: 'Demo prototype accounts only — synthetic campus data, no real student information.',
    });
  });

  // Auth Routes
  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post(
    '/api/auth/login',
    asyncHandler((req, res) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid email and password.');
      }
      const user = db
        .prepare(
          `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, u.restaurant_id,
                  s.id AS student_id, s.campus_id, s.hostel_id, tp.id AS tiffin_provider_id
           FROM users u
           LEFT JOIN students s ON s.user_id = u.id
           LEFT JOIN tiffin_providers tp ON tp.user_id = u.id
           WHERE lower(u.email) = lower(?)`
        )
        .get(parsed.data.email) as Record<string, unknown> | undefined;
      if (!user || !verifyPassword(parsed.data.password, String(user.password_hash))) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }
      const token = signSessionToken({
        sub: String(user.id),
        role: user.role as 'student' | 'restaurant_partner' | 'tiffin_provider' | 'operations_admin' | 'platform_admin',
        email: String(user.email),
      });
      res.cookie(SESSION_COOKIE_NAME, token, cookieOpts);
      res.json({
        token,
        user: {
          id: String(user.id),
          email: String(user.email),
          role: user.role,
          fullName: String(user.full_name),
          studentId: user.student_id ? String(user.student_id) : null,
          restaurantId: user.restaurant_id ? String(user.restaurant_id) : null,
          tiffinProviderId: user.tiffin_provider_id ? String(user.tiffin_provider_id) : null,
          campusId: user.campus_id ? String(user.campus_id) : null,
          hostelId: user.hostel_id ? String(user.hostel_id) : null,
        },
      });
    })
  );

  // One-click demo login (explicitly labelled demo prototype login)
  const demoLoginSchema = z.object({
    accountKey: z.enum(['student', 'student2', 'student3', 'restaurant', 'restaurant2', 'tiffin', 'operations']),
  });

  app.post(
    '/api/auth/demo-login',
    asyncHandler((req, res) => {
      const parsed = demoLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid demo account key.');
      }
      const target = DEMO_ACCOUNTS[parsed.data.accountKey];
      const user = db
        .prepare(
          `SELECT u.id, u.email, u.role, u.full_name, u.restaurant_id,
                  s.id AS student_id, s.campus_id, s.hostel_id, tp.id AS tiffin_provider_id
           FROM users u
           LEFT JOIN students s ON s.user_id = u.id
           LEFT JOIN tiffin_providers tp ON tp.user_id = u.id
           WHERE lower(u.email) = lower(?)`
        )
        .get(target.email) as Record<string, unknown> | undefined;
      if (!user) {
        throw new AppError(404, 'DEMO_ACCOUNT_MISSING', 'Demo account not found. Run db seed.');
      }
      const token = signSessionToken({
        sub: String(user.id),
        role: user.role as 'student' | 'restaurant_partner' | 'tiffin_provider' | 'operations_admin' | 'platform_admin',
        email: String(user.email),
      });
      res.cookie(SESSION_COOKIE_NAME, token, cookieOpts);
      res.json({
        token,
        isDemoLogin: true,
        user: {
          id: String(user.id),
          email: String(user.email),
          role: user.role,
          fullName: String(user.full_name),
          studentId: user.student_id ? String(user.student_id) : null,
          restaurantId: user.restaurant_id ? String(user.restaurant_id) : null,
          tiffinProviderId: user.tiffin_provider_id ? String(user.tiffin_provider_id) : null,
          campusId: user.campus_id ? String(user.campus_id) : null,
          hostelId: user.hostel_id ? String(user.hostel_id) : null,
        },
      });
    })
  );

  // Student Registration
  const registerSchema = z.object({
    fullName: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(6),
    phone: z.string().max(24).optional(),
    campusId: z.string().min(1),
    hostelId: z.string().min(1),
    dietaryPreferences: z.array(z.string()).optional(),
  });

  app.post(
    '/api/auth/register',
    asyncHandler((req, res) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Please complete all required registration fields.', {
          details: parsed.error.flatten(),
        });
      }
      const exists = db
        .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
        .get(parsed.data.email);
      if (exists) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }
      const hostel = db
        .prepare('SELECT id, campus_id FROM hostels WHERE id = ? AND campus_id = ?')
        .get(parsed.data.hostelId, parsed.data.campusId);
      if (!hostel) {
        throw new AppError(400, 'INVALID_HOSTEL', 'Selected hostel does not belong to that campus.');
      }
      const nowIso = new Date().toISOString();
      const userId = newId('user');
      const studentId = newId('stu');
      db.prepare(`
        INSERT INTO users (id, email, password_hash, role, full_name, restaurant_id, created_at, updated_at)
        VALUES (?, ?, ?, 'student', ?, NULL, ?, ?)
      `).run(userId, parsed.data.email.toLowerCase(), hashPassword(parsed.data.password), parsed.data.fullName.trim(), nowIso, nowIso);
      db.prepare(`
        INSERT INTO students (
          id, user_id, full_name, email, phone, campus_id, hostel_id,
          dietary_preferences_json, spice_preference, allergies, onboarding_completed, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'medium', '', 1, ?, ?)
      `).run(
        studentId,
        userId,
        parsed.data.fullName.trim(),
        parsed.data.email.toLowerCase(),
        parsed.data.phone ?? '',
        parsed.data.campusId,
        parsed.data.hostelId,
        JSON.stringify(parsed.data.dietaryPreferences ?? ['veg']),
        nowIso,
        nowIso
      );
      const token = signSessionToken({ sub: userId, role: 'student', email: parsed.data.email.toLowerCase() });
      res.cookie(SESSION_COOKIE_NAME, token, cookieOpts);
      res.status(201).json({
        token,
        user: {
          id: userId,
          email: parsed.data.email.toLowerCase(),
          role: 'student',
          fullName: parsed.data.fullName.trim(),
          studentId,
          restaurantId: null,
          campusId: parsed.data.campusId,
          hostelId: parsed.data.hostelId,
        },
      });
    })
  );

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: cookieOpts.sameSite,
      secure: cookieOpts.secure,
    });
    res.json({ ok: true });
  });

  // Current user profile
  app.get(
    '/api/me',
    requireAuth,
    asyncHandler((req, res) => {
      const user = req.authUser!;
      const profile = user.role === 'student' ? getStudentProfile(db, user.id) : null;
      const notifications = db
        .prepare(
          'SELECT id, user_id, title, message, category, is_simulated, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
        )
        .all(user.id) as Array<Record<string, unknown>>;
      res.json({
        user,
        studentProfile: profile,
        notifications: notifications.map((n) => ({
          id: String(n.id),
          userId: String(n.user_id),
          title: String(n.title),
          message: String(n.message),
          category: n.category,
          isSimulated: Boolean(n.is_simulated),
          readAt: n.read_at ? String(n.read_at) : null,
          createdAt: String(n.created_at),
        })),
      });
    })
  );

  const updateMeSchema = z.object({
    fullName: z.string().min(2).max(80).optional(),
    phone: z.string().max(24).optional(),
    hostelId: z.string().min(1).optional(),
    dietaryPreferences: z.array(z.string()).optional(),
    spicePreference: z.enum(['mild', 'medium', 'spicy']).optional(),
    allergies: z.string().max(200).optional(),
  });

  app.patch(
    '/api/me',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const parsed = updateMeSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid profile update payload.');
      }
      const user = req.authUser!;
      const current = getStudentProfile(db, user.id);
      if (!current) throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student profile not found.');

      const nextHostelId = parsed.data.hostelId ?? current.hostelId;
      const hostel = db
        .prepare('SELECT id FROM hostels WHERE id = ? AND campus_id = ?')
        .get(nextHostelId, current.campusId);
      if (!hostel) {
        throw new AppError(400, 'INVALID_HOSTEL', 'Hostel not found on your campus.');
      }

      const nowIso = new Date().toISOString();
      const nextName = parsed.data.fullName?.trim() || current.fullName;
      db.prepare(`
        UPDATE students
        SET full_name = ?, phone = ?, hostel_id = ?, dietary_preferences_json = ?,
            spice_preference = ?, allergies = ?, onboarding_completed = 1, updated_at = ?
        WHERE id = ?
      `).run(
        nextName,
        parsed.data.phone ?? current.phone,
        nextHostelId,
        JSON.stringify(parsed.data.dietaryPreferences ?? current.dietaryPreferences),
        parsed.data.spicePreference ?? current.spicePreference,
        parsed.data.allergies ?? current.allergies,
        nowIso,
        current.id
      );
      db.prepare('UPDATE users SET full_name = ?, updated_at = ? WHERE id = ?').run(
        nextName,
        nowIso,
        user.id
      );

      res.json({ studentProfile: getStudentProfile(db, user.id) });
    })
  );

  // Campuses & Hostels
  app.get('/api/campuses', (_req, res) => {
    const rows = db
      .prepare('SELECT id, name, short_name, city, timezone, active FROM campuses WHERE active = 1')
      .all() as Array<Record<string, unknown>>;
    res.json({
      campuses: rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        shortName: String(r.short_name),
        city: String(r.city),
        timezone: String(r.timezone),
        active: Boolean(r.active),
      })),
    });
  });

  app.get('/api/campuses/:id/delivery-points', (req, res) => {
    const rows = db
      .prepare(
        'SELECT id, campus_id, name, code, address, delivery_instructions, active FROM hostels WHERE campus_id = ? AND active = 1 ORDER BY code ASC'
      )
      .all(req.params.id) as Array<Record<string, unknown>>;
    res.json({
      deliveryPoints: rows.map((r) => ({
        id: String(r.id),
        campusId: String(r.campus_id),
        name: String(r.name),
        code: String(r.code),
        address: String(r.address),
        deliveryInstructions: String(r.delivery_instructions),
        active: Boolean(r.active),
      })),
    });
  });

  // Discovery (via Provider Adapter Boundary)
  app.get(
    '/api/restaurants',
    asyncHandler(async (req, res) => {
      const provider = getFoodProvider(db);
      const query = typeof req.query.q === 'string' ? req.query.q : undefined;
      const restaurants = await provider.searchRestaurants({ query });
      res.json({
        provider: provider.providerName,
        dataSourceLabel: 'Demo restaurant data',
        restaurants,
      });
    })
  );

  app.get(
    '/api/restaurants/:id/menu',
    asyncHandler(async (req, res) => {
      const provider = getFoodProvider(db);
      const restRow = db
        .prepare('SELECT * FROM restaurants WHERE id = ?')
        .get(paramStr(req.params.id)) as Record<string, unknown> | undefined;
      if (!restRow) {
        throw new AppError(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found.');
      }
      const items = await provider.getMenu({ restaurantId: paramStr(req.params.id) });
      res.json({
        provider: provider.providerName,
        dataSourceLabel: 'Demo menu data',
        restaurant: {
          id: String(restRow.id),
          name: String(restRow.name),
          cuisine: String(restRow.cuisine),
          description: String(restRow.description),
          pickupLocation: String(restRow.pickup_location),
          prepTimeMinutes: Number(restRow.prep_time_minutes),
          rating: Number(restRow.rating),
          acceptingOrders: Boolean(restRow.accepting_orders),
          imageAccent: String(restRow.image_accent),
          dataSource: String(restRow.data_source),
        },
        items,
      });
    })
  );

  // Delivery Slots
  app.get('/api/delivery-slots', (req, res) => {
    const hostelId = typeof req.query.hostelId === 'string' ? req.query.hostelId : undefined;
    const serviceDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const mealPeriod = typeof req.query.period === 'string' ? req.query.period : undefined;

    const where: string[] = [];
    const params: string[] = [];
    if (hostelId) {
      where.push('ds.hostel_id = ?');
      params.push(hostelId);
    }
    if (serviceDate) {
      where.push('ds.service_date = ?');
      params.push(serviceDate);
    }
    if (mealPeriod && ['lunch', 'dinner'].includes(mealPeriod)) {
      where.push('ds.meal_period = ?');
      params.push(mealPeriod);
    }

    const rows = db
      .prepare(
        `SELECT ds.*, h.name AS hostel_name
         FROM delivery_slots ds
         JOIN hostels h ON h.id = ds.hostel_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY ds.service_date ASC, ds.start_at ASC, h.code ASC
         LIMIT 200`
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      slots: rows.map((s) => ({
        id: String(s.id),
        campusId: String(s.campus_id),
        hostelId: String(s.hostel_id),
        hostelName: String(s.hostel_name),
        serviceDate: String(s.service_date),
        mealPeriod: s.meal_period,
        label: String(s.label),
        startAt: String(s.start_at),
        endAt: String(s.end_at),
        capacity: Number(s.capacity),
        reservedCount: Number(s.reserved_count),
        remainingCapacity: Math.max(0, Number(s.capacity) - Number(s.reserved_count)),
        status: String(s.status),
        provenance: String(s.provenance),
      })),
    });
  });

  // CampusSlot APIs
  const quoteSchema = z.object({
    restaurantId: z.string().min(1),
    hostelId: z.string().min(1),
    deliverySlotId: z.string().min(1),
    items: z
      .array(z.object({ menuItemId: z.string().min(1), quantity: z.number().int().min(1).max(20) }))
      .min(1),
  });

  app.post(
    '/api/campus-slots/quote',
    requireAuth,
    asyncHandler((req, res) => {
      const parsed = quoteSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid cart quote request.', {
          details: parsed.error.flatten(),
        });
      }
      res.json(quoteCampusSlotBooking(db, parsed.data));
    })
  );

  const createBookingSchema = quoteSchema.extend({
    specialInstructions: z.string().max(300).optional(),
    idempotencyKey: z.string().max(120).optional(),
    simulatePaymentFailure: z.boolean().optional(),
    simulateProviderTimeout: z.boolean().optional(),
  });

  app.post(
    '/api/campus-slots/bookings',
    requireAuth,
    requireRole('student'),
    asyncHandler(async (req, res) => {
      const parsed = createBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid CampusSlot booking payload.', {
          details: parsed.error.flatten(),
        });
      }
      const idempotencyKey =
        parsed.data.idempotencyKey ||
        (typeof req.headers['x-idempotency-key'] === 'string'
          ? req.headers['x-idempotency-key']
          : undefined);

      const result = await createCampusSlotBooking(db, req.authUser!, {
        ...parsed.data,
        idempotencyKey,
      });
      res.status(result.replayed ? 200 : 201).json(result);
    })
  );

  app.get(
    '/api/me/bookings',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const orders = queryOrders(db, { studentId: req.authUser!.studentId! });
      res.json({ bookings: orders });
    })
  );

  app.get(
    '/api/bookings/:id',
    requireAuth,
    asyncHandler((req, res) => {
      const order = getOrderById(db, paramStr(req.params.id), true);
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking not found.');
      const user = req.authUser!;
      if (user.role === 'student' && order.studentId !== user.studentId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own bookings.');
      }
      if (user.role === 'restaurant_partner' && order.restaurantId !== user.restaurantId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view orders for your restaurant.');
      }
      res.json({ booking: order });
    })
  );

  app.post(
    '/api/bookings/:id/cancel',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const order = cancelStudentBooking(db, req.authUser!, paramStr(req.params.id), reason);
      res.json({ booking: order });
    })
  );

  // Meal Pass APIs
  app.get('/api/meal-passes/plans', (_req, res) => {
    res.json({ plans: listMealPassPlans(), paymentMode: 'demo' });
  });

  const mealPassQuoteSchema = z.object({
    planDays: z.union([z.literal(5), z.literal(7)]),
    mealSelection: z.enum(['lunch', 'dinner', 'both']),
    restaurantId: z.string().min(1),
    hostelId: z.string().min(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    lunchMenuItemId: z.string().nullable().optional(),
    dinnerMenuItemId: z.string().nullable().optional(),
    preferredLunchWindow: z.string().nullable().optional(),
    preferredDinnerWindow: z.string().nullable().optional(),
  });

  app.post(
    '/api/meal-passes/quote',
    requireAuth,
    asyncHandler((req, res) => {
      const parsed = mealPassQuoteSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid meal pass quote request.', {
          details: parsed.error.flatten(),
        });
      }
      res.json(quoteMealPass(db, parsed.data));
    })
  );

  app.post(
    '/api/meal-passes',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const parsed = mealPassQuoteSchema
        .extend({
          idempotencyKey: z.string().max(120).optional(),
          simulatePaymentFailure: z.boolean().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid meal pass purchase payload.', {
          details: parsed.error.flatten(),
        });
      }
      const idempotencyKey =
        parsed.data.idempotencyKey ||
        (typeof req.headers['x-idempotency-key'] === 'string'
          ? req.headers['x-idempotency-key']
          : undefined);
      const result = purchaseMealPass(db, req.authUser!, { ...parsed.data, idempotencyKey });
      res.status(result.replayed ? 200 : 201).json(result);
    })
  );

  app.get(
    '/api/me/meal-passes',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const passes = listStudentMealPasses(db, req.authUser!.studentId!);
      res.json({ mealPasses: passes });
    })
  );

  app.get(
    '/api/meal-passes/:id',
    requireAuth,
    asyncHandler((req, res) => {
      const pass = getMealPassById(db, paramStr(req.params.id));
      if (!pass) throw new AppError(404, 'PASS_NOT_FOUND', 'Meal pass not found.');
      const user = req.authUser!;
      if (user.role === 'student' && pass.studentId !== user.studentId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own meal pass.');
      }
      res.json({ mealPass: pass, scheduledMeals: getMealPassCalendar(db, pass.id) });
    })
  );

  app.get(
    '/api/meal-passes/:id/calendar',
    requireAuth,
    asyncHandler((req, res) => {
      const pass = getMealPassById(db, paramStr(req.params.id));
      if (!pass) throw new AppError(404, 'PASS_NOT_FOUND', 'Meal pass not found.');
      const user = req.authUser!;
      if (user.role === 'student' && pass.studentId !== user.studentId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own meal calendar.');
      }
      res.json({ mealPass: pass, scheduledMeals: getMealPassCalendar(db, pass.id) });
    })
  );

  app.post(
    '/api/scheduled-meals/:id/skip',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const idempotencyKey =
        typeof req.headers['x-idempotency-key'] === 'string'
          ? req.headers['x-idempotency-key']
          : typeof req.body?.idempotencyKey === 'string'
          ? req.body.idempotencyKey
          : undefined;
      const result = skipScheduledMeal(db, req.authUser!, paramStr(req.params.id), reason, idempotencyKey);
      res.json(result);
    })
  );

  app.post(
    '/api/scheduled-meals/:id/reschedule',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const parsed = z.object({ targetSlotId: z.string().min(1) }).safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Choose a target delivery slot to reschedule.');
      }
      const result = rescheduleScheduledMeal(
        db,
        req.authUser!,
        paramStr(req.params.id),
        parsed.data.targetSlotId
      );
      res.json(result);
    })
  );

  app.post(
    '/api/meal-passes/:id/pause',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const action = req.body?.action === 'resume' ? 'resume' : 'pause';
      res.json({ mealPass: togglePauseMealPass(db, req.authUser!, paramStr(req.params.id), action) });
    })
  );

  // Payment history for student
  app.get(
    '/api/me/payments',
    requireAuth,
    requireRole('student'),
    asyncHandler((req, res) => {
      const rows = db
        .prepare(
          `SELECT * FROM payments WHERE student_id = ? ORDER BY created_at DESC LIMIT 50`
        )
        .all(req.authUser!.studentId!) as Array<Record<string, unknown>>;
      res.json({
        payments: rows.map((p) => ({
          id: String(p.id),
          studentId: String(p.student_id),
          orderId: p.order_id ? String(p.order_id) : null,
          mealPassId: p.meal_pass_id ? String(p.meal_pass_id) : null,
          provider: String(p.provider),
          providerPaymentId: p.provider_payment_id ? String(p.provider_payment_id) : null,
          amountMinor: Number(p.amount_minor),
          currency: String(p.currency),
          status: String(p.status),
          isSimulated: Boolean(p.is_simulated),
          failureReason: p.failure_reason ? String(p.failure_reason) : null,
          createdAt: String(p.created_at),
        })),
      });
    })
  );

  // Restaurant Partner Dashboard APIs (Strictly ownership-checked!)
  const resolvePartnerRestaurantId = (req: Request): string => {
    const user = req.authUser!;
    if (user.role === 'restaurant_partner') {
      if (!user.restaurantId) {
        throw new AppError(403, 'NO_RESTAURANT_ASSIGNED', 'No restaurant assigned to this partner account.');
      }
      if (typeof req.query.restaurantId === 'string' && req.query.restaurantId !== user.restaurantId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only access your assigned restaurant.');
      }
      return user.restaurantId;
    }
    return typeof req.query.restaurantId === 'string'
      ? req.query.restaurantId
      : 'rest-campus-spice';
  };

  app.get(
    '/api/restaurant/dashboard',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const restaurantId = resolvePartnerRestaurantId(req);
      res.json(getRestaurantDashboardOverview(db, restaurantId));
    })
  );

  app.get(
    '/api/restaurant/orders',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const restaurantId = resolvePartnerRestaurantId(req);
      const orders = queryOrders(db, {
        restaurantId,
        hostelId: typeof req.query.hostelId === 'string' && req.query.hostelId ? req.query.hostelId : undefined,
        deliverySlotId: typeof req.query.slotId === 'string' && req.query.slotId ? req.query.slotId : undefined,
        serviceDate: typeof req.query.date === 'string' && req.query.date ? req.query.date : undefined,
        status: typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined,
        itemQuery: typeof req.query.q === 'string' ? req.query.q : undefined,
      });
      res.json({ orders, restaurantId });
    })
  );

  app.get(
    '/api/restaurant/demand',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const restaurantId = resolvePartnerRestaurantId(req);
      const overview = getRestaurantDashboardOverview(db, restaurantId);
      res.json({
        restaurant: overview.restaurant,
        demandBySlotAndHostel: overview.demandBySlotAndHostel,
        menuItemQuantities: overview.menuItemQuantities,
        forecastMethodology: overview.forecastMethodology,
        dataProvenance: overview.dataProvenance,
      });
    })
  );

  app.get(
    '/api/restaurant/meal-pass-demand',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const restaurantId = resolvePartnerRestaurantId(req);
      res.json(getRestaurantMealPassDemand(db, restaurantId));
    })
  );

  app.post(
    '/api/restaurant/orders/:id/accept',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const order = transitionRestaurantOrder(db, req.authUser!, paramStr(req.params.id), 'accepted', 'Accepted by restaurant');
      res.json({ order });
    })
  );

  app.post(
    '/api/restaurant/orders/:id/reject',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const parsed = z.object({ reason: z.string().min(3).max(240) }).safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'REASON_REQUIRED', 'Please enter a rejection reason (at least 3 characters).');
      }
      const order = transitionRestaurantOrder(db, req.authUser!, paramStr(req.params.id), 'rejected', parsed.data.reason);
      res.json({ order });
    })
  );

  app.post(
    '/api/restaurant/orders/:id/status',
    requireAuth,
    requireRole('restaurant_partner', 'operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const parsed = z
        .object({
          status: z.enum(['preparing', 'ready_for_pickup']),
          reason: z.string().max(240).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'INVALID_STATUS', 'Allowed restaurant statuses: preparing or ready_for_pickup.');
      }
      const order = transitionRestaurantOrder(
        db,
        req.authUser!,
        paramStr(req.params.id),
        parsed.data.status as OrderStatus,
        parsed.data.reason
      );
      res.json({ order });
    })
  );

  // Operations Dashboard APIs (Strictly RBAC protected!)
  app.get(
    '/api/operations/overview',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((_req, res) => {
      res.json({
        ...getOperationsOverviewAndAnalytics(db),
        disclaimer:
          'CampusBite prototype operations view — simulated dispatch; not connected to Swiggy internal systems.',
      });
    })
  );

  app.get(
    '/api/operations/orders',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const orders = queryOrders(db, {
        restaurantId: typeof req.query.restaurantId === 'string' && req.query.restaurantId ? req.query.restaurantId : undefined,
        hostelId: typeof req.query.hostelId === 'string' && req.query.hostelId ? req.query.hostelId : undefined,
        deliverySlotId: typeof req.query.slotId === 'string' && req.query.slotId ? req.query.slotId : undefined,
        serviceDate: typeof req.query.date === 'string' && req.query.date ? req.query.date : undefined,
        status: typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined,
      });
      res.json({ orders });
    })
  );

  app.get(
    '/api/operations/demand',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const stats = getOperationsOverviewAndAnalytics(db);
      const orders = queryOrders(db, {
        restaurantId: typeof req.query.restaurantId === 'string' && req.query.restaurantId ? req.query.restaurantId : undefined,
        hostelId: typeof req.query.hostelId === 'string' && req.query.hostelId ? req.query.hostelId : undefined,
        deliverySlotId: typeof req.query.slotId === 'string' && req.query.slotId ? req.query.slotId : undefined,
        serviceDate: typeof req.query.date === 'string' && req.query.date ? req.query.date : undefined,
        status: typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined,
      });
      res.json({
        demandByHostel: stats.demandByHostel,
        demandByWindow: stats.demandByWindow,
        filteredOrders: orders,
      });
    })
  );

  app.get(
    '/api/operations/delivery-partners',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((_req, res) => {
      res.json({ deliveryPartners: listDeliveryPartners(db) });
    })
  );

  app.get(
    '/api/operations/batches',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((_req, res) => {
      res.json({ batches: listBatches(db) });
    })
  );

  app.get(
    '/api/operations/batches/:id',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const batch = getBatchById(db, paramStr(req.params.id));
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');
      res.json({ batch });
    })
  );

  app.post(
    '/api/operations/batches/preview',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const filter = {
        restaurantId: typeof req.body?.restaurantId === 'string' && req.body.restaurantId ? req.body.restaurantId : undefined,
        hostelId: typeof req.body?.hostelId === 'string' && req.body.hostelId ? req.body.hostelId : undefined,
        deliverySlotId: typeof req.body?.deliverySlotId === 'string' && req.body.deliverySlotId ? req.body.deliverySlotId : undefined,
        serviceDate: typeof req.body?.serviceDate === 'string' && req.body.serviceDate ? req.body.serviceDate : undefined,
      };
      res.json(previewCandidateBatches(db, filter));
    })
  );

  app.post(
    '/api/operations/batches',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const parsed = z
        .object({
          restaurantId: z.string().min(1),
          hostelId: z.string().min(1),
          deliverySlotId: z.string().min(1),
          orderIds: z.array(z.string().min(1)).min(1),
          notes: z.string().max(300).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid batch creation request.');
      }
      const batch = createBatch(db, req.authUser!, parsed.data);
      res.status(201).json({ batch });
    })
  );

  app.post(
    '/api/operations/batches/:id/assign',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const parsed = z.object({ deliveryPartnerId: z.string().min(1) }).safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Select a simulated delivery partner.');
      }
      const batch = assignSimulatedRider(db, req.authUser!, paramStr(req.params.id), parsed.data.deliveryPartnerId);
      res.json({ batch });
    })
  );

  app.post(
    '/api/operations/batches/:id/status',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((req, res) => {
      const parsed = z
        .object({
          status: z.enum(['pickup_pending', 'picked_up', 'in_transit', 'delivered', 'cancelled']),
          reason: z.string().max(240).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'INVALID_STATUS', 'Invalid batch status.');
      }
      const batch = transitionBatchStatus(
        db,
        req.authUser!,
        paramStr(req.params.id),
        parsed.data.status,
        parsed.data.reason
      );
      res.json({ batch });
    })
  );

  app.get(
    '/api/operations/analytics',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((_req, res) => {
      res.json(getOperationsOverviewAndAnalytics(db));
    })
  );

  // Admin demo reset helper (only available in non-production OR for operations_admin)
  app.post(
    '/api/demo/reset',
    requireAuth,
    requireRole('operations_admin', 'platform_admin'),
    asyncHandler((_req, res) => {
      const result = seedDatabase(db, { reset: true });
      res.json({ ok: true, message: 'Demo database reset to fresh synthetic seed.', ...result });
    })
  );

  // Production static asset serving (when built)
  if (options?.serveStatic !== false) {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({
          service: 'campusbite-api',
          status: 'ok',
          health: '/api/health',
        });
      });
    }
  }

  // Centralized Error Handler (never leaks stack traces or secrets)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (isAppError(err)) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          nextStep: err.nextStep,
          details: err.details,
        },
      });
      return;
    }
    console.error('[api-error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong while processing your request.',
        nextStep: 'Please try again in a moment.',
      },
    });
  });

  return app;
}
