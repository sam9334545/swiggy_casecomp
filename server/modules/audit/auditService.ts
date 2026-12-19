import type { DbInstance } from '../../db/database.js';
import { newId, sha256Hex } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import type { StatusEvent } from '../../../shared/types.js';

export function recordStatusEvent(
  db: DbInstance,
  params: {
    entityType: StatusEvent['entityType'];
    entityId: string;
    previousStatus: string | null;
    newStatus: string;
    actorId: string | null;
    actorRole: string;
    reason?: string | null;
    metadata?: Record<string, unknown> | null;
  }
): void {
  db.prepare(`
    INSERT INTO status_events (
      id, entity_type, entity_id, previous_status, new_status,
      actor_id, actor_role, reason, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('ev'),
    params.entityType,
    params.entityId,
    params.previousStatus,
    params.newStatus,
    params.actorId,
    params.actorRole,
    params.reason ?? null,
    params.metadata ? JSON.stringify(params.metadata) : null,
    new Date().toISOString()
  );
}

export function getStatusEventsForEntity(
  db: DbInstance,
  entityType: StatusEvent['entityType'],
  entityId: string
): StatusEvent[] {
  const rows = db
    .prepare(
      `SELECT id, entity_type, entity_id, previous_status, new_status,
              actor_id, actor_role, reason, metadata_json, created_at
       FROM status_events
       WHERE entity_type = ? AND entity_id = ?
       ORDER BY created_at ASC`
    )
    .all(entityType, entityId) as Array<{
    id: string;
    entity_type: StatusEvent['entityType'];
    entity_id: string;
    previous_status: string | null;
    new_status: string;
    actor_id: string | null;
    actor_role: string;
    reason: string | null;
    metadata_json: string | null;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    entityType: r.entity_type,
    entityId: r.entity_id,
    previousStatus: r.previous_status,
    newStatus: r.new_status,
    actorId: r.actor_id,
    actorRole: r.actor_role,
    reason: r.reason,
    metadata: r.metadata_json ? (JSON.parse(r.metadata_json) as Record<string, unknown>) : null,
    createdAt: r.created_at,
  }));
}

export function recordIntegrationEvent(
  db: DbInstance,
  params: {
    provider: string;
    eventType: string;
    idempotencyKey?: string | null;
    requestSummary?: Record<string, unknown> | null;
    responseSummary?: Record<string, unknown> | null;
    status: 'succeeded' | 'failed' | 'simulated' | 'unavailable';
    errorCode?: string | null;
  }
): void {
  db.prepare(`
    INSERT INTO integration_events (
      id, provider, event_type, idempotency_key,
      request_summary_json, response_summary_json, status, error_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('int'),
    params.provider,
    params.eventType,
    params.idempotencyKey ?? null,
    params.requestSummary ? JSON.stringify(params.requestSummary) : null,
    params.responseSummary ? JSON.stringify(params.responseSummary) : null,
    params.status,
    params.errorCode ?? null,
    new Date().toISOString()
  );
}

export function createNotification(
  db: DbInstance,
  params: {
    userId: string;
    title: string;
    message: string;
    category: 'reminder' | 'booking' | 'meal_pass' | 'operations' | 'exception';
    isSimulated?: boolean;
  }
): void {
  db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, category, is_simulated, read_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    newId('notif'),
    params.userId,
    params.title,
    params.message,
    params.category,
    params.isSimulated === false ? 0 : 1,
    new Date().toISOString()
  );
}

export function checkIdempotency(
  db: DbInstance,
  key: string | undefined,
  scope: string,
  payload: unknown
): { hit: boolean; responseReference?: string; requestHash: string } {
  const requestHash = sha256Hex(JSON.stringify(payload));
  if (!key) return { hit: false, requestHash };
  const row = db
    .prepare(
      `SELECT request_hash, response_reference FROM idempotency_keys
       WHERE key = ? AND scope = ?`
    )
    .get(key, scope) as { request_hash: string; response_reference: string } | undefined;
  if (!row) return { hit: false, requestHash };
  if (row.request_hash !== requestHash) {
    throw new AppError(
      409,
      'IDEMPOTENCY_CONFLICT',
      'This idempotency key was already used with a different request payload.',
      { nextStep: 'Retry with a fresh request.' }
    );
  }
  return { hit: true, responseReference: row.response_reference, requestHash };
}

export function saveIdempotency(
  db: DbInstance,
  key: string | undefined,
  scope: string,
  requestHash: string,
  responseReference: string
): void {
  if (!key) return;
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  db.prepare(`
    INSERT OR IGNORE INTO idempotency_keys (key, scope, request_hash, response_reference, response_status, created_at, expires_at)
    VALUES (?, ?, ?, ?, 200, ?, ?)
  `).run(key, scope, requestHash, responseReference, now.toISOString(), expires.toISOString());
}
