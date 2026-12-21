import type { McpToolDescriptor } from './types.js';

/**
 * Explicit MOCK-mode tool catalogue mirroring the documented Swiggy Food MCP capabilities.
 * Strictly synthetic data for uninterrupted local development — never returned in SWIGGY_MCP mode.
 */
export const MOCK_SWIGGY_FOOD_TOOLS: McpToolDescriptor[] = [
  {
    name: 'get_addresses',
    description: '[MOCK] List saved Swiggy delivery addresses for the signed-in user.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'search_restaurants',
    description: '[MOCK] Search open Swiggy restaurants near an addressId.',
    inputSchema: {
      type: 'object',
      required: ['addressId', 'query'],
      properties: {
        addressId: { type: 'string' },
        query: { type: 'string' },
      },
    },
  },
  {
    name: 'search_menu',
    description: '[MOCK] Search dishes/menus within a restaurant or across nearby restaurants.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        addressId: { type: 'string' },
        restaurantIdOfAddedItem: { type: 'string' },
        query: { type: 'string' },
      },
    },
  },
  {
    name: 'get_food_cart',
    description: '[MOCK] Retrieve current Swiggy Food cart.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'update_food_cart',
    description: '[MOCK] Add/update items in the Swiggy Food cart.',
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'flush_food_cart',
    description: '[MOCK] Clear current Swiggy Food cart.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'fetch_food_coupons',
    description: '[MOCK] Fetch available coupons for the current cart.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'apply_food_coupon',
    description: '[MOCK] Apply a coupon code to the current cart.',
    inputSchema: {
      type: 'object',
      required: ['couponCode'],
      properties: { couponCode: { type: 'string' } },
    },
  },
  {
    name: 'place_food_order',
    description: '[MOCK] Place the finalized food order (simulated only in MOCK mode).',
    inputSchema: { type: 'object', properties: {} },
  },
];

export const MOCK_ADDRESSES = {
  addresses: [
    {
      id: 'mock-addr-hostel-b',
      category: 'Hostel',
      addressLine: 'Hostel B, Central Block, NIT Jamshedpur (Mock Data)',
      city: 'Jamshedpur',
    },
    {
      id: 'mock-addr-hostel-a',
      category: 'Hostel',
      addressLine: 'Hostel A, Main Gate, NIT Jamshedpur (Mock Data)',
      city: 'Jamshedpur',
    },
  ],
  resolution: {
    defaultAddressId: 'mock-addr-hostel-b',
  },
};

const MOCK_RESTAURANTS = [
  {
    id: 'mock-rest-1',
    name: 'CampusSpice Kitchen (Mock)',
    availabilityStatus: 'OPEN',
    rating: 4.5,
    slaMinutes: 22,
    cuisines: ['North Indian', 'Thalis'],
    locality: 'Adityapur Market Hub',
  },
  {
    id: 'mock-rest-2',
    name: 'Bowl Republic (Mock)',
    availabilityStatus: 'OPEN',
    rating: 4.6,
    slaMinutes: 18,
    cuisines: ['Rice Bowls', 'Asian'],
    locality: 'Main Gate Plaza',
  },
  {
    id: 'mock-rest-3',
    name: 'Dakshin Express (Mock)',
    availabilityStatus: 'OPEN',
    rating: 4.4,
    slaMinutes: 16,
    cuisines: ['South Indian', 'Tiffin'],
    locality: 'Station Road Arcade',
  },
];

const MOCK_MENU_ITEMS = [
  {
    id: 'mock-item-1',
    restaurantId: 'mock-rest-1',
    restaurantName: 'CampusSpice Kitchen (Mock)',
    name: 'Homestyle Paneer Thali',
    priceMinor: 14900,
    isVeg: true,
    inStock: true,
    description: 'Shahi paneer, dal tadka, jeera rice, 3 rotis & raita.',
  },
  {
    id: 'mock-item-2',
    restaurantId: 'mock-rest-1',
    restaurantName: 'CampusSpice Kitchen (Mock)',
    name: 'Rajma Chawal Bowl',
    priceMinor: 11900,
    isVeg: true,
    inStock: true,
    description: 'Punjabi rajma served over steamed basmati rice.',
  },
  {
    id: 'mock-item-3',
    restaurantId: 'mock-rest-2',
    restaurantName: 'Bowl Republic (Mock)',
    name: 'Paneer Tikka Rice Bowl',
    priceMinor: 15900,
    isVeg: true,
    inStock: true,
    description: 'Charred paneer tikka, herbed rice & makhani drizzle.',
  },
  {
    id: 'mock-item-4',
    restaurantId: 'mock-rest-3',
    restaurantName: 'Dakshin Express (Mock)',
    name: 'Masala Dosa Box',
    priceMinor: 10900,
    isVeg: true,
    inStock: true,
    description: 'Crisp dosa with potato masala, sambar & chutneys.',
  },
];

export function executeMockFoodSearch(params: { addressId?: string; query: string }) {
  const q = params.query.trim().toLowerCase();
  const restaurants = q
    ? MOCK_RESTAURANTS.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.cuisines.some((c) => c.toLowerCase().includes(q))
      )
    : MOCK_RESTAURANTS;

  return {
    addressId: params.addressId || MOCK_ADDRESSES.resolution.defaultAddressId,
    query: params.query,
    restaurants,
    note: 'MOCK mode synthetic response. Switch SWIGGY_INTEGRATION_MODE=SWIGGY_MCP after completing OAuth login for live Swiggy data.',
  };
}

export function executeMockMenuSearch(params: {
  restaurantId?: string;
  query: string;
}) {
  const q = params.query.trim().toLowerCase();
  const items = MOCK_MENU_ITEMS.filter((item) => {
    const restMatch = !params.restaurantId || item.restaurantId === params.restaurantId;
    const queryMatch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q);
    return restMatch && queryMatch;
  });

  return {
    restaurantId: params.restaurantId ?? null,
    query: params.query,
    items,
    note: 'MOCK mode synthetic menu response. Not from live Swiggy MCP.',
  };
}
