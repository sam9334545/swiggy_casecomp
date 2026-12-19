import type { DbInstance } from '../../db/database.js';
import { newId, shortCode } from '../../lib/crypto.js';
import type { PaymentRecord } from '../../../shared/types.js';

export interface ProcessPaymentInput {
  studentId: string;
  orderId?: string | null;
  mealPassId?: string | null;
  amountMinor: number;
  currency?: string;
  simulateFailure?: boolean;
  failureReason?: string;
}

/**
 * Simulated payment adapter for prototype demo mode.
 * Clearly marks every payment record with `is_simulated = 1` and `provider = 'demo_payments'`.
 */
export function processDemoPayment(db: DbInstance, input: ProcessPaymentInput): PaymentRecord {
  const nowIso = new Date().toISOString();
  const id = newId('pay');
  const failed = Boolean(input.simulateFailure);
  const status = failed ? 'failed' : 'succeeded';
  const providerPaymentId = failed ? null : shortCode('DEMO-TXN');
  const failureReason = failed
    ? input.failureReason || 'Simulated payment decline for demo testing.'
    : null;

  db.prepare(`
    INSERT INTO payments (
      id, student_id, order_id, meal_pass_id, provider, provider_payment_id,
      amount_minor, currency, status, is_simulated, failure_reason, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'demo_payments', ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    id,
    input.studentId,
    input.orderId ?? null,
    input.mealPassId ?? null,
    providerPaymentId,
    input.amountMinor,
    input.currency ?? 'INR',
    status,
    failureReason,
    nowIso,
    nowIso
  );

  return {
    id,
    studentId: input.studentId,
    orderId: input.orderId ?? null,
    mealPassId: input.mealPassId ?? null,
    provider: 'demo_payments',
    providerPaymentId,
    amountMinor: input.amountMinor,
    currency: input.currency ?? 'INR',
    status,
    isSimulated: true,
    failureReason,
    createdAt: nowIso,
  };
}
