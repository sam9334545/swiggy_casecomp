import { AppError } from '../../lib/errors.js';
import { loadSwiggyMcpConfig } from './config.js';
import { SwiggyTokenStore } from './tokenStore.js';
import { SwiggyOAuthClient } from './oauth.js';
import { SwiggyFoodMcpClient, type McpClientAdapter } from './mcpClient.js';
import {
  buildMenuLookupArgs,
  pickDefaultAddressId,
  requireDiscoveredTool,
  resolveFoodTools,
} from './foodTools.js';
import {
  executeMockFoodSearch,
  executeMockMenuSearch,
  MOCK_ADDRESSES,
  MOCK_SWIGGY_FOOD_TOOLS,
} from './mockFoodTools.js';
import type {
  McpToolDescriptor,
  SwiggyFoodToolAvailability,
  SwiggyIntegrationStatus,
  SwiggyMcpConfig,
  SwiggyToolCallEnvelope,
} from './types.js';

/**
 * Facade coordinating MOCK vs SWIGGY_MCP modes.
 * CRITICAL RULE: Never silently fall back to mock data when SWIGGY_MCP mode fails.
 */
export class SwiggyIntegrationService {
  public readonly config: SwiggyMcpConfig;
  public readonly tokenStore: SwiggyTokenStore;
  public readonly oauthClient: SwiggyOAuthClient;
  private readonly mcpClient: McpClientAdapter;

  constructor(options?: {
    config?: SwiggyMcpConfig;
    encryptionSecret?: string;
    tokenStore?: SwiggyTokenStore;
    oauthClient?: SwiggyOAuthClient;
    mcpClient?: McpClientAdapter;
  }) {
    this.config = options?.config ?? loadSwiggyMcpConfig();
    const secret =
      options?.encryptionSecret ||
      process.env.AUTH_SECRET ||
      'campusbite-dev-local-secret-change-in-production';
    this.tokenStore = options?.tokenStore ?? new SwiggyTokenStore(this.config, secret);
    this.oauthClient = options?.oauthClient ?? new SwiggyOAuthClient(this.config, this.tokenStore);
    this.mcpClient =
      options?.mcpClient ?? new SwiggyFoodMcpClient(this.config, this.tokenStore, this.oauthClient);
  }

  async getStatus(): Promise<SwiggyIntegrationStatus> {
    const checkedAt = new Date().toISOString();
    const client = this.tokenStore.getClient();
    const tokenInfo = this.tokenStore.getActiveAccessToken();

    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        live: false,
        endpoint: this.config.foodEndpoint,
        oauthBaseUrl: this.config.baseUrl,
        redirectUri: this.config.oauthRedirectUri,
        clientRegistered: Boolean(client),
        authenticated: Boolean(tokenInfo.token && !tokenInfo.expired),
        tokenSource: tokenInfo.source,
        tokenExpiresAt: tokenInfo.expiresAt,
        tokenExpired: tokenInfo.expired,
        connectionState: 'mock_ready',
        lastCheckedAt: checkedAt,
        discoveredToolCount: MOCK_SWIGGY_FOOD_TOOLS.length,
        notes:
          'Running in MOCK mode with synthetic food tool responses. Set SWIGGY_INTEGRATION_MODE=SWIGGY_MCP and complete OAuth login to call https://mcp.swiggy.com/food.',
      };
    }

    if (!tokenInfo.token || tokenInfo.expired) {
      return {
        mode: 'SWIGGY_MCP',
        live: false,
        endpoint: this.config.foodEndpoint,
        oauthBaseUrl: this.config.baseUrl,
        redirectUri: this.config.oauthRedirectUri,
        clientRegistered: Boolean(client),
        authenticated: false,
        tokenSource: tokenInfo.source,
        tokenExpiresAt: tokenInfo.expiresAt,
        tokenExpired: tokenInfo.expired,
        connectionState: 'unauthenticated',
        lastCheckedAt: checkedAt,
        discoveredToolCount: 0,
        notes:
          'SWIGGY_MCP mode active, but no valid OAuth session token is stored. No mock data will be substituted.',
        error: {
          code: tokenInfo.expired ? 'SWIGGY_MCP_TOKEN_EXPIRED' : 'SWIGGY_MCP_UNAUTHENTICATED',
          message: tokenInfo.expired
            ? 'Swiggy OAuth token expired. Re-authenticate via /api/integrations/swiggy/auth/start.'
            : 'Authenticate via /api/integrations/swiggy/auth/start to connect Swiggy Food MCP.',
        },
      };
    }

    try {
      const health = await this.mcpClient.healthCheck();
      return {
        mode: 'SWIGGY_MCP',
        live: true,
        endpoint: this.config.foodEndpoint,
        oauthBaseUrl: this.config.baseUrl,
        redirectUri: this.config.oauthRedirectUri,
        clientRegistered: Boolean(client),
        authenticated: true,
        tokenSource: tokenInfo.source,
        tokenExpiresAt: tokenInfo.expiresAt,
        tokenExpired: false,
        connectionState: 'connected',
        lastCheckedAt: checkedAt,
        discoveredToolCount: health.toolCount,
        notes: `Connected to ${this.config.foodEndpoint} (${health.toolCount} tools discovered).`,
      };
    } catch (err) {
      const appErr = err instanceof AppError ? err : null;
      return {
        mode: 'SWIGGY_MCP',
        live: false,
        endpoint: this.config.foodEndpoint,
        oauthBaseUrl: this.config.baseUrl,
        redirectUri: this.config.oauthRedirectUri,
        clientRegistered: Boolean(client),
        authenticated: true,
        tokenSource: tokenInfo.source,
        tokenExpiresAt: tokenInfo.expiresAt,
        tokenExpired: false,
        connectionState:
          appErr?.code === 'SWIGGY_MCP_TIMEOUT' || appErr?.code === 'SWIGGY_OAUTH_UNREACHABLE'
            ? 'unreachable'
            : 'error',
        lastCheckedAt: checkedAt,
        discoveredToolCount: 0,
        notes: 'Failed connecting to live Swiggy Food MCP. Mock fallback is intentionally disabled in SWIGGY_MCP mode.',
        error: {
          code: appErr?.code ?? 'SWIGGY_MCP_ERROR',
          message: appErr?.message ?? (err instanceof Error ? err.message : 'Unknown error'),
        },
      };
    }
  }

  async listTools(): Promise<{
    mode: SwiggyMcpConfig['mode'];
    source: 'swiggy_mcp' | 'mock';
    live: boolean;
    tools: McpToolDescriptor[];
    mappedCapabilities: SwiggyFoodToolAvailability;
  }> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        tools: MOCK_SWIGGY_FOOD_TOOLS,
        mappedCapabilities: resolveFoodTools(MOCK_SWIGGY_FOOD_TOOLS),
      };
    }

    const tools = await this.mcpClient.listTools();
    return {
      mode: 'SWIGGY_MCP',
      source: 'swiggy_mcp',
      live: true,
      tools,
      mappedCapabilities: resolveFoodTools(tools),
    };
  }

  async getAddresses(): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'get_addresses',
        data: MOCK_ADDRESSES,
      };
    }

    const { tools, mappedCapabilities } = await this.listTools();
    const toolName = requireDiscoveredTool(mappedCapabilities.addresses, 'get_addresses');
    void tools;
    const data = await this.mcpClient.callTool(toolName, {});
    return {
      mode: 'SWIGGY_MCP',
      source: 'swiggy_mcp',
      live: true,
      toolName,
      data,
    };
  }

  async searchRestaurants(input: {
    addressId?: string;
    query: string;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'search_restaurants',
        data: executeMockFoodSearch(input),
      };
    }

    const { mappedCapabilities } = await this.listTools();
    const searchTool = requireDiscoveredTool(
      mappedCapabilities.searchRestaurants,
      'search_restaurants'
    );

    let addressId = input.addressId;
    if (!addressId) {
      const addrTool = requireDiscoveredTool(mappedCapabilities.addresses, 'get_addresses');
      const addrData = await this.mcpClient.callTool(addrTool, {});
      addressId = pickDefaultAddressId(addrData) ?? undefined;
      if (!addressId) {
        throw new AppError(
          400,
          'SWIGGY_ADDRESS_REQUIRED',
          'No default Swiggy delivery address was found for this account.',
          { nextStep: 'Pass an explicit addressId or add a delivery address in Swiggy.' }
        );
      }
    }

    const data = await this.mcpClient.callTool(searchTool, {
      addressId,
      query: input.query,
    });

    return {
      mode: 'SWIGGY_MCP',
      source: 'swiggy_mcp',
      live: true,
      toolName: searchTool,
      data,
    };
  }

  async lookupMenu(input: {
    restaurantId?: string;
    addressId?: string;
    query?: string;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'search_menu',
        data: executeMockMenuSearch({
          restaurantId: input.restaurantId,
          query: input.query ?? '',
        }),
      };
    }

    const { tools, mappedCapabilities } = await this.listTools();
    const chosenName =
      input.restaurantId && !input.query && mappedCapabilities.restaurantMenu
        ? mappedCapabilities.restaurantMenu
        : mappedCapabilities.menuSearch ?? mappedCapabilities.restaurantMenu;

    const toolName = requireDiscoveredTool(chosenName, 'menu discovery');
    const descriptor = tools.find((t) => t.name === toolName)!;

    // Live Swiggy MCP requires addressId for search_menu & get_restaurant_menu
    let addressId = input.addressId;
    if (!addressId) {
      const addrTool = requireDiscoveredTool(mappedCapabilities.addresses, 'get_addresses');
      const addrData = await this.mcpClient.callTool(addrTool, {});
      addressId = pickDefaultAddressId(addrData) ?? undefined;
      if (!addressId) {
        throw new AppError(
          400,
          'SWIGGY_ADDRESS_REQUIRED',
          'No default Swiggy delivery address was found for menu lookup.',
          { nextStep: 'Pass an explicit addressId or add a delivery address in Swiggy.' }
        );
      }
    }

    const args = buildMenuLookupArgs(descriptor, { ...input, addressId });
    const data = await this.mcpClient.callTool(toolName, args);

    return {
      mode: 'SWIGGY_MCP',
      source: 'swiggy_mcp',
      live: true,
      toolName,
      data,
    };
  }

  /**
   * Resolves explicit addressId or fetches defaultAddressId via `get_addresses`.
   */
  private async resolveAddressId(explicitAddressId?: string): Promise<string> {
    if (explicitAddressId) return explicitAddressId;
    const { mappedCapabilities } = await this.listTools();
    const addrTool = requireDiscoveredTool(mappedCapabilities.addresses, 'get_addresses');
    const addrData = await this.mcpClient.callTool(addrTool, {});
    const resolved = pickDefaultAddressId(addrData);
    if (!resolved) {
      throw new AppError(
        400,
        'SWIGGY_ADDRESS_REQUIRED',
        'No default Swiggy delivery address was found for this account.',
        { nextStep: 'Pass an explicit addressId or add a delivery address in Swiggy.' }
      );
    }
    return resolved;
  }

  async getCart(addressId?: string): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'get_food_cart',
        data: { items: [], subtotal: 0, note: 'MOCK empty cart response' },
      };
    }
    const resolvedAddr = await this.resolveAddressId(addressId);
    return this.invokeMappedTool('getCart', { addressId: resolvedAddr });
  }

  async updateCart(input: {
    restaurantId: string;
    cartItems: Array<Record<string, unknown>>;
    addressId?: string;
    restaurantName?: string;
    cutleryOptIn?: boolean;
  }): Promise<SwiggyToolCallEnvelope> {
    const resolvedAddr =
      this.config.mode === 'MOCK' ? input.addressId || 'mock-addr-hostel-b' : await this.resolveAddressId(input.addressId);
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'update_food_cart',
        data: { ...input, addressId: resolvedAddr, updated: true },
      };
    }
    return this.invokeMappedTool('updateCart', { ...input, addressId: resolvedAddr });
  }

  async fetchCoupons(input: {
    restaurantId: string;
    addressId?: string;
    couponCode?: string;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'fetch_food_coupons',
        data: { coupons: [], note: 'MOCK mode — no live Swiggy coupons fetched' },
      };
    }
    const resolvedAddr = await this.resolveAddressId(input.addressId);
    return this.invokeMappedTool('fetchCoupons', { ...input, addressId: resolvedAddr });
  }

  async applyCoupon(input: {
    couponCode: string;
    addressId?: string;
    cartId?: string;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'apply_food_coupon',
        data: { applied: false, couponCode: input.couponCode, note: 'MOCK mode' },
      };
    }
    const resolvedAddr = await this.resolveAddressId(input.addressId);
    return this.invokeMappedTool('applyCoupon', { ...input, addressId: resolvedAddr });
  }

  async getOrders(input: {
    addressId?: string;
    activeOnly?: boolean;
    orderCount?: number;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'get_food_orders',
        data: { orders: [], note: 'MOCK mode — no live Swiggy orders' },
      };
    }
    const resolvedAddr = await this.resolveAddressId(input.addressId);
    const args: Record<string, unknown> = { addressId: resolvedAddr };
    if (input.activeOnly) args.activeOnly = true;
    if (typeof input.orderCount === 'number' && !Number.isNaN(input.orderCount)) {
      args.orderCount = input.orderCount;
    }
    const { tools } = await this.listTools();
    const orderListTool = tools.find((t) => t.name === 'get_food_orders')?.name;
    const toolName = requireDiscoveredTool(orderListTool ?? null, 'get_food_orders');
    const data = await this.mcpClient.callTool(toolName, args);
    return { mode: 'SWIGGY_MCP', source: 'swiggy_mcp', live: true, toolName, data };
  }

  async getOrderDetails(orderId: string): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'get_food_order_details',
        data: { orderId, note: 'MOCK mode' },
      };
    }
    const { tools } = await this.listTools();
    const detailTool = tools.find((t) => t.name === 'get_food_order_details')?.name;
    const toolName = requireDiscoveredTool(detailTool ?? null, 'get_food_order_details');
    const data = await this.mcpClient.callTool(toolName, { orderId });
    return { mode: 'SWIGGY_MCP', source: 'swiggy_mcp', live: true, toolName, data };
  }

  async getDeliveryStatus(orderId: string): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'get_food_delivery_status',
        data: { orderId, note: 'MOCK mode' },
      };
    }
    const { tools } = await this.listTools();
    const statusTool = tools.find((t) => t.name === 'get_food_delivery_status')?.name;
    const toolName = requireDiscoveredTool(statusTool ?? null, 'get_food_delivery_status');
    const data = await this.mcpClient.callTool(toolName, { orderId });
    return { mode: 'SWIGGY_MCP', source: 'swiggy_mcp', live: true, toolName, data };
  }

  async placeOrderSafely(input: {
    confirmOrder: true;
    addressId?: string;
    paymentMethod?: string;
    noteToRestaurant?: string;
  }): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      return {
        mode: 'MOCK',
        source: 'mock',
        live: false,
        toolName: 'place_food_order',
        data: { simulated: true, message: 'MOCK mode — no real Swiggy order placed.' },
      };
    }
    const resolvedAddr = await this.resolveAddressId(input.addressId);
    const args: Record<string, unknown> = { addressId: resolvedAddr };
    if (input.paymentMethod) args.paymentMethod = input.paymentMethod;
    if (input.noteToRestaurant) args.noteToRestaurant = input.noteToRestaurant;
    return this.invokeMappedTool('placeOrder', args);
  }

  /**
   * Cart, coupon, order placement, and tracking wrappers — exposed for programmatic reuse once
   * live `tools/list` confirms the exact schemas for the authenticated account.
   */
  async invokeMappedTool(
    capability: keyof SwiggyFoodToolAvailability,
    args: Record<string, unknown> = {}
  ): Promise<SwiggyToolCallEnvelope> {
    if (this.config.mode === 'MOCK') {
      throw new AppError(
        501,
        'MOCK_TOOL_NOT_IMPLEMENTED',
        `Capability "${capability}" is not executed in MOCK connector mode.`,
        { nextStep: 'Use SWIGGY_MCP mode after authenticating to discover and invoke live Swiggy tools.' }
      );
    }
    const { mappedCapabilities } = await this.listTools();
    const toolName = requireDiscoveredTool(mappedCapabilities[capability], capability);
    const data = await this.mcpClient.callTool(toolName, args);
    return {
      mode: 'SWIGGY_MCP',
      source: 'swiggy_mcp',
      live: true,
      toolName,
      data,
    };
  }
}
