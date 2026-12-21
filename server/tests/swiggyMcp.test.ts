import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { openDatabase, setDbInstance } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';
import { loadSwiggyMcpConfig } from '../integrations/swiggy/config.js';
import { SwiggyTokenStore } from '../integrations/swiggy/tokenStore.js';
import { SwiggyOAuthClient } from '../integrations/swiggy/oauth.js';
import { SwiggyFoodMcpClient, type McpClientAdapter } from '../integrations/swiggy/mcpClient.js';
import { SwiggyIntegrationService } from '../integrations/swiggy/swiggyIntegration.js';
import { buildMenuLookupArgs, resolveFoodTools } from '../integrations/swiggy/foodTools.js';

function makeAppWithService(service: SwiggyIntegrationService) {
  const db = openDatabase(':memory:');
  setDbInstance(db, ':memory:');
  seedDatabase(db, { reset: true });
  return createApp({ db, serveStatic: false, swiggyIntegrationService: service });
}

describe('Swiggy MCP Connector — MOCK mode', () => {
  it('returns explicit MOCK status, tools, addresses, search, and menu', async () => {
    const config = loadSwiggyMcpConfig({
      SWIGGY_INTEGRATION_MODE: 'MOCK',
      SWIGGY_TOKEN_STORE: 'memory',
    });
    const service = new SwiggyIntegrationService({ config, encryptionSecret: 'test-secret' });
    const app = makeAppWithService(service);

    const status = await request(app).get('/api/integrations/swiggy/status');
    expect(status.status).toBe(200);
    expect(status.body.mode).toBe('MOCK');
    expect(status.body.live).toBe(false);
    expect(status.body.connectionState).toBe('mock_ready');

    const tools = await request(app).get('/api/integrations/swiggy/tools');
    expect(tools.status).toBe(200);
    expect(tools.body.source).toBe('mock');
    expect(tools.body.mappedCapabilities.addresses).toBe('get_addresses');
    expect(tools.body.mappedCapabilities.searchRestaurants).toBe('search_restaurants');
    expect(tools.body.mappedCapabilities.menuSearch).toBe('search_menu');

    const addrs = await request(app).get('/api/integrations/swiggy/food/addresses');
    expect(addrs.status).toBe(200);
    expect(addrs.body.source).toBe('mock');
    expect(addrs.body.data.resolution.defaultAddressId).toBe('mock-addr-hostel-b');

    const search = await request(app)
      .post('/api/integrations/swiggy/food/search')
      .send({ query: 'bowl' });
    expect(search.status).toBe(200);
    expect(search.body.live).toBe(false);
    expect(search.body.data.restaurants.length).toBeGreaterThanOrEqual(1);

    const menu = await request(app)
      .post('/api/integrations/swiggy/food/menu')
      .send({ query: 'paneer' });
    expect(menu.status).toBe(200);
    expect(menu.body.source).toBe('mock');
    expect(menu.body.data.items.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Swiggy MCP Connector — SWIGGY_MCP strict mode (no silent mock fallback)', () => {
  it('reports unauthenticated and returns 401 on tool calls when no token is stored', async () => {
    const config = loadSwiggyMcpConfig({
      SWIGGY_INTEGRATION_MODE: 'SWIGGY_MCP',
      SWIGGY_TOKEN_STORE: 'memory',
    });
    const service = new SwiggyIntegrationService({ config, encryptionSecret: 'test-secret' });
    const app = makeAppWithService(service);

    const status = await request(app).get('/api/integrations/swiggy/status');
    expect(status.status).toBe(200);
    expect(status.body.mode).toBe('SWIGGY_MCP');
    expect(status.body.live).toBe(false);
    expect(status.body.connectionState).toBe('unauthenticated');
    expect(status.body.error.code).toBe('SWIGGY_MCP_UNAUTHENTICATED');

    const tools = await request(app).get('/api/integrations/swiggy/tools');
    expect(tools.status).toBe(401);
    expect(tools.body.error.code).toBe('SWIGGY_MCP_UNAUTHENTICATED');

    const search = await request(app)
      .post('/api/integrations/swiggy/food/search')
      .send({ query: 'biryani' });
    expect(search.status).toBe(401);
  });

  it('invokes live adapter wrappers using discovered tool schemas without leaking tokens', async () => {
    const config = loadSwiggyMcpConfig({
      SWIGGY_INTEGRATION_MODE: 'SWIGGY_MCP',
      SWIGGY_TOKEN_STORE: 'memory',
    });
    const store = new SwiggyTokenStore(config, 'test-secret');
    store.saveTokens({
      accessToken: 'super-secret-jwt-token',
      tokenType: 'Bearer',
      obtainedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    const callTool = vi.fn(async (name: string, args?: Record<string, unknown>) => {
      if (name === 'get_addresses') {
        return {
          addresses: [{ id: 'addr-42', category: 'Home' }],
          resolution: { defaultAddressId: 'addr-42' },
        };
      }
      if (name === 'search_restaurants') {
        return { addressId: args?.addressId, query: args?.query, restaurants: [{ id: 'r1', name: 'Spice House', availabilityStatus: 'OPEN' }] };
      }
      if (name === 'search_menu') {
        return { items: [{ id: 'm1', name: 'Paneer Biryani' }], echoedArgs: args };
      }
      return {};
    });

    const fakeMcp: McpClientAdapter = {
      healthCheck: async () => ({ ok: true, toolCount: 3, serverVersion: '1.0' }),
      listTools: async () => [
        { name: 'get_addresses', inputSchema: { type: 'object', properties: {} } },
        {
          name: 'search_restaurants',
          inputSchema: { type: 'object', properties: { addressId: { type: 'string' }, query: { type: 'string' } } },
        },
        {
          name: 'search_menu',
          inputSchema: {
            type: 'object',
            properties: { restaurantIdOfAddedItem: { type: 'string' }, query: { type: 'string' } },
          },
        },
      ],
      callTool,
    };

    const service = new SwiggyIntegrationService({
      config,
      tokenStore: store,
      mcpClient: fakeMcp,
    });
    const app = makeAppWithService(service);

    const status = await request(app).get('/api/integrations/swiggy/status');
    expect(status.status).toBe(200);
    expect(status.body.live).toBe(true);
    expect(status.body.connectionState).toBe('connected');
    expect(JSON.stringify(status.body)).not.toContain('super-secret-jwt-token');

    const search = await request(app)
      .post('/api/integrations/swiggy/food/search')
      .send({ query: 'biryani' });
    expect(search.status).toBe(200);
    expect(search.body.live).toBe(true);
    expect(search.body.source).toBe('swiggy_mcp');
    expect(callTool).toHaveBeenCalledWith('get_addresses', {});
    expect(callTool).toHaveBeenCalledWith('search_restaurants', { addressId: 'addr-42', query: 'biryani' });

    const menu = await request(app)
      .post('/api/integrations/swiggy/food/menu')
      .send({ restaurantId: 'r1', query: 'Paneer' });
    expect(menu.status).toBe(200);
    expect(callTool).toHaveBeenCalledWith('search_menu', { restaurantIdOfAddedItem: 'r1', query: 'Paneer' });
  });

  it('initializes SwiggyFoodMcpClient and maps unauthenticated call cleanly', async () => {
    const config = loadSwiggyMcpConfig({
      SWIGGY_INTEGRATION_MODE: 'SWIGGY_MCP',
      SWIGGY_TOKEN_STORE: 'memory',
    });
    const store = new SwiggyTokenStore(config, 'test-secret');
    const oauth = new SwiggyOAuthClient(config, store);
    const client = new SwiggyFoodMcpClient(config, store, oauth);
    await expect(client.listTools()).rejects.toMatchObject({ code: 'SWIGGY_MCP_UNAUTHENTICATED' });
  });
});

describe('OAuth 2.1 + PKCE + Dynamic Client Registration + Encrypted Store', () => {
  it('completes metadata discovery, DCR, PKCE S256, state validation, and encrypts tokens at rest', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-swiggy-'));
    const storePath = path.join(tmpDir, 'tokens.enc.json');

    try {
      const config = loadSwiggyMcpConfig({
        SWIGGY_INTEGRATION_MODE: 'SWIGGY_MCP',
        SWIGGY_TOKEN_STORE: 'file',
        SWIGGY_TOKEN_STORE_PATH: storePath,
        SWIGGY_OAUTH_REDIRECT_URI: 'http://localhost:4000/api/integrations/swiggy/auth/callback',
      });
      const store = new SwiggyTokenStore(config, 'strong-encryption-secret');

      const fakeFetch = vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith('/.well-known/oauth-authorization-server')) {
          return new Response(
            JSON.stringify({
              issuer: 'https://mcp.swiggy.com',
              authorization_endpoint: 'https://mcp.swiggy.com/auth/authorize',
              token_endpoint: 'https://mcp.swiggy.com/auth/token',
              registration_endpoint: 'https://mcp.swiggy.com/auth/register',
              revocation_endpoint: 'https://mcp.swiggy.com/auth/logout',
              code_challenge_methods_supported: ['S256'],
            }),
            { status: 200 }
          );
        }
        if (u.endsWith('/auth/register')) {
          return new Response(JSON.stringify({ client_id: 'dcr-client-123' }), { status: 201 });
        }
        if (u.endsWith('/auth/token')) {
          return new Response(
            JSON.stringify({
              access_token: 'plaintext-secret-must-be-encrypted',
              refresh_token: 'refresh-secret-value',
              token_type: 'Bearer',
              expires_in: 3600,
            }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 200 });
      });

      const oauth = new SwiggyOAuthClient(config, store, fakeFetch as unknown as typeof fetch);
      const started = await oauth.beginAuthorization();
      const parsedAuth = new URL(started.authorizeUrl);
      expect(parsedAuth.searchParams.get('code_challenge_method')).toBe('S256');
      expect(parsedAuth.searchParams.get('redirect_uri')).toBe(config.oauthRedirectUri);
      expect(parsedAuth.searchParams.get('client_id')).toBe('dcr-client-123');

      // Wrong state rejected
      await expect(
        oauth.completeAuthorization({ code: 'abc', state: 'wrong-state' })
      ).rejects.toMatchObject({ code: 'OAUTH_STATE_INVALID' });

      // Valid state succeeds and does NOT expose tokens
      const done = await oauth.completeAuthorization({ code: 'valid-code', state: started.state });
      expect(done.authenticated).toBe(true);
      expect(JSON.stringify(done)).not.toContain('plaintext-secret-must-be-encrypted');

      // Replaying consumed state fails
      await expect(
        oauth.completeAuthorization({ code: 'valid-code', state: started.state })
      ).rejects.toMatchObject({ code: 'OAUTH_STATE_INVALID' });

      // File on disk is encrypted (no plaintext token!)
      const rawDisk = fs.readFileSync(storePath, 'utf8');
      expect(rawDisk).not.toContain('plaintext-secret-must-be-encrypted');
      expect(rawDisk).not.toContain('refresh-secret-value');
      expect(store.getActiveAccessToken().token).toBe('plaintext-secret-must-be-encrypted');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Food tool dynamic schema mapping helpers', () => {
  it('resolves documented tools and adapts menu args to discovered inputSchema', () => {
    const tools = [
      { name: 'get_addresses' },
      { name: 'search_restaurants' },
      { name: 'search_menu', inputSchema: { properties: { restaurantIdOfAddedItem: {}, query: {} } } },
      { name: 'place_food_order' },
      { name: 'custom_track_order_status' },
    ];
    const resolved = resolveFoodTools(tools);
    expect(resolved.addresses).toBe('get_addresses');
    expect(resolved.orderTracking).toBe('custom_track_order_status');
    expect(
      buildMenuLookupArgs(tools[2], { restaurantId: 'r99', query: 'dosa' })
    ).toEqual({ restaurantIdOfAddedItem: 'r99', query: 'dosa' });
  });
});
