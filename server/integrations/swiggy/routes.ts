import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { SwiggyIntegrationService } from './swiggyIntegration.js';

function asyncRoute(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const searchSchema = z.object({
  query: z.string().min(1).max(120),
  addressId: z.string().min(1).max(120).optional(),
});

const menuSchema = z.object({
  restaurantId: z.string().min(1).max(120).optional(),
  addressId: z.string().min(1).max(120).optional(),
  query: z.string().max(120).optional(),
}).refine((val) => Boolean(val.restaurantId || val.query), {
  message: 'Provide at least restaurantId or query to look up a menu.',
});

export function createSwiggyMcpRouter(service?: SwiggyIntegrationService): Router {
  const integration = service ?? new SwiggyIntegrationService();
  const router = Router();

  // Connection & auth status (never exposes tokens!)
  router.get(
    '/status',
    asyncRoute(async (_req, res) => {
      res.json(await integration.getStatus());
    })
  );

  // Discover available MCP tools via tools/list (or explicit mock catalogue in MOCK mode)
  router.get(
    '/tools',
    asyncRoute(async (_req, res) => {
      res.json(await integration.listTools());
    })
  );

  // Start OAuth 2.1 + PKCE authorization (calls RFC 7591 Dynamic Client Registration if needed)
  router.get(
    '/auth/start',
    asyncRoute(async (req, res) => {
      const scope = typeof req.query.scope === 'string' && req.query.scope ? req.query.scope : undefined;
      const result = await integration.oauthClient.beginAuthorization(scope);
      res.json({
        mode: integration.config.mode,
        authorizeUrl: result.authorizeUrl,
        redirectUri: result.redirectUri,
        state: result.state,
        expiresAt: result.expiresAt,
        nextStep: 'Open authorizeUrl in a browser, complete Swiggy phone + OTP login, and allow redirect to redirectUri.',
      });
    })
  );

  // OAuth redirect callback — validates PKCE state, exchanges code server-side, stores encrypted JWT
  router.get(
    '/auth/callback',
    asyncRoute(async (req, res) => {
      const errParam = typeof req.query.error === 'string' ? req.query.error : null;
      if (errParam) {
        const desc = typeof req.query.error_description === 'string' ? req.query.error_description : errParam;
        throw new AppError(401, 'OAUTH_AUTHORIZATION_DENIED', `Swiggy authorization was denied: ${desc}`);
      }
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const result = await integration.oauthClient.completeAuthorization({ code, state });
      res.json({
        ok: true,
        ...result,
        note: 'Swiggy OAuth token stored securely server-side (never exposed to browser).',
      });
    })
  );

  // Revoke & clear server-side Swiggy OAuth tokens
  router.post(
    '/auth/logout',
    asyncRoute(async (_req, res) => {
      const result = await integration.oauthClient.logout();
      res.json({ ok: true, ...result });
    })
  );

  // Convenience read route for get_addresses
  router.get(
    '/food/addresses',
    asyncRoute(async (_req, res) => {
      res.json(await integration.getAddresses());
    })
  );

  // POST /api/integrations/swiggy/food/search
  router.post(
    '/food/search',
    asyncRoute(async (req, res) => {
      const parsed = searchSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide a non-empty search query.', {
          details: parsed.error.flatten(),
        });
      }
      res.json(await integration.searchRestaurants(parsed.data));
    })
  );

  // POST /api/integrations/swiggy/food/menu
  router.post(
    '/food/menu',
    asyncRoute(async (req, res) => {
      const parsed = menuSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide at least restaurantId or query.', {
          details: parsed.error.flatten(),
        });
      }
      res.json(await integration.lookupMenu(parsed.data));
    })
  );

  // Cart routes (mapped to live discovered tools)
  router.get(
    '/food/cart',
    asyncRoute(async (req, res) => {
      const addressId =
        typeof req.query.addressId === 'string' && req.query.addressId
          ? req.query.addressId
          : undefined;
      res.json(await integration.getCart(addressId));
    })
  );

  router.post(
    '/food/cart/update',
    asyncRoute(async (req, res) => {
      const parsed = z
        .object({
          restaurantId: z.string().min(1),
          cartItems: z.array(z.record(z.unknown())).min(1),
          addressId: z.string().min(1).optional(),
          restaurantName: z.string().optional(),
          cutleryOptIn: z.boolean().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide restaurantId and cartItems array.');
      }
      res.json(await integration.updateCart(parsed.data));
    })
  );

  router.post(
    '/food/cart/flush',
    asyncRoute(async (_req, res) => {
      res.json(await integration.invokeMappedTool('flushCart', {}));
    })
  );

  // Coupons routes
  router.post(
    '/food/coupons',
    asyncRoute(async (req, res) => {
      const parsed = z
        .object({
          restaurantId: z.string().min(1),
          addressId: z.string().min(1).optional(),
          couponCode: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide restaurantId.');
      }
      res.json(await integration.fetchCoupons(parsed.data));
    })
  );

  router.post(
    '/food/coupons/apply',
    asyncRoute(async (req, res) => {
      const parsed = z
        .object({
          couponCode: z.string().min(1),
          addressId: z.string().min(1).optional(),
          cartId: z.string().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide couponCode.');
      }
      res.json(await integration.applyCoupon(parsed.data));
    })
  );

  // Orders & live tracking routes
  router.get(
    '/food/orders',
    asyncRoute(async (req, res) => {
      const addressId =
        typeof req.query.addressId === 'string' && req.query.addressId
          ? req.query.addressId
          : undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const orderCount = req.query.orderCount ? Number(req.query.orderCount) : undefined;
      res.json(await integration.getOrders({ addressId, activeOnly, orderCount }));
    })
  );

  router.get(
    '/food/orders/:orderId',
    asyncRoute(async (req, res) => {
      res.json(await integration.getOrderDetails(req.params.orderId as string));
    })
  );

  router.get(
    '/food/orders/:orderId/track',
    asyncRoute(async (req, res) => {
      res.json(await integration.invokeMappedTool('orderTracking', { orderId: req.params.orderId }));
    })
  );

  router.get(
    '/food/orders/:orderId/delivery-status',
    asyncRoute(async (req, res) => {
      res.json(await integration.getDeliveryStatus(req.params.orderId as string));
    })
  );

  // Explicitly gated order placement — never fires accidentally!
  router.post(
    '/food/order',
    asyncRoute(async (req, res) => {
      const parsed = z
        .object({
          confirmOrder: z.literal(true),
          addressId: z.string().min(1).optional(),
          paymentMethod: z.string().optional(),
          noteToRestaurant: z.string().max(240).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          'ORDER_CONFIRMATION_REQUIRED',
          'Real order placement requires explicit confirmOrder: true.',
          { nextStep: 'Review your live Swiggy cart before confirming.' }
        );
      }
      res.json(await integration.placeOrderSafely(parsed.data));
    })
  );

  return router;
}
