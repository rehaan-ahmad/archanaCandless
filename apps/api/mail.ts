import { reminders } from './shipping';
import { z } from 'zod';
import { digest, grant, now, random } from './access';
import { order } from './orders';
import {
  audit,
  body,
  conflict,
  field,
  job,
  missing,
  operation,
  sql,
  uid,
  type DB,
} from './business';
type Mail = {
  id: string;
  order_id: string;
  event_key: string;
  recipient_role: string;
  template: string;
  attempts: number;
  state: string;
};
const money = (paise: number) => '₹' + (paise / 100).toFixed(2);
async function message(db: DB, m: Mail, origin: string) {
  const o = await order(db, m.order_id),
    ref = o.reference;
  const owner = origin + '/orders/' + o.id;
  const status = async () =>
    origin.replace(/4$/, '3') + '/status#token=' + (await grant(db, 'tracking', o.id));
  const paid = money(o.product_paise);
  let subject = '',
    text = '',
    attachment = '';
  switch (m.template) {
    case 'paid.owner':
      subject = 'New paid order ' + ref;
      text =
        'Order ' +
        ref +
        ' needs your review. We received ' +
        paid +
        ' for ' +
        o.lines.reduce((n, l) => n + l.quantity, 0) +
        ' items. Delivery is due by ' +
        o.due_date +
        '. Open the order to check the customisation. ' +
        owner;
      break;
    case 'paid.buyer':
      subject = 'Payment received for ' + ref;
      text =
        'We received ' +
        paid +
        ' for order ' +
        ref +
        '. We will review your choices. We will email your receipt after confirmation. ' +
        (await status());
      break;
    case 'access':
      subject = 'View your order · ' + ref;
      text =
        'Open ' +
        (await status()) +
        ' to view order ' +
        ref +
        '. The link expires in 30 minutes. Request a new link if necessary.';
      break;
    case 'confirmed':
      if (!o.receipt) throw conflict();
      subject = 'अर्चना Candles · Receipt ' + o.receipt.number;
      text =
        'We confirmed order ' +
        ref +
        '. Your product receipt is attached. Delivery is due by ' +
        o.due_date +
        '. Shipping costs extra. We will weigh the packed parcel and email the courier charge before dispatch. ' +
        (await status());
      attachment = o.receipt.id;
      break;
    case 'shipping.request':
    case 'shipping.reminder': {
      const sh = o.shipment;
      if (!sh || sh.state !== 'requested' || !m.event_key.includes(sh.id)) throw conflict();
      const reminder = m.template === 'shipping.reminder';
      subject = (reminder ? 'Shipping payment pending · ' : 'Your parcel is ready · ') + ref;
      let instruction =
        'Use the simulated courier counter for ' + sh.carrier + ' with reference ' + ref + '.';
      if (sh.method === 'razorpay') {
        const link = await sql(db)(
          "SELECT provider_link FROM payments WHERE shipment_id=? AND state='pending' AND json_extract(breakdown,'$.expires')>?",
          sh.id,
          now()
        ).first<string>('provider_link');
        if (!link) throw conflict();
        instruction =
          'Pay ' +
          money(sh.postage) +
          ' through Razorpay at ' +
          origin.replace(/4$/, '3') +
          '/postage#token=' +
          link;
      }
      text =
        'We packed order ' +
        ref +
        '. The parcel weighs ' +
        sh.grams +
        ' g. ' +
        sh.carrier +
        ' quoted ' +
        money(sh.postage) +
        ' for ' +
        sh.service +
        '. See the attached quote. ' +
        instruction +
        ' Contact us if you need help.';
      attachment = sh.quote_file;
      break;
    }
    case 'shipping.paid':
      if (!o.shipment) throw conflict();
      subject = 'Postage verified · ' + ref;
      text =
        'We verified ' +
        money(o.shipment.postage) +
        ' for ' +
        ref +
        '. Open ' +
        owner +
        ' to prepare dispatch.';
      break;
    case 'dispatched':
      if (!o.shipment?.invoice_file) throw conflict();
      subject = 'Your order is on its way · ' + ref;
      text =
        'We sent ' +
        ref +
        ' with ' +
        o.shipment.carrier +
        '. Track ' +
        o.shipment.tracking +
        ' at ' +
        (await status()) +
        '. The courier receipt is attached.';
      attachment = o.shipment.invoice_file;
      break;
    case 'refund': {
      const r = o.refunds.find((v) => m.event_key.includes(v.id) && v.state === 'processed');
      if (!r) throw conflict();
      subject = 'Refund processed · ' + ref;
      text =
        'We verified a refund of ' +
        money(r.paise) +
        ' for ' +
        ref +
        '. The refund reference is ' +
        r.provider_ref +
        '.';
      break;
    }
    case 'deadline':
      subject = 'Check delivery date · ' + ref;
      text = 'Order ' + ref + ' is due by ' + o.due_date + '. Check ' + o.state + ' in ' + owner;
      break;
    default:
      throw missing();
  }
  const plain = text + '\n\nअर्चना Candles · support@example.invalid';
  const html =
    '<p>' +
    plain
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\n', '<br>') +
    '</p>';
  return {
    id: m.id,
    template: m.template,
    role: m.recipient_role,
    recipient: m.recipient_role === 'owner' ? 'owner@example.invalid' : o.buyer.email,
    subject,
    plain,
    html,
    attachment,
    orderId: o.id,
  };
}
export async function claim(db: DB, size: number, origin: string) {
  const s = sql(db);
  await s(
    "UPDATE mail SET state='review',lease_digest=NULL,last_code='uncertain' WHERE state='leased' AND lease_until<=?",
    now()
  ).run();
  await s('DELETE FROM grants WHERE expires_at<=? OR revoked_at IS NOT NULL', now()).run();
  await reminders(db);
  const queue = await s(
    "SELECT * FROM mail WHERE state='queued' AND next_at<=? ORDER BY rowid LIMIT ?",
    now(),
    size
  ).all<Mail>();
  const jobs = [];
  for (const m of queue.results) {
    const lease = random();
    const changed = await s(
      "UPDATE mail SET state='leased',attempts=attempts+1,lease_until=?,lease_digest=? WHERE id=? AND state='queued' AND next_at<=?",
      new Date(Date.now() + 300000).toISOString(),
      await digest(lease),
      m.id,
      now()
    ).run();
    if (!changed.meta.changes) continue;
    try {
      jobs.push({ ...(await message(db, m, origin)), lease });
    } catch {
      await ack(db, m.id, { outcome: 'review', lease });
    }
  }
  return { jobs };
}
const result = z.strictObject({
  lease: field,
  outcome: z.enum(['sent', 'review', 'retry']),
  fileId: field.optional(),
  code: field.optional(),
});
export async function ack(db: DB, id: string, input: z.infer<typeof result>) {
  const s = sql(db),
    hash = await digest(input.lease);
  const m = await s(
    "SELECT * FROM mail WHERE id=? AND state='leased' AND lease_digest=? AND lease_until>?",
    id,
    hash,
    now()
  ).first<Mail>();
  if (!m) throw conflict('Check the delivery result before retrying.');
  const delay = [5, 30, 120][m.attempts - 1];
  const state = input.outcome === 'retry' ? (delay ? 'queued' : 'review') : input.outcome;
  if (state === 'sent' && m.template === 'confirmed') {
    const receipt = await s('SELECT id FROM receipts WHERE order_id=?', m.order_id).first('id');
    if (!receipt || input.fileId !== receipt) throw conflict('Receipt file required.');
  }
  const update = await s(
    "UPDATE mail SET state=?,lease_digest=NULL,lease_until=NULL,sent_at=?,next_at=?,last_code=? WHERE id=? AND state='leased' AND lease_digest=?",
    state,
    state === 'sent' ? now() : null,
    new Date(Date.now() + (delay ?? 0) * 60000).toISOString(),
    input.code ?? null,
    id,
    hash
  ).run();
  if (!update.meta.changes) throw conflict();
  return { jobId: id, state };
}
export async function mailWorker(db: DB, request: Request, id: string | undefined, origin: string) {
  if (id) return ack(db, id, await body(request, result));
  const { limit } = await body(request, z.strictObject({ limit: z.int().min(1).max(5) }));
  return claim(db, limit, origin);
}
export async function resend(db: DB, id: string, req: Request, trace: string) {
  const input = await body(req, z.strictObject({ reason: field }));
  const op = await operation(db, req, 'resend/' + id, input);
  const prior = await op.replay();
  if (prior) return { jobId: prior.id, state: prior.state };
  const m = await sql(db)('SELECT * FROM mail WHERE id=?', id).first<Mail>();
  if (!m || !['sent', 'review'].includes(m.state)) throw conflict();
  const key = uid();
  if (
    m.template === 'shipping.request' ||
    m.template === 'shipping.reminder' ||
    m.template === 'refund'
  )
    throw conflict('Check the current payment or refund first.');
  const insert = job(db, m.order_id, m.template, key, m.recipient_role, key);
  const saved = await op.commit([audit(db, 'resend ' + input.reason, m.order_id, trace), insert], {
    id: key,
    state: 'queued',
    version: 1,
  });
  return { jobId: saved.id, state: saved.state };
}
