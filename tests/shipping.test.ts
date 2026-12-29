import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { setup } from './flow';
import { fixture, settle } from '../apps/api/payments';
import { reminders, verifyRefund } from '../apps/api/shipping';
import { saveEvidence, readEvidence } from '../scripts/evidence';
import type { OrderView } from '../apps/api/orders';
test('T16–T20 T24 T26 T27 two delivery methods, late evidence and partial refunds', async (t) => {
  const { call, db, paid, login } = await setup(t);
  await login();
  const png = await sharp('apps/store/images/jar-0.webp').resize(40).png().toBuffer();
  for (const method of ['razorpay', 'direct']) {
    const id = await paid(),
      path = 'owner/orders/' + id;
    const inspect = () => call<OrderView>(path);
    const due = (await inspect()).due_date;
    await call(path + '/confirm', { version: 2 });
    await call(path + '/start', { version: 3 });
    await call(path + '/pack', { version: 4 });
    await assert.rejects(saveEvidence(db, id, 'application/pdf', Buffer.from('fake'), false));
    const file = async (width = 40) =>
      saveEvidence(
        db,
        id,
        'image/png',
        width === 40 ? png : await sharp(png).resize(width).png().toBuffer(),
        false
      );
    const quoteFile = await file(),
      invoiceFile = await file(30);
    await assert.rejects(readEvidence(db, 'other', quoteFile, false));
    const info = {
      method,
      carrier: 'India Post',
      service: 'Test',
      lengthMm: 100,
      widthMm: 200,
      heightMm: 155,
      grams: 1250,
      postagePaise: 12500,
      transitDays: 16,
      quoteFile,
      version: 5,
    };
    const old = await call(path + '/quotes', info, 201);
    assert.equal((await inspect()).shipment?.grams, 1250);
    const oldPath = 'owner/shipments/' + old.id;
    await call(oldPath + '/request', { version: 6 }, 202);
    const late = await db
      .prepare('SELECT id,provider_link FROM payments WHERE shipment_id=?')
      .bind(old.id)
      .first<{ id: string; provider_link: string }>();
    const capture = late ? await fixture(db, late.id) : null;
    await call(oldPath + '/withdraw', { version: 7 }, 202);
    const current = await call(
      path + '/quotes',
      { ...info, carrier: 'DTDC', version: 8, transitDays: 2 },
      201
    );
    const sh = 'owner/shipments/' + current.id;
    await call(sh + '/request', { version: 9 }, 202, 'link' + id);
    await call(sh + '/request', { version: 9 }, 200, 'link' + id);
    await call(sh + '/request', { version: 10 }, 409);
    await call(sh + '/dispatch', { version: 10, invoiceFile, tracking: 'TEST' }, 409);
    await reminders(db, Date.now() + 10 * 86400000);
    assert.ok(
      (await inspect()).mail.some((j) => j.template === 'deadline' && j.state === 'queued')
    );
    if (late && capture) {
      assert.equal(await settle(db, capture), 'review');
      await call('local-postage', { token: late.provider_link, accept: true }, 404);
      const token = await db
        .prepare('SELECT provider_link FROM payments WHERE shipment_id=?')
        .bind(current.id)
        .first('provider_link');
      for (let i = 0; i < 2; i++)
        assert.equal((await call('local-postage', { token, accept: true })).state, 'captured');
    } else {
      const evidenceFile = await file(35);
      await call(
        sh + '/verify-direct',
        { version: 10, evidenceFile: await file(), courierReference: 'direct-' + current.id },
        409
      );
      await call(
        sh + '/verify-direct',
        { version: 10, evidenceFile, courierReference: 'unsupported' },
        403
      );
      await call(
        sh + '/verify-direct',
        { version: 10, evidenceFile, courierReference: 'direct-' + current.id },
        202
      );
    }
    const verified = await inspect();
    assert.equal(verified.shipment?.state, 'paid');
    assert.equal(verified.version, 11);
    await call(sh + '/withdraw', { version: 10 }, 409);
    assert.equal(
      verified.payments
        .filter((p) => p.state === 'captured')
        .reduce((n, p) => n + p.amount_paise, 0),
      method === 'direct' ? 109600 : 122100
    );
    await call(
      sh + '/dispatch',
      { version: verified.version, invoiceFile: await file(), tracking: 'TEST' },
      409
    );
    await call(sh + '/dispatch', { version: verified.version, invoiceFile, tracking: 'TEST' }, 202);
    await call(path + '/deliver', { version: verified.version + 1 });
    const delivered = await inspect();
    assert.equal(delivered.due_date, due);
    assert.ok(delivered.delivered_at);
    const refund =
      'owner/payments/' + delivered.payments.find((p) => p.purpose === 'product')!.id + '/refunds';
    const partial = { paise: 60000, reason: 'Test' };
    const result = await Promise.allSettled([
      call(refund, partial, 202),
      call(refund, partial, 202),
    ]);
    assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1);
    await call(refund, partial, 409);
    const updated = await inspect();
    assert.equal(updated.refunds.length, 1);
    await verifyRefund(db, updated.refunds[0].id);
    assert.equal((await inspect()).receipt?.number, delivered.receipt?.number);
    assert.equal((await inspect()).mail.filter((m) => m.template === 'refund').length, 1);
  }
});

test('T17 T27 full product refund retires unpaid postage and blocks a new quote', async (t) => {
  const { db, login, call, paid } = await setup(t);
  await login();
  const id = await paid();
  const path = 'owner/orders/' + id;
  await call(path + '/confirm', { version: 2 });
  await call(path + '/start', { version: 3 });
  await call(path + '/pack', { version: 4 });
  const bytes = await sharp('apps/store/images/jar-0.webp').resize(32).png().toBuffer();
  const quoteFile = await saveEvidence(db, id, 'image/png', bytes, false);
  const quote = {
    version: 5,
    method: 'razorpay',
    carrier: 'India Post',
    service: 'Local',
    grams: 1250,
    lengthMm: 100,
    widthMm: 100,
    heightMm: 150,
    transitDays: 3,
    postagePaise: 12500,
    quoteFile,
  };
  const shipment = await call(path + '/quotes', quote, 201);
  await call('owner/shipments/' + shipment.id + '/request', { version: 6 }, 202);
  const token = await db
    .prepare('SELECT provider_link FROM payments WHERE shipment_id=?')
    .bind(shipment.id)
    .first('provider_link');
  const original = await call<OrderView>(path);
  const product = original.payments.find((p) => p.purpose === 'product')!;
  const url = 'owner/payments/' + product.id + '/refunds';
  const input = { paise: product.amount_paise, reason: 'Synthetic full refund' };
  const first = await call(url, input, 202, 'full');
  assert.equal((await call(url, input, 202, 'full')).id, first.id);
  await call('local-postage', { token, accept: true }, 404);
  const updated = await call<OrderView>(path);
  assert.equal(updated.version, original.version + 1);
  assert.equal(updated.refunds.length, 1);
  assert.equal(updated.shipment, null);
  assert.equal(updated.mail.find((m) => m.template === 'shipping.request')?.state, 'cancelled');
  assert.equal(updated.receipt?.number, original.receipt?.number);
  assert.equal(updated.due_date, original.due_date);
  await call(path + '/quotes', { ...quote, version: updated.version }, 409);
});
