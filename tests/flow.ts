import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { runtime, migrate, seed } from '../scripts/runtime';
export const sample = {
  lines: [
    { productId: 'p01', revision: 3, quantity: 2, options: { scent: 'rose', label: 'For Mira' } },
  ],
  buyer: {
    name: 'Test',
    email: 'buyer@example.invalid',
    phone: '+91 90000 00000',
    address1: 'Test street',
    city: 'Test',
    state: 'Delhi',
    pin: '110001',
  },
  policyVersion: 'test-1',
  accepted: true,
};
export async function setup(t: TestContext, full = false) {
  const { mf, token, ownerCode } = await runtime(false, full);
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  await migrate(db);
  await seed(db);
  const cookies = new Map<string, string>(),
    csrf = new Map<string, string>();
  async function call<T = Record<string, string>>(
    path: string,
    data?: object,
    expected = 200,
    key: string = crypto.randomUUID(),
    headers: Record<string, string> = {},
    method = data ? 'POST' : 'GET'
  ) {
    const audience = path.startsWith('owner/')
      ? 'owner'
      : /^(hooks|mail)\//.test(path)
        ? 'worker'
        : 'store';
    const origin = 'http://localhost:' + (audience === 'owner' ? 5174 : 5173);
    const res = await mf.dispatchFetch(origin + '/api/v1/' + path, {
      method,
      headers: {
        'x-binding': token,
        'x-audience': audience,
        'content-type': 'application/json',
        origin,
        cookie: [...cookies.values()].join('; '),
        'Idempotency-Key': key,
        'x-csrf-token': csrf.get(audience) ?? '',
        ...headers,
      },
      body: JSON.stringify(data),
    });
    const cookie = res.headers.get('set-cookie')?.split(';')[0];
    if (cookie) cookies.set(cookie.split('=')[0], cookie);
    const result = (await res.json()) as { data?: T & { csrfToken?: string }; message?: string };
    assert.equal(res.status, expected, path + ' ' + (result.message ?? res.status));
    if (result.data?.csrfToken) csrf.set(audience, result.data.csrfToken);
    return result.data as T;
  }
  async function login() {
    const { nonce } = await call('owner/challenge');
    await call('owner/login', { nonce, credential: ownerCode });
  }
  async function paid() {
    const { reference } = await call('checkout', sample, 201);
    const proof = await call('checkout/local', {});
    await call('checkout/verify', proof);
    return (await db
      .prepare('SELECT id FROM orders WHERE reference=?')
      .bind(reference)
      .first<string>('id'))!;
  }
  return { call, db, login, token, paid, ownerCode };
}
