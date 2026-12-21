import path from 'node:path';
import type { SwiggyIntegrationMode, SwiggyMcpConfig } from './types.js';

const DEFAULT_BASE_URL = 'https://mcp.swiggy.com';
const DEFAULT_FOOD_ENDPOINT = 'https://mcp.swiggy.com/food';

export function parseSwiggyMode(raw?: string): SwiggyIntegrationMode {
  const normalized = (raw || 'MOCK').trim().toUpperCase();
  return normalized === 'SWIGGY_MCP' ? 'SWIGGY_MCP' : 'MOCK';
}

export function loadSwiggyMcpConfig(envSource: NodeJS.ProcessEnv = process.env): SwiggyMcpConfig {
  const port = Number(envSource.PORT || 4000);
  const baseUrl = (envSource.SWIGGY_MCP_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const foodEndpoint = (envSource.SWIGGY_MCP_FOOD_ENDPOINT || `${baseUrl}/food`).replace(/\/+$/, '');
  const redirectUri =
    envSource.SWIGGY_OAUTH_REDIRECT_URI ||
    `http://localhost:${port}/api/integrations/swiggy/auth/callback`;
  const tokenStoreMode = envSource.SWIGGY_TOKEN_STORE === 'memory' ? 'memory' : 'file';

  return {
    mode: parseSwiggyMode(envSource.SWIGGY_INTEGRATION_MODE),
    baseUrl,
    foodEndpoint: foodEndpoint || DEFAULT_FOOD_ENDPOINT,
    oauthRedirectUri: redirectUri,
    clientName: envSource.SWIGGY_OAUTH_CLIENT_NAME || 'CampusBite Swiggy MCP Connector (Local Dev)',
    staticClientId: envSource.SWIGGY_OAUTH_CLIENT_ID || '',
    staticBearerToken: envSource.SWIGGY_MCP_TOKEN || '',
    tokenStoreMode,
    tokenStorePath: path.resolve(
      envSource.SWIGGY_TOKEN_STORE_PATH || './data/swiggy-mcp-credentials.enc.json'
    ),
    requestTimeoutMs: Math.max(1000, Number(envSource.SWIGGY_MCP_TIMEOUT_MS || 15000)),
    allowInsecureLocalTokens: envSource.NODE_ENV !== 'production',
  };
}
