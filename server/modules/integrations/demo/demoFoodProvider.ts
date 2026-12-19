import type { DbInstance } from '../../../db/database.js';
import type { MealPeriod, MenuItem, ProviderCapabilities, Restaurant } from '../../../../shared/types.js';
import { shortCode } from '../../../lib/crypto.js';
import type {
  FoodCommerceProvider,
  MenuLookupInput,
  PlaceOrderInput,
  ProviderOrderResult,
  RestaurantSearchInput,
} from '../providerInterface.js';

export function mapRestaurantRow(r: Record<string, unknown>): Restaurant {
  return {
    id: String(r.id),
    provider: (r.provider === 'swiggy' ? 'swiggy' : 'demo'),
    providerRestaurantId: r.provider_restaurant_id ? String(r.provider_restaurant_id) : null,
    name: String(r.name),
    cuisine: String(r.cuisine),
    description: String(r.description),
    pickupLocation: String(r.pickup_location),
    prepTimeMinutes: Number(r.prep_time_minutes),
    rating: Number(r.rating),
    campusServiceArea: String(r.campus_service_area),
    active: Boolean(r.active),
    acceptingOrders: Boolean(r.accepting_orders),
    imageAccent: String(r.image_accent),
    dataSource: (r.data_source as Restaurant['dataSource']) ?? 'demo',
  };
}

export function mapMenuItemRow(m: Record<string, unknown>): MenuItem {
  return {
    id: String(m.id),
    restaurantId: String(m.restaurant_id),
    providerItemId: m.provider_item_id ? String(m.provider_item_id) : null,
    name: String(m.name),
    description: String(m.description),
    priceMinor: Number(m.price_minor),
    currency: String(m.currency),
    category: String(m.category),
    dietaryTags: JSON.parse(String(m.dietary_tags_json || '[]')) as string[],
    mealPeriodTags: JSON.parse(String(m.meal_period_tags_json || '["lunch","dinner"]')) as MealPeriod[],
    isAvailable: Boolean(m.is_available),
    isPassEligible: Boolean(m.is_pass_eligible),
    source: (m.source as MenuItem['source']) ?? 'demo',
  };
}

export class DemoFoodProvider implements FoodCommerceProvider {
  public readonly providerName = 'demo' as const;

  constructor(private readonly db: DbInstance) {}

  getCapabilities(): ProviderCapabilities {
    return {
      restaurantSearch: 'demo',
      menuLookup: 'demo',
      cart: 'demo',
      orderPlacement: 'demo',
      orderTracking: 'demo',
      futureScheduling: 'demo',
      mealPassBilling: 'demo',
      restaurantDashboard: 'demo',
      riderDispatch: 'demo',
    };
  }

  async searchRestaurants(input: RestaurantSearchInput): Promise<Restaurant[]> {
    const query = (input.query ?? '').trim().toLowerCase();
    const rows = this.db
      .prepare('SELECT * FROM restaurants WHERE active = 1 ORDER BY name ASC')
      .all() as Array<Record<string, unknown>>;

    let mapped = rows.map(mapRestaurantRow);
    if (query) {
      mapped = mapped.filter(
        (r) =>
          r.name.toLowerCase().includes(query) ||
          r.cuisine.toLowerCase().includes(query) ||
          r.description.toLowerCase().includes(query)
      );
    }
    return mapped;
  }

  async getMenu(input: MenuLookupInput): Promise<MenuItem[]> {
    const rows = this.db
      .prepare(
        'SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY category ASC, name ASC'
      )
      .all(input.restaurantId) as Array<Record<string, unknown>>;
    return rows.map(mapMenuItemRow);
  }

  async placeOrder(input: PlaceOrderInput): Promise<ProviderOrderResult> {
    if (input.simulateTimeout) {
      return {
        accepted: false,
        providerOrderId: null,
        isSimulated: true,
        status: 'timeout',
        message: 'Simulated provider timeout after order request. Manual retry or review required.',
      };
    }

    // Deduplicate guard / deterministic simulated reference
    return {
      accepted: true,
      providerOrderId: `DEMO-${input.bookingRef}-${shortCode('ORD')}`,
      isSimulated: true,
      status: 'simulated',
      message: 'Saved as a simulated CampusBite demo booking (no live Swiggy order placed).',
    };
  }
}
