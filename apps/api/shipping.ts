import { z } from 'zod';
import { now, digest } from './access';
import {
  sql,
  field,
  version,
  operation,
  job,
  uid,
  body,
  conflict,
  missing,
  deny,
  audit,
  type DB,
} from './business';
import { guard, order } from './orders';
import { fixture, settle } from './payments';
import { CatalogueError } from './editor';
const action = z.strictObject({ version });
const quote = action.extend({
  carrier: field,
  service: field,
  grams: version,
  lengthMm: version,
  widthMm: version,
  heightMm: version,
  postagePaise: version,
  transitDays: version.max(365),
  quoteFile: field,
  method: z.enum(['direct', 'razorpay']),
});
const commands = {
  prepareQuote: quote,
  requestShipment: action,
  withdrawShipment: action,
  verifydirectShipment: action.extend({ courierReference: field, evidenceFile: field }),
  dispatchShipment: action.extend({ invoiceFile: field, tracking: field }),
  deliverOrder: action,
  cancelOrder: action.extend({ reason: field }),
};
export const isShipping = (key: string): key is keyof typeof commands =>
  Object.hasOwn(commands, key);
const pending = "state IN ('quoted','requested')";
async function distinctDocument(db: DB, order: string, id: string, quote: string) {
  await file(db, order, id);
  const same = await sql(db)(
    "SELECT 1 FROM operations a JOIN operations b ON a.request_digest=b.request_digest WHERE a.scope='private-file' AND b.scope=a.scope AND a.resource_id=? AND b.resource_id=a.resource_id AND a.key=? AND b.key=?",
    order,
    id,
    quote
  ).first();
  if (same) throw conflict('Attach a separate courier document. This file matches the quote.');
}
async function file(db: DB, order: string, id: string) {
  if (
    !(await sql(db)(
      "SELECT 1 FROM operations WHERE scope='private-file' AND key=? AND resource_id=?",
      id,
      order
    ).first())
  )
    throw new CatalogueError(422, 'Attach a private document for this order.');
}
export function indiaDay(time = Date.now()) {
  return new Date(time + 330 * 60000).toISOString().slice(0, 10);
}
export async function shipping(
  db: DB,
  req: Request,
  type: keyof typeof commands,
  target: string,
  trace: string
) {
  const input = await body(
    req,
    z.union([
      quote,
      commands.verifydirectShipment,
      commands.dispatchShipment,
      commands.cancelOrder,
      action,
    ])
  );
  if (!commands[type].safeParse(input).success)
    throw new CatalogueError(422, 'Check shipment details.');
  const op = await operation(db, req, type + '/' + target, input);
  const prior = await op.replay();
  if (prior) return { data: prior, status: 200 };
  const s = sql(db);
  const id = type.endsWith('Shipment')
    ? await s('SELECT order_id FROM shipments WHERE id=?', target).first<string>('order_id')
    : target;
  if (!id) throw missing();
  const o = await order(db, id),
    sh = o.shipment;
  if (o.version !== input.version || (type.endsWith('Shipment') && target !== sh?.id))
    throw conflict();
  if (
    ['prepareQuote', 'requestShipment', 'verifydirectShipment', 'dispatchShipment'].includes(
      type
    ) &&
    o.payments.some(
      (p) =>
        p.state === 'captured' &&
        o.refunds
          .filter((r) => r.payment_id === p.id && r.state !== 'failed')
          .reduce((sum, r) => sum + r.paise, 0) >= p.amount_paise
    )
  )
    throw conflict('This payment was fully refunded. Check the order before fulfilment.');
  const batch = [guard(db, id, input.version, type, trace)];
  let state = o.state,
    resource = target,
    orderState = o.state;
  if ('grams' in input) {
    if (o.state !== 'packed' || sh) throw conflict('Withdraw the unpaid quote first.');
    await file(db, id, input.quoteFile);
    const rev = await s(
      'SELECT coalesce(max(rev),0)+1 n FROM shipments WHERE order_id=?',
      id
    ).first<number>('n');
    const origin = await s(
      "SELECT json_extract(body,'$.originPin') pin FROM content WHERE section='store-settings' AND published=1"
    ).first('pin');
    const dimensions = {
      lengthMm: input.lengthMm,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      transitDays: input.transitDays,
      originPin: origin,
      destinationPin: o.buyer.pin,
      eta: indiaDay(Date.now() + input.transitDays * 86400000),
    };
    resource = uid();
    state = 'quoted';
    batch.push(
      s(
        "INSERT INTO shipments(id,order_id,rev,carrier,service,grams,measurements,postage,method,state,quote_file) VALUES(?,?,?,?,?,?,?,?,?,'quoted',?)",
        resource,
        id,
        rev,
        input.carrier,
        input.service,
        input.grams,
        JSON.stringify(dimensions),
        input.postagePaise,
        input.method,
        input.quoteFile
      )
    );
    if (dimensions.eta > o.due_date) batch.push(job(db, id, 'deadline', resource, 'owner'));
  } else if (type === 'requestShipment') {
    if (sh?.state !== 'quoted' || o.state !== 'packed') throw conflict();
    state = 'requested';
    batch.push(s("UPDATE shipments SET state='requested' WHERE id=?", target));
    if (sh.method === 'razorpay') {
      batch.push(
        s(
          "INSERT INTO payments(id,order_id,purpose,shipment_id,amount_paise,provider_link,state,breakdown) VALUES(?,?,'shipping',?,?,?,'pending',?)",
          uid(),
          id,
          target,
          sh.postage,
          'link_test_' + uid(),
          JSON.stringify({
            expires: new Date(Date.now() + 86400000).toISOString(),
            revision: sh.rev,
            partial: false,
          })
        )
      );
    } else {
      // Simulated courier confirmation is scoped to one quote and exact amount.
      batch.push(
        s(
          "INSERT INTO operations VALUES('courier-fixture',?,?,?,?,?)",
          'direct-' + target,
          String(sh.postage),
          target,
          'verified',
          now()
        )
      );
    }
    batch.push(job(db, id, 'shipping.request', target));
  } else if (type === 'withdrawShipment' || 'reason' in input) {
    const cancel = 'reason' in input;
    if (cancel) {
      if (['dispatched', 'delivered', 'cancelled'].includes(o.state)) throw conflict();
      orderState = 'cancelled';
      batch.push(
        audit(db, 'cancel ' + input.reason, id, uid()),
        s("UPDATE payments SET state='cancelled' WHERE order_id=? AND state='pending'", id)
      );
    } else if (!sh || !['quoted', 'requested'].includes(sh.state)) throw conflict();
    state = cancel ? 'cancelled' : 'replaced';
    if (sh && ['quoted', 'requested'].includes(sh.state)) {
      batch.push(
        s("UPDATE payments SET state='cancelled' WHERE shipment_id=? AND state='pending'", sh.id),
        s('UPDATE shipments SET state=? WHERE id=? AND ' + pending, state, sh.id)
      );
    }
  } else if ('courierReference' in input) {
    if (sh?.method !== 'direct' || sh.state !== 'requested' || o.state !== 'packed')
      throw conflict();
    await distinctDocument(db, id, input.evidenceFile, sh.quote_file);
    if (
      !(await s(
        "SELECT 1 FROM operations WHERE scope='courier-fixture' AND key=? AND resource_id=? AND request_digest=? AND state='verified'",
        input.courierReference,
        target,
        String(sh.postage)
      ).first())
    )
      throw deny();
    state = 'paid';
    batch.push(
      s(
        "UPDATE shipments SET state='paid',direct_ref=?,verified_at=? WHERE id=?",
        input.courierReference,
        now(),
        target
      ),
      audit(db, 'direct evidence ' + input.evidenceFile, id, uid()),
      job(db, id, 'shipping.paid', target, 'owner')
    );
  } else if ('invoiceFile' in input) {
    if (sh?.state !== 'paid' || o.state !== 'packed')
      throw conflict('Verify postage before dispatch.');
    await distinctDocument(db, id, input.invoiceFile, sh.quote_file);
    state = orderState = 'dispatched';
    batch.push(
      s(
        "UPDATE shipments SET state='dispatched',invoice_file=?,tracking=? WHERE id=?",
        input.invoiceFile,
        input.tracking,
        target
      ),
      job(db, id, 'dispatched', target)
    );
  } else {
    if (o.state !== 'dispatched' || sh?.state !== 'dispatched') throw conflict();
    state = orderState = 'delivered';
    batch.push(s("UPDATE shipments SET state='delivered' WHERE id=?", sh.id));
  }
  if (['replaced', 'cancelled', 'paid', 'dispatched', 'delivered'].includes(state))
    batch.push(
      s(
        "UPDATE mail SET state='cancelled' WHERE order_id=? AND template IN ('shipping.request','shipping.reminder','deadline') AND state='queued'",
        id
      )
    );
  batch.push(
    s(
      'UPDATE orders SET state=?,version=version+1,delivered_at=? WHERE id=? AND version=?',
      orderState,
      orderState === 'delivered' ? now() : null,
      id,
      input.version
    )
  );
  const data = await op.commit(batch, { id: resource, state, version: input.version + 1 });
  return { data, status: type === 'prepareQuote' ? 201 : type.endsWith('Shipment') ? 202 : 200 };
}
export async function payLink(db: DB, req: Request) {
  const { token, accept } = await body(req, z.strictObject({ token: field, accept: z.boolean() }));
  const s = sql(db);
  const row = await s(
    `SELECT p.id,p.amount_paise amount,p.state,o.reference FROM payments p JOIN shipments h ON h.id=p.shipment_id JOIN orders o ON o.id=p.order_id WHERE p.provider_link=? AND p.purpose='shipping' AND p.state IN ('pending','captured') AND h.state IN ('requested','paid') AND json_extract(p.breakdown,'$.expires')>?`,
    token,
    now()
  ).first<{ id: string; amount: number; state: string; reference: string }>();
  if (!row) throw missing();
  if (accept && row.state !== 'captured') {
    const payment = await fixture(db, row.id);
    const result = await settle(db, payment);
    if (result === 'review') throw conflict();
    row.state = 'captured';
  }
  return { amount: row.amount, state: row.state, reference: row.reference };
}
export async function verifyRefund(db: DB, id: string) {
  const s = sql(db);
  const r = await s(
    `SELECT r.*,p.order_id,p.provider_payment FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE r.id=? AND p.state='captured'`,
    id
  ).first<{ order_id: string; provider_payment: string; paise: number; state: string }>();
  if (!r) throw missing();
  if (r.state === 'processed') return;
  if (r.state !== 'pending') throw conflict('Check the refund status.');
  const ref = 'refund_test_' + id;
  const check = await digest([r.provider_payment, r.paise, id].join('/'));
  await s(
    "INSERT OR IGNORE INTO operations VALUES('refund-fixture',?,?,?,'processed',?)",
    ref,
    check,
    id,
    now()
  ).run();
  if (
    !(await s(
      "SELECT 1 FROM operations WHERE scope='refund-fixture' AND key=? AND request_digest=? AND resource_id=? AND state='processed'",
      ref,
      check,
      id
    ).first())
  )
    throw conflict();
  await db.batch([
    s(
      "UPDATE refunds SET state='processed',provider_ref=? WHERE id=? AND state='pending'",
      ref,
      id
    ),
    job(db, r.order_id, 'refund', id),
  ]);
}
export async function refund(db: DB, req: Request, payment: string, trace: string) {
  const input = await body(req, z.strictObject({ paise: version, reason: field }));
  const op = await operation(db, req, 'refund/' + payment, input);
  const s = sql(db),
    id = uid();
  let data = await op.replay();
  if (!data) {
    const insert = s(
      `INSERT INTO refunds(id,payment_id,paise,reason,created_at,state)
 VALUES(?,(SELECT id FROM payments p WHERE id=? AND state='captured' AND amount_paise>=?+coalesce((SELECT sum(paise) FROM refunds WHERE payment_id=p.id AND state!='failed'),0)),?,?,?,'pending')`,
      id,
      payment,
      input.paise,
      input.paise,
      input.reason,
      now()
    );
    // Reserve the balance and retire outstanding postage together, before provider verification.
    const fullyRefunded = `SELECT p.order_id FROM payments p WHERE p.id=? AND p.purpose='product'
 AND p.amount_paise=(SELECT sum(paise) FROM refunds WHERE payment_id=p.id AND state!='failed')`;
    data = await op.commit(
      [
        insert,
        s(
          `UPDATE payments SET state='cancelled' WHERE purpose='shipping' AND state='pending' AND order_id IN (${fullyRefunded})`,
          payment
        ),
        s(
          `UPDATE shipments SET state='cancelled' WHERE state IN ('quoted','requested') AND order_id IN (${fullyRefunded})`,
          payment
        ),
        s(
          `UPDATE mail SET state='cancelled' WHERE template IN ('shipping.request','shipping.reminder') AND state='queued' AND order_id IN (${fullyRefunded})`,
          payment
        ),
        s(
          'UPDATE orders SET version=version+1 WHERE id=(SELECT order_id FROM payments WHERE id=?)',
          payment
        ),
        s(
          "INSERT INTO audit(actor,action,resource,event_at,trace_id) SELECT 'owner','refund',order_id,?,? FROM payments WHERE id=?",
          now(),
          trace,
          payment
        ),
      ],
      { id, state: 'pending', version: 1 }
    );
  }
  await verifyRefund(db, data.id);
  return { id: data.id, state: 'processed', version: 1 };
}
export async function reminders(db: DB, time = Date.now()) {
  const s = sql(db),
    day = indiaDay(time);
  const active = await s(
    `SELECT o.id,o.due_date,h.id shipment,h.state,h.measurements FROM orders o LEFT JOIN shipments h ON o.id=h.order_id AND h.state NOT IN ('replaced','cancelled') WHERE o.state NOT IN ('delivered','cancelled','awaiting_payment')`
  ).all<{ id: string; due_date: string; state: string; measurements: string; shipment: string }>();
  for (const row of active.results) {
    if (
      row.due_date <= indiaDay(time + 5 * 86400000) ||
      (row.measurements && JSON.parse(row.measurements).eta > row.due_date)
    )
      await job(db, row.id, 'deadline', day, 'owner').run();
    if (
      row.state === 'requested' &&
      (await s(
        "SELECT 1 FROM mail WHERE order_id=? AND template='shipping.request' AND state='sent' AND sent_at<? AND instr(event_key,?)>0",
        row.id,
        new Date(time - 43200000).toISOString(),
        row.shipment
      ).first())
    )
      await job(db, row.id, 'shipping.reminder', row.shipment + '-' + day).run();
  }
}
