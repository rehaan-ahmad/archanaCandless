import { page } from './content';
import { z } from 'zod';
import { buyerSchema } from '@candles/domain';
import { priceRequest } from '@candles/contracts';
import { body, conflict, deny, field, limit, operation, sql, uid, type DB } from './business';
import { cookie, digest, grant, now, subject } from './access';
import { quote } from './catalogue';
import { reconcileCapture, type ProviderLookup } from './reconcile';

const checkout = priceRequest.extend({
  buyer: buyerSchema,
  policyVersion: field,
  accepted: z.literal(true),
});
const verification = z.strictObject({
  razorpay_order_id: field,
  razorpay_payment_id: field,
  razorpay_signature: field,
});
const encode = (v: string) => new TextEncoder().encode(v);
async function key(secret: string) {
  return crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}
export async function sign(secret: string, message: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), encode(message))),
    (v) => v.toString(16).padStart(2, '0')
  ).join('');
}
async function check(secret: string, message: string | ArrayBuffer, signature: string | null) {
  if (
    !signature ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !(await crypto.subtle.verify(
      'HMAC',
      await key(secret),
      new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16))),
      typeof message === 'string' ? encode(message) : message
    ))
  )
    throw deny();
}
export async function start(db: DB, request: Request) {
  limit('checkout');
  const input = await body(request, checkout);
  const op = await operation(db, request, 'checkout', input);
  let result = await op.replay();
  const replay = !!result;
  const s = sql(db);
  if (!result) {
    const terms = await page(db, 'terms');
    const policyVersion = 'test-' + (terms.version + 1);
    if (input.policyVersion !== policyVersion)
      throw conflict('Read and accept the updated test terms.');
    const priced = await quote(db, { lines: input.lines });
    const id = uid(),
      ref = 'AC-' + uid().slice(0, 12).toUpperCase(),
      time = now();
    // The mock provider creates one fixed reference in the same local transaction.
    const batch = [
      s(
        `INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state)
 VALUES(?,?,?,?,?,?,'awaiting_payment')`,
        id,
        ref,
        JSON.stringify(input.buyer),
        priced.productPaise,
        policyVersion,
        time
      ),
    ];
    for (const line of priced.lines)
      batch.push(
        s(
          `INSERT INTO lines VALUES(?,?,(SELECT id FROM products WHERE id=? AND current_rev=? AND hidden=0),?,?,?,?)`,
          id,
          uid(),
          line.productId,
          line.revision,
          line.revision,
          JSON.stringify(line),
          line.quantity,
          line.unitPaise
        )
      );
    batch.push(
      s(
        `INSERT INTO payments(id,order_id,purpose,amount_paise,provider_order,state)
 VALUES(?,(SELECT ? WHERE coalesce((SELECT version FROM content WHERE section='terms' AND published=1),0)=? AND NOT EXISTS(SELECT 1 FROM content WHERE section='store-settings' AND published=1 AND json_extract(body,'$.paused')=1)),'product',?,?,'pending')`,
        uid(),
        id,
        terms.version,
        priced.productPaise,
        'order_test_' + uid()
      )
    );
    if (
      await s(
        "SELECT 1 FROM content WHERE section='store-settings' AND published=1 AND json_extract(body,'$.paused')=1"
      ).first()
    )
      throw conflict('New orders are paused.');
    result = await op.commit(batch, { id, state: 'awaiting_payment', version: 1 });
  }
  const token = await grant(db, 'checkout', result.id);
  return {
    data: await state(db, result.id, await digest('csrf:' + token)),
    status: replay ? 200 : 201,
    cookie: cookie('checkout', token),
  };
}
export async function state(db: DB, id: string, csrfToken: string) {
  const row = await sql(db)(
    `SELECT o.reference,o.due_date dueDate,o.state,p.state paymentState,p.provider_order providerOrderId,p.amount_paise amountPaise,p.currency,p.fee_paise feePaise FROM orders o JOIN payments p ON o.id=p.order_id WHERE o.id=? AND p.purpose='product'`,
    id
  ).first();
  if (!row) throw deny();
  return { ...row, csrfToken, keyId: 'local-razorpay' };
}
type Evidence = Awaited<ReturnType<ProviderLookup>>;
// Local-only ledger. No browser-supplied amount, payment ID or capture time enters the provider.
export async function fixture(db: DB, intent: string) {
  const s = sql(db);
  const row = await s(
    "SELECT id,purpose,amount_paise amountPaise,currency,coalesce(provider_order,provider_link) reference FROM payments WHERE id=? AND state IN ('pending','captured')",
    intent
  ).first<Evidence>();
  if (!row) throw conflict('Payment unavailable.');
  const evidence = { ...row, id: 'pay_test_' + intent, capturedAt: now(), state: 'captured' };
  await s(
    "INSERT OR IGNORE INTO operations VALUES('fixture',?,'local',?,?,?)",
    evidence.id,
    intent,
    JSON.stringify(evidence),
    now()
  ).run();
  return evidence.id;
}
export async function settle(db: DB, payment: string) {
  const s = sql(db);
  const saved = await s(
    "SELECT resource_id,state FROM operations WHERE scope='fixture' AND key=?",
    payment
  ).first<{ resource_id: string; state: string }>();
  if (!saved) throw deny();
  const proof = JSON.parse(saved.state) as Evidence;
  if (
    proof.purpose === 'shipping' &&
    (await s("SELECT 1 FROM payments WHERE id=? AND state='cancelled'", saved.resource_id).first())
  ) {
    await s(
      "INSERT OR IGNORE INTO events VALUES(?, 'late.shipping',?,?,?,'review')",
      'late-' + payment,
      now(),
      proof.reference,
      await digest(saved.state)
    ).run();
    return 'review';
  }
  return reconcileCapture(db, saved.resource_id, payment, async () => proof);
}
const eventSchema = z.object({ event: field, paymentId: field.optional() });
export async function webhook(db: DB, request: Request, secret: string) {
  const raw = await request.arrayBuffer();
  await check(secret, raw, request.headers.get('x-razorpay-signature'));
  const id = request.headers.get('x-razorpay-event-id');
  if (!id || id.length > 200) throw deny();
  const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  const { event, paymentId } = eventSchema.parse(JSON.parse(text));
  const hash = await digest(text),
    s = sql(db);
  const prior = await s('SELECT body_digest,state FROM events WHERE event_id=?', id).first<{
    body_digest: string;
    state: string;
  }>();
  if (prior && prior.body_digest !== hash) throw conflict();
  if (prior) return { state: prior.state };
  let result = 'review';
  if (['payment.captured', 'order.paid', 'payment_link.paid'].includes(event) && paymentId)
    result = await settle(db, paymentId);
  if (event === 'payment.failed' && paymentId) {
    const existing = await s(
      "SELECT 1 FROM payments WHERE provider_payment=? AND state='captured'",
      paymentId
    ).first();
    if (existing) result = 'ignored';
  }
  await s(
    'INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?)',
    id,
    event,
    now(),
    paymentId ?? null,
    hash,
    result
  ).run();
  return { state: result };
}
export async function payment(db: DB, req: Request, operationId: string, secret: string) {
  const { id, csrfToken } = await subject(db, 'checkout', req);
  if (operationId === 'checkoutState') return state(db, id, csrfToken);
  if (req.headers.get('x-csrf-token') !== csrfToken) throw deny();
  const row = await sql(db)(
    "SELECT id,provider_order FROM payments WHERE order_id=? AND purpose='product'",
    id
  ).first<{ id: string; provider_order: string }>();
  if (!row) throw deny();
  if (operationId === 'simulate') {
    const { failure } = await body(req, z.strictObject({ failure: z.boolean().optional() }));
    if (failure) {
      await sql(db)(
        "INSERT INTO events VALUES(?, 'payment.failed',?,?,?,'failed')",
        uid(),
        now(),
        row.provider_order,
        await digest(row.provider_order)
      ).run();
      return { failed: true };
    }
    const paymentId = await fixture(db, row.id);
    const text = JSON.stringify({ event: 'payment.captured', paymentId });
    await webhook(
      db,
      new Request('http://localhost', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': await sign(secret + '-hook', text),
          'x-razorpay-event-id': 'capture-' + paymentId,
        },
        body: text,
      }),
      secret + '-hook'
    );
    return {
      razorpay_order_id: row.provider_order,
      razorpay_payment_id: paymentId,
      razorpay_signature: await sign(secret + '-checkout', row.provider_order + '|' + paymentId),
    };
  }
  const proof = await body(req, verification);
  if (
    proof.razorpay_order_id !== row.provider_order ||
    proof.razorpay_payment_id !== 'pay_test_' + row.id
  )
    throw deny();
  await check(
    secret + '-checkout',
    row.provider_order + '|' + proof.razorpay_payment_id,
    proof.razorpay_signature
  );
  const op = await operation(db, req, 'verify/' + id, proof);
  if (!(await op.replay())) {
    await settle(db, proof.razorpay_payment_id);
    await op.commit([], { id, state: 'captured', version: 1 });
  }
  return state(db, id, csrfToken);
}
