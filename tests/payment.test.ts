import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, sample } from './flow';
import { sign } from '../apps/api/payments';
test('T09 T10 T11 T12 T26 verify before capture, retry, duplicate and late events', async (t) => {
  const { call, db, token } = await setup(t);
  await call('checkout', { ...sample, accepted: false }, 422);
  await call('checkout', { ...sample, buyer: { ...sample.buyer, pin: '011111' } }, 422);
  await call('checkout', { ...sample, feePaise: 1 }, 422);
  const first = await call('checkout', sample, 201, 'lost-response');
  const again = await call('checkout', sample, 200, 'lost-response');
  assert.equal(first.providerOrderId, again.providerOrderId);
  assert.equal(first.amountPaise, 109600);
  assert.equal(first.feePaise, 0);
  await call(
    'checkout',
    { ...sample, lines: [{ ...sample.lines[0], quantity: 1 }] },
    409,
    'lost-response'
  );
  await call(
    'checkout/verify',
    {
      razorpay_order_id: first.providerOrderId,
      razorpay_payment_id: 'wrong',
      razorpay_signature: 'bad',
    },
    403
  );
  await call('hooks/razorpay', { event: 'payment.captured' }, 403);
  assert.equal((await call('checkout/state')).state, 'awaiting_payment');
  const proof = await call('checkout/local', {});
  const captured = await call('checkout/state');
  assert.equal(captured.state, 'awaiting_confirmation');
  await call('checkout/verify', { ...proof, razorpay_signature: 'bad' }, 403);
  await call('checkout/verify', proof);
  for (const event of ['order.paid', 'order.paid', 'payment.failed']) {
    const data = { event, paymentId: proof.razorpay_payment_id };
    await call('hooks/razorpay', data, 200, undefined, {
      'x-razorpay-signature': await sign(token + '-hook', JSON.stringify(data)),
      'x-razorpay-event-id': event,
    });
  }
  assert.equal((await call('checkout/state')).dueDate, captured.dueDate);
  for (const [table, n] of Object.entries({
    payments: 1,
    orders: 1,
    receipts: 0,
    mail: 2,
    events: 3,
  }))
    assert.equal(await db.prepare('SELECT count(*) n FROM ' + table).first('n'), n);
});
test('T21 storage limit blocks a valid checkout', async (t) => {
  const { call, db, login } = await setup(t, true);
  await call('checkout', sample, 503);
  await call('local-postage', { token: 'synthetic', accept: true }, 503);
  await call('owner/shipments/example/request', { version: 1 }, 401);
  await login();
  await call('owner/shipments/example/request', { version: 1 }, 503);
  assert.equal((await call('owner/summary')).storageFull, true);
  assert.equal(await db.prepare('SELECT count(*) n FROM payments').first('n'), 0);
});
