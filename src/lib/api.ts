const TOKEN_STORAGE_KEY = 'campusbite_session_token';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly nextStep?: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, nextStep?: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.nextStep = nextStep;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

const BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export async function apiRequest<T>(
  path: string,
  options?: RequestInit & { idempotencyKey?: string }
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options?.idempotencyKey) {
    headers.set('x-idempotency-key', options.idempotencyKey);
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
    signal: options?.signal ?? AbortSignal.timeout(45000),
  });

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errObj = (json as { error?: { code?: string; message?: string; nextStep?: string; details?: unknown } })?.error;
    throw new ApiClientError(
      res.status,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.message || `Request failed with status ${res.status}`,
      errObj?.nextStep,
      errObj?.details
    );
  }

  return json as T;
}

export function createIdempotencyKey(prefix = 'req'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}
