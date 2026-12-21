import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  PendingPkceState,
  RegisteredOAuthClient,
  StoredSwiggyTokens,
  SwiggyMcpConfig,
} from './types.js';

interface PersistedBundle {
  client?: RegisteredOAuthClient;
  tokens?: StoredSwiggyTokens;
}

const PKCE_TTL_MS = 10 * 60 * 1000;

function deriveEncryptionKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`campusbite-swiggy-store:${secret}`).digest();
}

function encryptJson(value: unknown, secret: string): string {
  const key = deriveEncryptionKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    data: encrypted.toString('base64'),
  });
}

function decryptJson<T>(raw: string, secret: string): T | null {
  try {
    const parsed = JSON.parse(raw) as {
      v?: number;
      alg?: string;
      iv?: string;
      tag?: string;
      data?: string;
    };
    if (parsed.v !== 1 || parsed.alg !== 'aes-256-gcm' || !parsed.iv || !parsed.tag || !parsed.data) {
      return null;
    }
    const key = deriveEncryptionKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

/**
 * Server-side token & OAuth client store.
 * - Uses AES-256-GCM encryption at rest when persisted to disk.
 * - Never exposes tokens to client responses or logs.
 * - Stores ephemeral PKCE state strictly in memory with one-time consume and 10-min TTL.
 */
export class SwiggyTokenStore {
  private memoryBundle: PersistedBundle = {};
  private pendingStates = new Map<string, PendingPkceState>();

  constructor(
    private readonly config: SwiggyMcpConfig,
    private readonly encryptionSecret: string
  ) {}

  private readBundle(): PersistedBundle {
    if (this.config.tokenStoreMode === 'memory') {
      return this.memoryBundle;
    }
    if (!fs.existsSync(this.config.tokenStorePath)) {
      return this.memoryBundle;
    }
    try {
      const raw = fs.readFileSync(this.config.tokenStorePath, 'utf8');
      const decrypted = decryptJson<PersistedBundle>(raw, this.encryptionSecret);
      if (decrypted) {
        this.memoryBundle = decrypted;
      }
      return this.memoryBundle;
    } catch {
      return this.memoryBundle;
    }
  }

  private writeBundle(bundle: PersistedBundle): void {
    this.memoryBundle = bundle;
    if (this.config.tokenStoreMode === 'memory') return;
    fs.mkdirSync(path.dirname(this.config.tokenStorePath), { recursive: true });
    const encrypted = encryptJson(bundle, this.encryptionSecret);
    fs.writeFileSync(this.config.tokenStorePath, encrypted, { encoding: 'utf8', mode: 0o600 });
  }

  getClient(): RegisteredOAuthClient | null {
    if (this.config.staticClientId) {
      return {
        clientId: this.config.staticClientId,
        redirectUri: this.config.oauthRedirectUri,
        registeredAt: new Date(0).toISOString(),
        source: 'static_env',
      };
    }
    return this.readBundle().client ?? null;
  }

  saveClient(client: RegisteredOAuthClient): void {
    const bundle = this.readBundle();
    this.writeBundle({ ...bundle, client });
  }

  getTokens(): StoredSwiggyTokens | null {
    const stored = this.readBundle().tokens;
    if (stored?.accessToken) return stored;
    return null;
  }

  saveTokens(tokens: StoredSwiggyTokens): void {
    const bundle = this.readBundle();
    this.writeBundle({ ...bundle, tokens });
  }

  clearTokens(): void {
    const bundle = this.readBundle();
    this.writeBundle({ client: bundle.client });
  }

  clearAll(): void {
    this.memoryBundle = {};
    this.pendingStates.clear();
    if (this.config.tokenStoreMode === 'file' && fs.existsSync(this.config.tokenStorePath)) {
      fs.unlinkSync(this.config.tokenStorePath);
    }
  }

  getActiveAccessToken(): {
    token: string | null;
    source: 'oauth_store' | 'static_env' | 'none';
    expiresAt: string | null;
    expired: boolean;
  } {
    const stored = this.getTokens();
    if (stored?.accessToken) {
      const expired = stored.expiresAt
        ? Date.now() >= new Date(stored.expiresAt).getTime() - 15_000
        : false;
      return {
        token: stored.accessToken,
        source: 'oauth_store',
        expiresAt: stored.expiresAt ?? null,
        expired,
      };
    }
    if (this.config.staticBearerToken) {
      return {
        token: this.config.staticBearerToken,
        source: 'static_env',
        expiresAt: null,
        expired: false,
      };
    }
    return { token: null, source: 'none', expiresAt: null, expired: false };
  }

  savePendingPkce(entry: PendingPkceState): void {
    this.pruneExpiredStates();
    this.pendingStates.set(entry.state, entry);
  }

  consumePendingPkce(state: string): PendingPkceState | null {
    this.pruneExpiredStates();
    const incoming = Buffer.from(state);
    for (const [storedKey, record] of this.pendingStates.entries()) {
      const candidate = Buffer.from(storedKey);
      if (
        candidate.length === incoming.length &&
        crypto.timingSafeEqual(candidate, incoming)
      ) {
        this.pendingStates.delete(storedKey);
        if (Date.now() > record.expiresAt) return null;
        return record;
      }
    }
    return null;
  }

  private pruneExpiredStates(): void {
    const now = Date.now();
    for (const [k, v] of this.pendingStates.entries()) {
      if (now > v.expiresAt) this.pendingStates.delete(k);
    }
  }

  static defaultTtlMs = PKCE_TTL_MS;
}
