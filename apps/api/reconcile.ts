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

// Call only after provider authentication.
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
  const notices =
    evidence.purpose === 'product'
      ? ['owner', 'buyer'].map((role) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO mail(id,order_id,event_key,template,recipient_role,state,next_at)
 SELECT ?,order_id,order_id||?, ?,?,'queued',? FROM payments WHERE id=? AND provider_payment=? AND state='captured'`
            )
            .bind(
              crypto.randomUUID(),
              '/paid.' + role,
              'paid.' + role,
              role,
              new Date().toISOString(),
              intentId,
              paymentId
            )
        )
      : [
          db
            .prepare(
              "UPDATE orders SET version=version+1 WHERE id=(SELECT p.order_id FROM payments p JOIN shipments s ON s.id=p.shipment_id WHERE p.id=? AND p.state='captured' AND p.provider_payment=? AND s.state='requested')"
            )
            .bind(intentId, paymentId),
          db
            .prepare(
              "UPDATE shipments SET state='paid',verified_at=? WHERE state='requested' AND id=(SELECT shipment_id FROM payments WHERE id=? AND state='captured' AND provider_payment=?)"
            )
            .bind(evidence.capturedAt, intentId, paymentId),
          db
            .prepare(
              "INSERT OR IGNORE INTO mail(id,order_id,event_key,template,recipient_role,state,next_at) SELECT ?,order_id,shipment_id||'/paid','shipping.paid','owner','queued',? FROM payments WHERE id=? AND state='captured' AND provider_payment=?"
            )
            .bind(crypto.randomUUID(), new Date().toISOString(), intentId, paymentId),
          db
            .prepare(
              "UPDATE mail SET state='cancelled' WHERE template IN ('shipping.request','shipping.reminder') AND state='queued' AND order_id=(SELECT order_id FROM payments WHERE id=? AND state='captured' AND provider_payment=?)"
            )
            .bind(intentId, paymentId),
        ];
  const [write, verified] = await db.batch([update, existing, ...notices]);
  if (!verified.results.length) throw Error('Capture does not match intent');
  return write.meta.changes ? 'captured' : 'replay';
}
