import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, setup } from './flow';
import type { claim } from '../apps/api/mail';
type Messages = Awaited<ReturnType<typeof claim>>;
test('T13 T14 T15 T23 T24 private access, atomic confirmation, retry and uncertain delivery', async (t) => {
  const { db, call, paid, login, token } = await setup(t);
  const id = await paid();
  const path = 'owner/orders/' + id;
  await call(path, undefined, 401);
  await call('mail/claim', { limit: 5 }, 403);
  const mail = { authorization: 'Bearer ' + token + '-mail' };
  const next = () => call<Messages>('mail/claim', { limit: 5 }, 200, undefined, mail);
  const { jobs } = await next();
  assert.equal(jobs.length, 2);
  const [owner, buyer] = jobs;
  assert.ok(owner.plain.includes('/orders/' + id));
  assert.equal(buyer.attachment, '');
  const link = buyer.plain.split('#token=')[1].slice(0, 64);
  await call('access/exchange', { token: link });
  await call('access/exchange', { token: link }, 401);
  const status = await call('status');
  assert.doesNotMatch(JSON.stringify(status), /buyer@|90000|street/);
  await call('status?q=other', undefined, 403);
  const input = { reference: status.reference, email: sample.buyer.email };
  assert.deepEqual(
    await call('access/request', input, 202),
    await call('access/request', { ...input, email: 'absent@example.invalid' }, 202)
  );
  await login();
  const page = await call<{ items: { id: string }[]; nextCursor: string }>('owner/mail?limit=1');
  assert.equal(page.items.length, 1);
  const older = await call<{ items: { id: string }[] }>(
    'owner/mail?limit=1&cursor=' + encodeURIComponent(page.nextCursor)
  );
  assert.notEqual(older.items[0].id, page.items[0].id);
  await call('checkout', sample, 201);
  const unpaid = await db
    .prepare("SELECT id FROM orders WHERE state='awaiting_payment'")
    .first('id');
  await call('owner/orders/' + unpaid + '/confirm', { version: 1 }, 409);
  const results = await Promise.allSettled([
    call(path + '/confirm', { version: 2 }),
    call(path + '/confirm', { version: 2 }),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  await call(path + '/confirm', { version: 2 }, 409);
  const number = await db.prepare('SELECT number FROM receipts').first('number');
  assert.ok(number);
  const receipt = (await next()).jobs.find((j) => j.template === 'confirmed')!;
  assert.ok(receipt.subject.includes(String(number)));
  const ack = 'mail/' + receipt.id + '/ack';
  await call(ack, { lease: receipt.lease, outcome: 'retry', code: 'quota' }, 200, undefined, mail);
  assert.equal((await call('owner/summary')).mailIssues, 1);
  assert.equal((await next()).jobs.length, 0);
  await db.exec("UPDATE mail SET next_at='2000-01-01' WHERE state='queued'");
  const retry = (await next()).jobs[0];
  assert.equal(retry.attachment, receipt.attachment);
  await call(ack, { lease: retry.lease, outcome: 'review' }, 200, undefined, mail);
  await call('owner/mail/' + retry.id + '/resend', { reason: 'Checked test inbox' }, 202);
  const resend = (await next()).jobs[0];
  assert.equal(resend.attachment, receipt.attachment);
  assert.equal(await db.prepare('SELECT count(*) n FROM receipts').first('n'), 1);
  await call(path + '/start', { version: 3 });
  await call(path + '/pack', { version: 4 });
});
