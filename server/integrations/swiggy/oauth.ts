import crypto from 'node:crypto';
import { AppError } from '../../lib/errors.js';
import type {
  OAuthServerMetadata,
  RegisteredOAuthClient,
  StoredSwiggyTokens,
  SwiggyMcpConfig,
} from './types.js';
import { SwiggyTokenStore } from './tokenStore.js';

export type FetchLike = typeof fetch;

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  const state = crypto.randomBytes(24).toString('base64url');
  return { codeVerifier, codeChallenge, state };
}

/**
 * OAuth 2.1 + PKCE (S256) + Dynamic Client Registration (RFC 7591) client for Swiggy MCP.
 * Official documented endpoints (base: https://mcp.swiggy.com):
 * - GET  /.well-known/oauth-authorization-server (RFC 8414)
 * - GET  /.well-known/oauth-protected-resource   (RFC 9728)
 * - POST /auth/register                          (RFC 7591 DCR)
 * - GET  /auth/authorize                         (PKCE S256 + phone/OTP consent UI)
 * - POST /auth/token                             (code + code_verifier -> JWT access_token)
 * - POST /auth/logout                            (session revocation)
 */
export class SwiggyOAuthClient {
  private cachedMetadata: OAuthServerMetadata | null = null;

  constructor(
    private readonly config: SwiggyMcpConfig,
    private readonly tokenStore: SwiggyTokenStore,
    private readonly fetchImpl: FetchLike = fetch
  ) {}

  private async fetchJson<T>(url: string, init?: RequestInit): Promise<{ status: number; data: T; text: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.requestTimeoutMs);
    try {
      const res = await this.fetchImpl(url, { ...init, signal: controller.signal });
      const text = await res.text();
      let data = {} as T;
      if (text) {
        try {
          data = JSON.parse(text) as T;
        } catch {
          data = {} as T;
        }
      }
      return { status: res.status, data, text };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AppError(
          504,
          'SWIGGY_OAUTH_TIMEOUT',
          'Timed out contacting Swiggy OAuth server.',
          { nextStep: 'Check network connectivity to https://mcp.swiggy.com and retry.' }
        );
      }
      throw new AppError(
        502,
        'SWIGGY_OAUTH_UNREACHABLE',
        'Could not reach Swiggy OAuth authorization server.',
        { nextStep: 'Verify outbound HTTPS access to https://mcp.swiggy.com.' }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async discoverMetadata(forceRefresh = false): Promise<OAuthServerMetadata> {
    if (this.cachedMetadata && !forceRefresh) return this.cachedMetadata;

    const url = `${this.config.baseUrl}/.well-known/oauth-authorization-server`;
    const { status, data } = await this.fetchJson<Partial<OAuthServerMetadata>>(url);
    if (status < 200 || status >= 300 || !data.authorization_endpoint || !data.token_endpoint) {
      throw new AppError(
        502,
        'SWIGGY_OAUTH_DISCOVERY_FAILED',
        `OAuth metadata discovery at ${url} returned invalid response (HTTP ${status}).`,
        { nextStep: 'Verify SWIGGY_MCP_BASE_URL points to https://mcp.swiggy.com.' }
      );
    }

    this.cachedMetadata = {
      issuer: data.issuer || this.config.baseUrl,
      authorization_endpoint: data.authorization_endpoint,
      token_endpoint: data.token_endpoint,
      registration_endpoint: data.registration_endpoint || `${this.config.baseUrl}/auth/register`,
      revocation_endpoint: data.revocation_endpoint || `${this.config.baseUrl}/auth/logout`,
      code_challenge_methods_supported: data.code_challenge_methods_supported || ['S256'],
      scopes_supported: data.scopes_supported,
    };
    return this.cachedMetadata;
  }

  async ensureClientRegistered(): Promise<RegisteredOAuthClient> {
    const existing = this.tokenStore.getClient();
    if (existing && existing.redirectUri === this.config.oauthRedirectUri) {
      return existing;
    }

    const metadata = await this.discoverMetadata();
    const registrationEndpoint =
      metadata.registration_endpoint || `${this.config.baseUrl}/auth/register`;

    const { status, data } = await this.fetchJson<{
      client_id?: string;
      client_secret?: string;
      error?: string;
      error_description?: string;
    }>(registrationEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: this.config.clientName,
        redirect_uris: [this.config.oauthRedirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    });

    if (status < 200 || status >= 300 || !data.client_id) {
      throw new AppError(
        502,
        'SWIGGY_DCR_FAILED',
        `Dynamic Client Registration failed (HTTP ${status}): ${data.error_description || data.error || 'missing client_id'}.`,
        { nextStep: 'Confirm SWIGGY_OAUTH_REDIRECT_URI is valid (exact match required) or supply SWIGGY_OAUTH_CLIENT_ID.' }
      );
    }

    const registered: RegisteredOAuthClient = {
      clientId: data.client_id,
      clientSecret: data.client_secret,
      redirectUri: this.config.oauthRedirectUri,
      registeredAt: new Date().toISOString(),
      source: 'dynamic_registration',
    };
    this.tokenStore.saveClient(registered);
    return registered;
  }

  async beginAuthorization(scope?: string): Promise<{
    authorizeUrl: string;
    state: string;
    redirectUri: string;
    expiresAt: string;
  }> {
    const metadata = await this.discoverMetadata();
    const client = await this.ensureClientRegistered();
    const { codeVerifier, codeChallenge, state } = generatePkcePair();

    const now = Date.now();
    const expiresAt = now + SwiggyTokenStore.defaultTtlMs;

    this.tokenStore.savePendingPkce({
      state,
      codeVerifier,
      codeChallenge,
      redirectUri: this.config.oauthRedirectUri,
      clientId: client.clientId,
      createdAt: now,
      expiresAt,
    });

    const url = new URL(metadata.authorization_endpoint);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', client.clientId);
    url.searchParams.set('redirect_uri', this.config.oauthRedirectUri);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('state', state);
    if (scope) {
      url.searchParams.set('scope', scope);
    }

    return {
      authorizeUrl: url.toString(),
      state,
      redirectUri: this.config.oauthRedirectUri,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  async completeAuthorization(params: {
    code: string;
    state: string;
  }): Promise<{ authenticated: true; expiresAt: string | null; scope: string | null }> {
    if (!params.code || !params.state) {
      throw new AppError(
        400,
        'OAUTH_INVALID_CALLBACK',
        'OAuth callback is missing required code or state parameter.'
      );
    }

    const pending = this.tokenStore.consumePendingPkce(params.state);
    if (!pending) {
      throw new AppError(
        400,
        'OAUTH_STATE_INVALID',
        'OAuth state is invalid, expired, or was already consumed.',
        { nextStep: 'Restart authentication via GET /api/integrations/swiggy/auth/start.' }
      );
    }

    const metadata = await this.discoverMetadata();
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: pending.redirectUri,
      client_id: pending.clientId,
      code_verifier: pending.codeVerifier,
    });

    const { status, data } = await this.fetchJson<{
      access_token?: string;
      refresh_token?: string;
      token_type?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    }>(metadata.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });

    if (status < 200 || status >= 300 || !data.access_token) {
      throw new AppError(
        401,
        'OAUTH_TOKEN_EXCHANGE_FAILED',
        `Swiggy token exchange failed (HTTP ${status}): ${data.error_description || data.error || 'no access_token returned'}.`,
        { nextStep: 'Restart the OAuth login flow and complete phone/OTP verification.' }
      );
    }

    const obtainedAt = new Date();
    const expiresAt =
      typeof data.expires_in === 'number' && data.expires_in > 0
        ? new Date(obtainedAt.getTime() + data.expires_in * 1000).toISOString()
        : undefined;

    const record: StoredSwiggyTokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenType: data.token_type || 'Bearer',
      scope: data.scope,
      expiresAt,
      obtainedAt: obtainedAt.toISOString(),
    };
    this.tokenStore.saveTokens(record);

    // Return metadata only — never expose raw access_token or refresh_token!
    return {
      authenticated: true,
      expiresAt: expiresAt ?? null,
      scope: record.scope ?? null,
    };
  }

  async refreshAccessTokenIfPossible(): Promise<boolean> {
    const stored = this.tokenStore.getTokens();
    const client = this.tokenStore.getClient();
    if (!stored?.refreshToken || !client) return false;

    try {
      const metadata = await this.discoverMetadata();
      const form = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: stored.refreshToken,
        client_id: client.clientId,
      });
      const { status, data } = await this.fetchJson<{
        access_token?: string;
        refresh_token?: string;
        token_type?: string;
        expires_in?: number;
        scope?: string;
      }>(metadata.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });

      if (status < 200 || status >= 300 || !data.access_token) {
        return false;
      }

      const obtainedAt = new Date();
      this.tokenStore.saveTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? stored.refreshToken,
        tokenType: data.token_type || 'Bearer',
        scope: data.scope ?? stored.scope,
        expiresAt:
          typeof data.expires_in === 'number' && data.expires_in > 0
            ? new Date(obtainedAt.getTime() + data.expires_in * 1000).toISOString()
            : undefined,
        obtainedAt: obtainedAt.toISOString(),
      });
      return true;
    } catch {
      return false;
    }
  }

  async logout(): Promise<{ revokedRemotely: boolean }> {
    const active = this.tokenStore.getActiveAccessToken();
    let revokedRemotely = false;
    if (active.token && active.source === 'oauth_store') {
      try {
        const metadata = await this.discoverMetadata();
        const logoutUrl = metadata.revocation_endpoint || `${this.config.baseUrl}/auth/logout`;
        const { status } = await this.fetchJson(logoutUrl, {
          method: 'POST',
          headers: { Authorization: `Bearer ${active.token}` },
        });
        revokedRemotely = status >= 200 && status < 300;
      } catch {
        revokedRemotely = false;
      }
    }
    this.tokenStore.clearTokens();
    return { revokedRemotely };
  }
}
