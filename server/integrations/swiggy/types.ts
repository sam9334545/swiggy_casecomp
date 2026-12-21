export type SwiggyIntegrationMode = 'MOCK' | 'SWIGGY_MCP';

export interface SwiggyMcpConfig {
  mode: SwiggyIntegrationMode;
  baseUrl: string;
  foodEndpoint: string;
  oauthRedirectUri: string;
  clientName: string;
  staticClientId: string;
  staticBearerToken: string;
  tokenStoreMode: 'file' | 'memory';
  tokenStorePath: string;
  requestTimeoutMs: number;
  allowInsecureLocalTokens: boolean;
}

export interface OAuthServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  revocation_endpoint?: string;
  code_challenge_methods_supported?: string[];
  scopes_supported?: string[];
}

export interface RegisteredOAuthClient {
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  registeredAt: string;
  source: 'dynamic_registration' | 'static_env';
}

export interface StoredSwiggyTokens {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  scope?: string;
  expiresAt?: string;
  obtainedAt: string;
}

export interface PendingPkceState {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  redirectUri: string;
  clientId: string;
  createdAt: number;
  expiresAt: number;
}

export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface SwiggyFoodToolAvailability {
  addresses: string | null;
  searchRestaurants: string | null;
  menuSearch: string | null;
  restaurantMenu: string | null;
  getCart: string | null;
  updateCart: string | null;
  flushCart: string | null;
  fetchCoupons: string | null;
  applyCoupon: string | null;
  placeOrder: string | null;
  orderTracking: string | null;
}

export interface SwiggyIntegrationStatus {
  mode: SwiggyIntegrationMode;
  live: boolean;
  endpoint: string;
  oauthBaseUrl: string;
  redirectUri: string;
  clientRegistered: boolean;
  authenticated: boolean;
  tokenSource: 'oauth_store' | 'static_env' | 'none';
  tokenExpiresAt: string | null;
  tokenExpired: boolean;
  connectionState: 'mock_ready' | 'unauthenticated' | 'connected' | 'unreachable' | 'error';
  lastCheckedAt: string;
  discoveredToolCount: number;
  notes: string;
  error?: { code: string; message: string };
}

export interface SwiggyToolCallEnvelope<T = unknown> {
  mode: SwiggyIntegrationMode;
  source: 'swiggy_mcp' | 'mock';
  live: boolean;
  toolName: string;
  data: T;
  raw?: unknown;
}
