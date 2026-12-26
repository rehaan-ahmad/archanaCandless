import type { D1Database } from '@cloudflare/workers-types';
import { paise } from '@candles/domain';

// This boundary accepts a server-side provider lookup. Never pass callback JSON here.
export type ProviderLookup = (paymentId: string) => Promise<{
  id: string;
  purpose: 'product' | 'shipping';
  reference: string;
  state: string;
  amountPaise: number;
  currency: string;
  capturedAt: string;
}>;

// No public route calls this until Razorpay signature verification is available.
export async function reconcileCapture(
  db: D1Database,
  intentId: string,
  paymentId: string,
  lookup: ProviderLookup
) {
  const evidence = await lookup(paymentId);
  const time = new Date(evidence.capturedAt);
  if (
    !paymentId.trim() ||
    evidence.id !== paymentId ||
    evidence.state !== 'captured' ||
    evidence.currency !== 'INR' ||
    !evidence.reference.trim() ||
    !paise.positive().safeParse(evidence.amountPaise).success ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(evidence.capturedAt) ||
    !Number.isFinite(time.getTime()) ||
    time.toISOString() !== evidence.capturedAt.replace(/:(\d{2})Z$/, ':$1.000Z')
  )
    throw Error('Invalid capture evidence');

  // Check the provider reference and amount in the write, not in a separate read.
  const matched = `id=? AND purpose=? AND amount_paise=? AND currency='INR'
 AND (CASE purpose WHEN 'product' THEN provider_order ELSE provider_link END)=?`;
  const values = [intentId, evidence.purpose, evidence.amountPaise, evidence.reference];
  const update = db
    .prepare(
      `UPDATE payments SET state='captured',provider_payment=?,captured_at=?
 WHERE ${matched} AND state IN ('created','pending','review')`
    )
    .bind(paymentId, evidence.capturedAt, ...values);
  const existing = db
    .prepare(
      `SELECT id FROM payments WHERE ${matched} AND state='captured' AND provider_payment=? AND captured_at=?`
    )
    .bind(...values, paymentId, evidence.capturedAt);
  const [write, verified] = await db.batch([update, existing]);
  if (!verified.results.length) throw Error('Capture does not match intent');
  return write.meta.changes ? 'captured' : 'replay';
}
