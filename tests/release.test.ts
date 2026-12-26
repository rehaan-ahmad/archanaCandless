import test from 'node:test';
import assert from 'node:assert/strict';
import { storageAlert } from '../apps/api/content';
test('T21 show warning and critical quota alerts at the configured thresholds', () => {
  assert.equal(storageAlert(74), null);
  assert.match(storageAlert(75)!, /warning/);
  assert.match(storageAlert(90)!, /Critical/);
  assert.match(storageAlert(100)!, /paused/);
});
import { sample, setup } from './flow';
test('T22 T30 keep settings private and reconcile existing payments while paused', async (t) => {
  const { call, login, db } = await setup(t);
  const first = await call('checkout', sample, 201, 'original');
  await login();
  const put = (path: string, data: object, status = 200) =>
    call('owner/' + path, data, status, undefined, {}, 'PUT');
  const settings = { paused: true, originPin: '110001', version: 1 };
  await put('settings', { ...settings, originPin: '012345' }, 422);
  await put('settings', settings);
  await put('settings', settings, 409);
  assert.equal((await call('owner/settings')).originPin, '110001');
  await call('content/store-settings', undefined, 404);
  await put('content/store-settings', {}, 404);
  await call('checkout', sample, 409);
  await call('catalogue');
  assert.equal(
    (await call('checkout', sample, 200, 'original')).providerOrderId,
    first.providerOrderId
  );
  await call('checkout/local', {});
  assert.equal((await call('checkout/state')).state, 'awaiting_confirmation');
  const summary = await call('owner/summary');
  assert.equal(summary.paused, true);
  assert.equal(summary.product, 109600);
  assert.equal(await db.prepare('SELECT count(*) n FROM payments').first('n'), 1);
  assert.equal(await db.prepare('SELECT count(*) n FROM receipts').first('n'), 0);
  await put('settings', { ...settings, version: 2, paused: false });
  const draft = {
    expectedVersion: 0,
    body: { title: 'New terms', text: 'Test changes' },
    publish: false,
  };
  await put('content/terms', draft);
  assert.equal((await call('content/terms')).version, 0);
  const pages = await call<{ items: { section: string; version: number }[] }>(
    'owner/content?q=terms'
  );
  assert.equal(pages.items[0].version, 1);
  await put('content/terms', draft, 409);
  await put('content/terms', { ...draft, expectedVersion: 1, publish: true });
  assert.equal((await call('content/terms')).version, 2);
  await call('checkout', sample, 409);
  await call('checkout', { ...sample, policyVersion: 'test-3' }, 201);
  assert.equal(
    await db
      .prepare('SELECT policy_version FROM orders WHERE reference=?')
      .bind(first.reference)
      .first('policy_version'),
    'test-1'
  );
});
