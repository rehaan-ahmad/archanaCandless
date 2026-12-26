import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runtime, migrate, seed } from '../scripts/runtime';
import { routes } from '@candles/contracts';
import { dueDate, paise } from '@candles/domain';
import { dates } from '../contracts/examples.json';
import { localAdapters } from '../apps/api/adapters';
test('T21 storage failure blocks both simulated payments', () => {
  const full = localAdapters(true);
  const local = localAdapters(false);
  for (const purpose of ['product', 'shipping'] as const) {
    assert.throws(() => full.createPayment(purpose, 100), /STORAGE_LIMIT/);
    assert.ok(local.createPayment(purpose, 100).startsWith('test_' + purpose));
  }
  assert.equal(full.payments.size, 0);
  local.sendMail('Test');
  assert.deepEqual(local.messages, ['Test']);
  assert.equal(local.image('test/rose').source, 'local-placeholder');
});
test('fixed capture clock and paise', () => {
  for (const { capture, due } of dates) {
    const clock = localAdapters(false, () => new Date(capture));
    assert.equal(dueDate(clock.now()), due);
  }
  for (const value of [-1, 0.1, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(paise.safeParse(value).success, false);
});
test('T25 live builds and seed requests fail before startup', () => {
  for (const args of [['scripts/build.ts'], ['scripts/local.ts', 'seed']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', ...args], {
      env: { ...process.env, ENVIRONMENT: 'live', USE_MOCKS: 'true' },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr.toString(), /Local mode required/);
  }
});
test('D1 migration, seed, route contracts and private sessions', async (t) => {
  assert.deepEqual(
    readFileSync('migrations/0001_initial.sql'),
    readFileSync('contracts/schema.sql')
  );
  const { mf, token, session } = await runtime();
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  for (let i = 0; i < 2; i++) {
    await migrate(db);
    await seed(db);
  }
  assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length, 0);
  const call = (path: string, audience = 'store', cookie = '', binding: string = token) =>
    mf.dispatchFetch('http://localhost/api/v1/' + path, {
      headers: { 'x-binding': binding, 'x-audience': audience, cookie },
    });
  assert.equal(routes.length, 47);
  for (const op of routes)
    assert.equal(
      op.audience,
      op.path.includes('/owner/') ? 'owner' : /\/(hooks|mail)\//.test(op.path) ? 'worker' : 'store'
    );
  assert.equal((await call('catalogue', 'store', '', 'spoof')).status, 403);
  assert.equal((await call('catalogue?limit=51')).status, 422);
  const response = await call('catalogue?limit=1');
  assert.equal(response.status, 200);
  assert.deepEqual(((await response.json()) as { data: unknown }).data, {
    items: [{ id: 'p01', slug: 'rose-jar', revision: 3, name: 'Rose jar', basePaise: 49900 }],
    nextCursor: null,
  });
  for (const path of ['owner/summary', 'owner/mail']) {
    assert.equal((await call(path)).status, 403);
    assert.equal((await call(path, 'owner')).status, 401);
    const result = await call(path, 'owner', 'owner_session=' + session);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await call('hooks/razorpay', 'worker')).status, 403);
});
