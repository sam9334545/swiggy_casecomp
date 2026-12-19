import type { MenuItem, ProviderCapabilities, Restaurant } from '../../../../shared/types.js';
import { AppError } from '../../../lib/errors.js';
import type {
  FoodCommerceProvider,
  MenuLookupInput,
  PlaceOrderInput,
  ProviderOrderResult,
  RestaurantSearchInput,
} from '../providerInterface.js';

/**
 * Swiggy Food MCP adapter boundary.
 *
 * IMPORTANT:
 * - No verified Swiggy MCP tool schema (`search_menu`) or live credentials exist in this workspace.
 * - Per project policy, this adapter does NOT invent API URLs, headers, parameter names, or MCP responses.
 * - Future integration must bind only officially documented Swiggy Builders Club MCP tools.
 */
export class SwiggyFoodProvider implements FoodCommerceProvider {
  public readonly providerName = 'swiggy' as const;

  getCapabilities(): ProviderCapabilities {
    return {
      restaurantSearch: 'unavailable',
      menuLookup: 'unavailable',
      cart: 'unavailable',
      orderPlacement: 'unavailable',
      orderTracking: 'unavailable',
      futureScheduling: 'unavailable',
      mealPassBilling: 'unavailable',
      restaurantDashboard: 'unavailable',
      riderDispatch: 'unavailable',
    };
  }

  async searchRestaurants(_input: RestaurantSearchInput): Promise<Restaurant[]> {
    throw new AppError(
      503,
      'SWIGGY_PROVIDER_UNAVAILABLE',
      'Live Swiggy restaurant discovery is unavailable: no verified Swiggy MCP schema or credentials are configured.',
      { nextStep: 'Use the DemoFoodProvider fallback to explore seeded campus restaurants.' }
    );
  }

  async getMenu(_input: MenuLookupInput): Promise<MenuItem[]> {
    throw new AppError(
      503,
      'SWIGGY_MENU_UNAVAILABLE',
      'Live Swiggy menu lookup (`search_menu`) is unavailable in this environment.',
      { nextStep: 'Use DemoFoodProvider fallback or supply official Swiggy MCP tool bindings.' }
    );
  }

  async placeOrder(_input: PlaceOrderInput): Promise<ProviderOrderResult> {
    return {
      accepted: false,
      providerOrderId: null,
      isSimulated: false,
      status: 'unavailable',
      message: 'Live Swiggy order placement is not connected or verified in this build.',
    };
  }
}

/**
 * Normalizes untrusted external menu payloads safely (filtering duplicates / empty names).
 * Used by unit tests and future verified Swiggy MCP response binding.
 */
export function normalizeExternalMenuItems(
  restaurantId: string,
  rawItems: Array<Partial<{ id: string; name: string; description: string; priceMinor: number; category: string; isAvailable: boolean; dietaryTags: string[] }>>
): MenuItem[] {
  const seen = new Set<string>();
  const normalized: MenuItem[] = [];
  for (const item of rawItems) {
    const cleanName = (item.name ?? '').trim();
    const providerId = (item.id ?? '').trim();
    if (!cleanName || typeof item.priceMinor !== 'number' || item.priceMinor < 0) continue;
    const dedupeKey = providerId || cleanName.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    normalized.push({
      id: `ext-${restaurantId}-${dedupeKey}`,
      restaurantId,
      providerItemId: providerId || null,
      name: cleanName,
      description: (item.description ?? '').trim(),
      priceMinor: Math.round(item.priceMinor),
      currency: 'INR',
      category: (item.category ?? 'Menu').trim() || 'Menu',
      dietaryTags: Array.isArray(item.dietaryTags) ? item.dietaryTags : [],
      mealPeriodTags: ['lunch', 'dinner'],
      isAvailable: item.isAvailable ?? true,
      isPassEligible: false,
      source: 'swiggy',
    });
  }
  return normalized;
}
