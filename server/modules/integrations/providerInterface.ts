import type { MenuItem, ProviderCapabilities, Restaurant } from '../../../shared/types.js';

export interface RestaurantSearchInput {
  query?: string;
  campusId?: string;
  dietaryTag?: string;
}

export interface MenuLookupInput {
  restaurantId: string;
}

export interface PlaceOrderInput {
  bookingRef: string;
  restaurantId: string;
  items: Array<{ menuItemId: string; name: string; quantity: number; unitPriceMinor: number }>;
  totalMinor: number;
  simulateTimeout?: boolean;
}

export interface ProviderOrderResult {
  accepted: boolean;
  providerOrderId: string | null;
  isSimulated: boolean;
  status: 'simulated' | 'failed' | 'timeout' | 'unavailable';
  message: string;
}

export interface FoodCommerceProvider {
  readonly providerName: 'demo' | 'swiggy';
  getCapabilities(): ProviderCapabilities;
  searchRestaurants(input: RestaurantSearchInput): Promise<Restaurant[]>;
  getMenu(input: MenuLookupInput): Promise<MenuItem[]>;
  placeOrder(input: PlaceOrderInput): Promise<ProviderOrderResult>;
}
