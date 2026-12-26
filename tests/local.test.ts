import test from 'node:test';
import assert from 'node:assert/strict';

import { spawnSync } from 'node:child_process';
import { runtime, migrate, seed } from '../scripts/runtime';
import { routes } from '@candles/contracts';
import { dueDate, paise } from '@candles/domain';
import { dates, cases } from '../contracts/examples.json';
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
  const { mf, token, ownerCode } = await runtime();
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  for (let i = 0; i < 2; i++) {
    await migrate(db);
    await seed(db);
  }
  assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length, 0);
  const call = (path: string, audience = 'store', cookie = '', binding: string = token) =>
    mf.dispatchFetch('http://localhost:5174/api/v1/' + path, {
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
  const { data } = (await response.json()) as {
    data: { items: { id: string; price: number }[]; nextCursor: string };
  };
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].price, 49900);
  assert.ok(data.nextCursor);
  const next = await call('catalogue?cursor=' + encodeURIComponent(data.nextCursor));
  assert.equal(((await next.json()) as { data: { items: unknown[] } }).data.items.length, 3);
  const price = async (selection: object) => {
    const result = await mf.dispatchFetch('http://localhost:5173/api/v1/price', {
      method: 'POST',
      headers: { 'x-binding': token, 'x-audience': 'store', 'content-type': 'application/json' },
      body: JSON.stringify({ lines: [{ productId: 'p01', revision: 3, ...selection }] }),
    });
    return {
      status: result.status,
      ...((await result.json()) as { code?: string; data?: { productPaise: number } }),
    };
  };
  for (const { options, quantity, error, expectedPaise } of cases) {
    const result = await price({ options, quantity });
    assert.equal(result.status, error ? 422 : 200, JSON.stringify(result));
    assert.equal(result.data?.productPaise, expectedPaise);
    assert.equal(result.code, error);
  }
  const line = { options: { scent: 'rose' }, quantity: 1 };
  assert.equal((await price({ ...line, price: 1 })).status, 422);
  assert.equal((await price({ ...line, options: { scent: 'rose', gift: 'false' } })).status, 422);
  assert.equal((await price({ ...line, revision: 1 })).status, 409);
  await db.exec(
    "UPDATE revisions SET details=json_set(details,'$.basePaise',65000) WHERE product_id='p01'"
  );
  assert.equal((await price(line)).data?.productPaise, 65000);
  await db.exec("UPDATE products SET hidden=1 WHERE id='p01'");
  assert.equal((await price(line)).status, 409);
  const login = async (credential: string, nonce: string, origin = 'http://localhost:5174') =>
    mf.dispatchFetch('http://localhost:5174/api/v1/owner/login', {
      method: 'POST',
      headers: {
        'x-binding': token,
        'x-audience': 'owner',
        origin,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ credential, nonce }),
    });
  const challenge = async () =>
    ((await (await call('owner/challenge', 'owner')).json()) as { data: { nonce: string } }).data
      .nonce;
  assert.equal((await login('incorrect', await challenge())).status, 401);
  const nonce = await challenge();
  assert.equal((await login(ownerCode, nonce, 'http://localhost:5173')).status, 403);
  const signed = await login(ownerCode, nonce);
  assert.equal(signed.status, 200);
  assert.equal((await login(ownerCode, nonce)).status, 401);
  const cookie = signed.headers.get('set-cookie')!.split(';')[0];
  const { csrfToken } = ((await signed.json()) as { data: { csrfToken: string } }).data;
  for (const path of ['owner/summary', 'owner/mail']) {
    assert.equal((await call(path)).status, 403);
    assert.equal((await call(path, 'owner')).status, 401);
    const result = await call(path, 'owner', cookie);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
  }
  const logout = (csrf: string) =>
    mf.dispatchFetch('http://localhost:5174/api/v1/owner/logout', {
      method: 'POST',
      headers: {
        'x-binding': token,
        'x-audience': 'owner',
        origin: 'http://localhost:5174',
        cookie,
        'x-csrf-token': csrf,
      },
    });
  assert.equal((await logout('wrong')).status, 403);
  assert.equal((await logout(csrfToken)).status, 200);
  assert.equal((await call('owner/session', 'owner', cookie)).status, 401);
  for (const field of ['last_used', 'expires_at']) {
    const fresh = await login(ownerCode, await challenge());
    const freshCookie = fresh.headers.get('set-cookie')!.split(';')[0];
    await db.exec('UPDATE grants SET ' + field + "='2000-01-01T00:00:00Z'");
    assert.equal((await call('owner/summary', 'owner', freshCookie)).status, 401);
  }
  for (let i = 0; i < 10; i++) await login('incorrect', await challenge());
  assert.equal((await login(ownerCode, await challenge())).status, 429);
  assert.equal((await call('hooks/razorpay', 'worker')).status, 403);
});
