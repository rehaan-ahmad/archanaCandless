import { z } from 'zod';
import { type Buyer, type priceLine } from '@candles/domain';
import { now, exchange, subject } from './access';
import {
  body,
  sql,
  uid,
  conflict,
  missing,
  operation,
  job,
  version,
  field,
  limit,
  deny,
  type DB,
} from './business';
type Order = {
  id: string;
  reference: string;
  state: string;
  version: number;
  buyer: string;
  product_paise: number;
  captured_at: string;
  due_date: string;
  delivered_at: string;
};
type Payment = {
  id: string;
  purpose: string;
  amount_paise: number;
  state: string;
  provider_payment: string;
};
export async function order(db: DB, id: string) {
  const s = sql(db);
  const record = await s('SELECT * FROM orders WHERE id=?', id).first<Order>();
  if (!record) throw missing();
  const [lines, payments, receipt, shipment, mail, refunds, history] = await Promise.all([
    s('SELECT snapshot FROM lines WHERE order_id=? ORDER BY rowid', id).all<{ snapshot: string }>(),
    s(
      'SELECT id,purpose,amount_paise,state,provider_payment FROM payments WHERE order_id=?',
      id
    ).all<Payment>(),
    s('SELECT id,number,issued_at FROM receipts WHERE order_id=?', id).first<{
      id: string;
      number: string;
      issued_at: string;
    }>(),
    s(
      "SELECT * FROM shipments WHERE order_id=? AND state NOT IN ('cancelled','replaced')",
      id
    ).first<{
      id: string;
      state: string;
      rev: number;
      carrier: string;
      service: string;
      method: string;
      tracking: string;
      grams: number;
      measurements: string;
      postage: number;
      quote_file: string;
      invoice_file: string;
    }>(),
    s('SELECT id,template,state FROM mail WHERE order_id=?', id).all<{
      id: string;
      template: string;
      state: string;
    }>(),
    s(
      'SELECT r.id,r.payment_id,r.paise,r.state,r.provider_ref FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE p.order_id=?',
      id
    ).all<{ id: string; payment_id: string; paise: number; state: string; provider_ref: string }>(),
    s('SELECT action,event_at FROM audit WHERE resource=? ORDER BY id', id).all<{
      action: string;
      event_at: string;
    }>(),
  ]);
  return {
    ...record,
    buyer: JSON.parse(record.buyer) as Buyer,
    lines: lines.results.map((l) => JSON.parse(l.snapshot) as ReturnType<typeof priceLine>),
    payments: payments.results,
    receipt,
    shipment,
    mail: mail.results,
    refunds: refunds.results,
    history: history.results,
  };
}
export type OrderView = Awaited<ReturnType<typeof order>>;
export async function listOrders(db: DB, query: URLSearchParams, cursor: string) {
  const size = Number(query.get('limit') ?? 50);
  const state = query.get('state') ?? '';
  const rows = await sql(db)(
    `SELECT id,reference,state,product_paise,due_date,
 (SELECT json_extract(measurements,'$.eta') FROM shipments WHERE order_id=orders.id AND state NOT IN ('replaced','cancelled')) eta
 FROM orders WHERE (?='' OR state=?) AND instr(lower(reference),lower(?))>0 ORDER BY due_date IS NULL,due_date,id LIMIT ? OFFSET ?`,
    state,
    state,
    query.get('q') ?? '',
    size + 1,
    Number(cursor) || 0
  ).all();
  return {
    items: rows.results.slice(0, size),
    nextCursor: rows.results.length > size ? btoa(String(Number(cursor) + size)) : null,
  };
}
export function guard(db: DB, id: string, expected: number, action: string, trace: string) {
  return sql(db)(
    "INSERT INTO audit(actor,action,resource,event_at,trace_id) VALUES('owner',?,(SELECT id FROM orders WHERE id=? AND version=?),?,?)",
    action,
    id,
    expected,
    now(),
    trace
  );
}
const steps = {
  confirmOrder: ['awaiting_confirmation', 'confirmed', 'confirm'],
  startOrder: ['confirmed', 'making', 'start'],
  packOrder: ['making', 'packed', 'pack'],
} as const;
export async function transition(
  db: DB,
  req: Request,
  id: string,
  type: keyof typeof steps,
  trace: string
) {
  const input = await body(req, z.strictObject({ version }));
  const op = await operation(db, req, type + '/' + id, input);
  const prev = await op.replay();
  if (prev) return prev;
  const [from, state, action] = steps[type];
  const data = await order(db, id);
  if (
    data.version !== input.version ||
    data.state !== from ||
    data.refunds.some((r) => r.state !== 'failed')
  )
    throw conflict();
  const s = sql(db);
  const batch = [
    guard(db, id, input.version, action, trace),
    s(
      'UPDATE orders SET state=?,version=version+1,transition_id=? WHERE id=? AND version=?',
      state,
      trace,
      id,
      input.version
    ),
  ];
  let receipt: string | undefined;
  if (type === 'confirmOrder') {
    const payment = data.payments.find((p) => p.purpose === 'product' && p.state === 'captured');
    if (!payment || payment.amount_paise !== data.product_paise) throw conflict();
    const receiptId = uid();
    receipt = 'R-' + uid().slice(0, 12).toUpperCase();
    const snapshot = {
      reference: data.reference,
      lines: data.lines,
      paid: data.product_paise,
      paidAt: data.captured_at,
      due: data.due_date,
      payment: payment.provider_payment,
    };
    batch.push(
      s(
        'INSERT INTO receipts VALUES(?,?,?,?,?,NULL)',
        receiptId,
        id,
        receipt,
        now(),
        JSON.stringify(snapshot)
      ),
      job(db, id, 'confirmed', receiptId)
    );
  }
  return op.commit(batch, { id, version: input.version + 1, state, receipt });
}
export async function access(db: DB, request: Request, action: string) {
  limit('access', 60);
  if (action === 'requestLink') {
    limit('links', 10);
    const input = await body(
      request,
      z.strictObject({ reference: field, email: z.email().max(254) })
    );
    const id = await sql(db)(
      "SELECT id FROM orders WHERE reference=? AND lower(json_extract(buyer,'$.email'))=lower(?) AND captured_at IS NOT NULL",
      input.reference,
      input.email
    ).first<string>('id');
    if (id) await job(db, id, 'access', uid()).run();
    return { data: { state: 'requested' }, status: 202 };
  }
  if (action === 'exchangeToken') {
    const { token } = await body(request, z.strictObject({ token: field }));
    return { data: { state: 'accepted' }, status: 200, cookie: await exchange(db, token) };
  }
  if (new URL(request.url).search) throw deny();
  const { id } = await subject(db, 'status', request);
  const o = await order(db, id),
    s = o.shipment;
  return {
    status: 200,
    data: {
      reference: o.reference,
      state: o.state,
      dueDate: o.due_date,
      deliveredAt: o.delivered_at,
      contact: '•••' + o.buyer.phone.slice(-3),
      address: '•••' + o.buyer.pin.slice(-3),
      paymentSummary: o.payments
        .filter((p) => p.state === 'captured')
        .map((p) => ({ purpose: p.purpose, amountPaise: p.amount_paise })),
      refunds: o.refunds.map((r) => ({ paise: r.paise, state: r.state })),
      shipment: s
        ? {
            carrier: s.carrier,
            state: s.state,
            tracking: s.tracking,
            method: s.method,
            postage: s.postage,
          }
        : null,
      nextAction:
        s?.state === 'requested'
          ? 'Check the private shipping instructions.'
          : o.state === 'delivered'
            ? 'Delivery complete.'
            : 'Check your email for updates.',
    },
  };
}
