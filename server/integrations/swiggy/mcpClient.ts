import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { AppError } from '../../lib/errors.js';
import type { McpToolDescriptor, SwiggyMcpConfig } from './types.js';
import type { SwiggyOAuthClient } from './oauth.js';
import type { SwiggyTokenStore } from './tokenStore.js';

export interface McpClientAdapter {
  healthCheck(): Promise<{ ok: boolean; toolCount: number; serverVersion?: string }>;
  listTools(): Promise<McpToolDescriptor[]>;
  callTool(name: string, args?: Record<string, unknown>): Promise<unknown>;
}

/**
 * Wraps the official TypeScript MCP SDK Client over Streamable HTTP transport
 * for Swiggy Food MCP (`https://mcp.swiggy.com/food`).
 *
 * Strictly NO silent mock fallback on failure.
 */
export class SwiggyFoodMcpClient implements McpClientAdapter {
  constructor(
    private readonly config: SwiggyMcpConfig,
    private readonly tokenStore: SwiggyTokenStore,
    private readonly oauthClient: SwiggyOAuthClient
  ) {}

  private async resolveBearerToken(): Promise<string> {
    let active = this.tokenStore.getActiveAccessToken();
    if (active.token && active.expired && active.source === 'oauth_store') {
      const refreshed = await this.oauthClient.refreshAccessTokenIfPossible();
      if (refreshed) {
        active = this.tokenStore.getActiveAccessToken();
      }
    }
    if (!active.token) {
      throw new AppError(
        401,
        'SWIGGY_MCP_UNAUTHENTICATED',
        'No Swiggy OAuth session token is available on the server.',
        { nextStep: 'Start OAuth login via GET /api/integrations/swiggy/auth/start and complete phone + OTP verification.' }
      );
    }
    if (active.expired) {
      throw new AppError(
        401,
        'SWIGGY_MCP_TOKEN_EXPIRED',
        'Your Swiggy OAuth session token has expired and could not be refreshed.',
        { nextStep: 'Re-authenticate via GET /api/integrations/swiggy/auth/start.' }
      );
    }
    return active.token;
  }

  private async withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
    const token = await this.resolveBearerToken();
    const transport = new StreamableHTTPClientTransport(new URL(this.config.foodEndpoint), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
    const client = new Client({
      name: 'campusbite-swiggy-connector',
      version: '1.0.0',
    });

    const timeoutHandle = setTimeout(() => {
      void client.close().catch(() => {});
    }, this.config.requestTimeoutMs);

    try {
      await client.connect(transport);
      return await fn(client);
    } catch (err) {
      throw mapMcpError(err, this.config.foodEndpoint);
    } finally {
      clearTimeout(timeoutHandle);
      await client.close().catch(() => {});
    }
  }

  async healthCheck(): Promise<{ ok: boolean; toolCount: number; serverVersion?: string }> {
    return this.withClient(async (client) => {
      const listed = await client.listTools();
      const version = client.getServerVersion()?.version;
      return {
        ok: true,
        toolCount: listed.tools.length,
        serverVersion: version,
      };
    });
  }

  async listTools(): Promise<McpToolDescriptor[]> {
    return this.withClient(async (client) => {
      const result = await client.listTools();
      return result.tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema as Record<string, unknown> | undefined,
      }));
    });
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    return this.withClient(async (client) => {
      const result = await client.callTool({ name, arguments: args });
      if ((result as { isError?: boolean }).isError) {
        throw new AppError(
          502,
          'SWIGGY_TOOL_ERROR',
          `Swiggy MCP tool "${name}" returned an error response.`,
          { details: extractMcpToolData(result) }
        );
      }
      return extractMcpToolData(result);
    });
  }
}

export function extractMcpToolData(result: unknown): unknown {
  if (!result || typeof result !== 'object') return result;
  const r = result as {
    structuredContent?: unknown;
    content?: Array<{ type?: string; text?: string }>;
  };
  if (r.structuredContent !== undefined) return r.structuredContent;
  const textEntry = r.content?.find((c) => c.type === 'text' && typeof c.text === 'string');
  if (!textEntry?.text) return result;
  try {
    return JSON.parse(textEntry.text);
  } catch {
    return { text: textEntry.text };
  }
}

function mapMcpError(err: unknown, endpoint: string): AppError {
  if (err instanceof AppError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|unauthorized|invalid token|jwt/i.test(msg)) {
    return new AppError(
      401,
      'SWIGGY_MCP_UNAUTHORIZED',
      'Swiggy Food MCP rejected the bearer token (HTTP 401).',
      { nextStep: 'Re-authenticate via GET /api/integrations/swiggy/auth/start.' }
    );
  }
  if (/403|forbidden/i.test(msg)) {
    return new AppError(
      403,
      'SWIGGY_MCP_FORBIDDEN',
      'Authenticated Swiggy account is not permitted to perform this action.',
      { nextStep: 'Check account approval / scopes in Swiggy Builders Club.' }
    );
  }
  if (/timeout|aborted/i.test(msg)) {
    return new AppError(
      504,
      'SWIGGY_MCP_TIMEOUT',
      `Request to Swiggy Food MCP (${endpoint}) timed out.`,
      { nextStep: 'Retry shortly or verify connectivity.' }
    );
  }
  return new AppError(
    502,
    'SWIGGY_MCP_ERROR',
    `Swiggy Food MCP call failed: ${msg}`,
    { nextStep: 'Check server logs and Swiggy MCP endpoint availability.' }
  );
}
