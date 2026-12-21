import dotenv from 'dotenv';
import path from 'node:path';
import type { ProviderCapabilities } from '../../shared/types.js';

dotenv.config();

const foodProviderMode = (process.env.FOOD_PROVIDER || 'demo').toLowerCase() === 'swiggy' ? 'swiggy' : 'demo';
const swiggyMcpEnabled = process.env.SWIGGY_MCP_ENABLED === 'true';
const swiggyConfigured = Boolean(
  swiggyMcpEnabled && process.env.SWIGGY_MCP_ENDPOINT && process.env.SWIGGY_MCP_TOKEN
);

export const env = {
  appEnv: process.env.APP_ENV || process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databasePath: path.resolve(process.env.DATABASE_PATH || './data/campusbite.db'),
  authSecret: process.env.AUTH_SECRET || 'campusbite-dev-local-secret-change-in-production',
  foodProvider: foodProviderMode as 'demo' | 'swiggy',
  swiggyMcpEnabled,
  swiggyMcpEndpoint: process.env.SWIGGY_MCP_ENDPOINT || '',
  swiggyMcpToken: process.env.SWIGGY_MCP_TOKEN || '',
  paymentMode: (process.env.PAYMENT_MODE || 'demo').toLowerCase() === 'live' ? 'live' : 'demo',
  notificationMode: (process.env.NOTIFICATION_MODE || 'demo').toLowerCase(),
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  swiggyConfigured,
};

/**
 * Verified capability registry.
 * Never claim "live" for any capability without a verified official tool schema and credentials.
 */
export function getProviderCapabilities(): ProviderCapabilities {
  return {
    restaurantSearch: swiggyConfigured ? 'unavailable' : 'demo',
    menuLookup: swiggyConfigured ? 'unavailable' : 'demo',
    cart: 'demo',
    orderPlacement: 'demo',
    orderTracking: 'demo',
    futureScheduling: 'demo',
    mealPassBilling: 'demo',
    restaurantDashboard: 'demo',
    riderDispatch: 'demo',
  };
}

export function getProviderStatusSummary() {
  return {
    activeFoodProvider: 'demo' as const,
    swiggyConfigured: env.swiggyConfigured,
    swiggyIntegrationNote: env.swiggyConfigured
      ? 'Swiggy MCP env variables detected, but no verified search_menu schema/client adapter is bound in this build; falling back to DemoFoodProvider.'
      : 'No Swiggy MCP credentials or verified search_menu tool schema present in this workspace. Using DemoFoodProvider with seeded synthetic campus data.',
    paymentMode: 'demo' as const,
    notificationMode: 'demo' as const,
    capabilities: getProviderCapabilities(),
  };
}
