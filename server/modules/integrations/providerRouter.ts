import type { DbInstance } from '../../db/database.js';
import { env } from '../../config/env.js';
import { DemoFoodProvider } from './demo/demoFoodProvider.js';
import { SwiggyFoodProvider } from './swiggy/swiggyFoodProvider.js';
import type { FoodCommerceProvider } from './providerInterface.js';

export function getFoodProvider(db: DbInstance): FoodCommerceProvider {
  // Even if FOOD_PROVIDER=swiggy is requested, without verified MCP bindings we safely
  // route read/write flows to DemoFoodProvider so the prototype remains honestly functional.
  if (env.foodProvider === 'swiggy' && env.swiggyConfigured) {
    return new DemoFoodProvider(db);
  }
  return new DemoFoodProvider(db);
}

export function getSwiggyBoundaryProvider(): SwiggyFoodProvider {
  return new SwiggyFoodProvider();
}
