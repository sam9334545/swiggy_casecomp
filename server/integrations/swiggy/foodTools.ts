import { AppError } from '../../lib/errors.js';
import type { McpToolDescriptor, SwiggyFoodToolAvailability } from './types.js';

function pickTool(tools: McpToolDescriptor[], candidates: string[], fallbackPattern?: RegExp): string | null {
  for (const name of candidates) {
    if (tools.some((t) => t.name === name)) return name;
  }
  if (fallbackPattern) {
    const match = tools.find((t) => fallbackPattern.test(t.name));
    if (match) return match.name;
  }
  return null;
}

/**
 * Resolves exact tool names strictly from the live `tools/list` catalogue.
 * Never invents names for undocumented tools (e.g., order tracking).
 */
export function resolveFoodTools(tools: McpToolDescriptor[]): SwiggyFoodToolAvailability {
  return {
    addresses: pickTool(tools, ['get_addresses']),
    searchRestaurants: pickTool(tools, ['search_restaurants']),
    menuSearch: pickTool(tools, ['search_menu']),
    restaurantMenu: pickTool(tools, ['get_restaurant_menu']),
    getCart: pickTool(tools, ['get_food_cart']),
    updateCart: pickTool(tools, ['update_food_cart']),
    flushCart: pickTool(tools, ['flush_food_cart']),
    fetchCoupons: pickTool(tools, ['fetch_food_coupons']),
    applyCoupon: pickTool(tools, ['apply_food_coupon']),
    placeOrder: pickTool(tools, ['place_food_order']),
    orderTracking: pickTool(
      tools,
      ['track_food_order', 'get_food_order_status', 'get_order_status', 'get_orders'],
      /track|order.*status|list.*order/i
    ),
  };
}

export function requireDiscoveredTool(
  toolName: string | null,
  capabilityLabel: string
): string {
  if (!toolName) {
    throw new AppError(
      501,
      'SWIGGY_TOOL_NOT_DISCOVERED',
      `Required Swiggy MCP tool for "${capabilityLabel}" was not returned by tools/list for this account.`,
      { nextStep: 'Inspect GET /api/integrations/swiggy/tools to review available tool names and schemas.' }
    );
  }
  return toolName;
}

export interface AddressResolutionResult {
  addresses?: Array<{ id?: string; category?: string; addressLine?: string; [k: string]: unknown }>;
  resolution?: { defaultAddressId?: string; [k: string]: unknown };
  [k: string]: unknown;
}

export function pickDefaultAddressId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as AddressResolutionResult;
  if (typeof p.resolution?.defaultAddressId === 'string' && p.resolution.defaultAddressId) {
    return p.resolution.defaultAddressId;
  }
  const firstId = p.addresses?.[0]?.id;
  return typeof firstId === 'string' && firstId ? firstId : null;
}

/**
 * Builds `search_menu` / `get_restaurant_menu` arguments matching the discovered tool's inputSchema.
 */
export function buildMenuLookupArgs(
  tool: McpToolDescriptor,
  input: { restaurantId?: string; query?: string; addressId?: string }
): Record<string, unknown> {
  const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
  const args: Record<string, unknown> = {};

  if (input.addressId && ('addressId' in props || Object.keys(props).length === 0)) {
    args.addressId = input.addressId;
  }
  if (input.restaurantId) {
    if ('restaurantIdOfAddedItem' in props) {
      args.restaurantIdOfAddedItem = input.restaurantId;
    } else if ('restaurantId' in props) {
      args.restaurantId = input.restaurantId;
    } else {
      args.restaurantIdOfAddedItem = input.restaurantId;
    }
  }
  if (input.query !== undefined) {
    if ('query' in props || tool.name === 'search_menu') {
      args.query = input.query;
    }
  }
  return args;
}
