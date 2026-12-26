import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runtime, migrate, seed } from '../scripts/runtime';
import { product, dates } from '../contracts/examples.json';
import { reconcileCapture } from '../apps/api/reconcile';
import { routes } from '@candles/contracts';
import { localPhotos } from '../scripts/photos';

async function setup(t: TestContext) {
  const { mf, token, ownerCode } = await runtime();
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  await migrate(db);
  await seed(db);
  const origin = 'http://localhost:5174';
  let cookie = '',
    csrf = '';
  const call = (
    path: string,
    method = 'GET',
    body?: object,
    headers: Record<string, string> = {}
  ) =>
    mf.dispatchFetch(origin + '/api/v1/' + path, {
      method,
      headers: {
        'x-binding': token,
        'x-audience': path.startsWith('owner/') ? 'owner' : 'store',
        origin,
        cookie,
        'content-type': 'application/json',
        'X-CSRF-Token': csrf,
        'Idempotency-Key': crypto.randomUUID(),
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const data = async <T>(res: Awaited<ReturnType<typeof call>>, status = 200) => {
    const json = (await res.json()) as { data: T; traceId: string };
    assert.equal(res.status, status, JSON.stringify(json));
    assert.ok(json.traceId);
    return json.data;
  };
  const { nonce } = await data<{ nonce: string }>(await call('owner/challenge'));
  const auth = await call('owner/login', 'POST', { credential: ownerCode, nonce });
  cookie = auth.headers.get('set-cookie')!.split(';')[0];
  csrf = (await data<{ csrfToken: string }>(auth)).csrfToken;
  return { call, data, db };
}
test('T22 protect every restricted owner operation from absent and unrelated sessions', async (t) => {
  const { call, db } = await setup(t);
  const ops = routes.filter((r) => r.audience === 'owner' && r.security.length);
  assert.equal(ops.length, 32);
  await db.exec("UPDATE grants SET subject='another-test-identity'");
  for (const op of ops) {
    const path = op.path.replace('/api/v1/', '').replace(/\{\w+\}/g, 'p01');
    for (const headers of [{ cookie: '' }, undefined]) {
      const response = await call(path, op.method, undefined, headers);
      assert.equal(response.status, 401, path);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal('data' in ((await response.json()) as object), false);
    }
  }
});
test('T03 T07 category edits, replay, publication checks and public filtering', async (t) => {
  const { call, db, data } = await setup(t);
  const category = { name: 'Samples two', slug: 'more' };
  const path = 'owner/categories';
  const blocked: Record<string, string>[] = [
    { 'X-CSRF-Token': 'bad' },
    { origin: 'http://localhost:5173' },
  ];
  for (const headers of blocked) {
    assert.equal((await call(path, 'POST', category, headers)).status, 403);
  }
  const key = { 'Idempotency-Key': 'category' };
  const saved = await data<{ id: string }>(await call(path, 'POST', category, key), 201);
  assert.deepEqual(await data(await call(path, 'POST', category, key)), saved);
  assert.equal((await call(path, 'POST', { ...category, name: 'Other' }, key)).status, 409);
  const update = { ...category, version: 1, position: 3, name: 'Gift sets' };
  await data(await call(path + '/' + saved.id, 'PUT', update));
  assert.equal((await call(path + '/' + saved.id, 'PUT', update)).status, 409);
  const categories = await data<{ items: object[] }>(await call(path + '?q=Gift'));
  assert.deepEqual(categories.items, [{ ...update, version: 2, id: saved.id }]);
  const products = 'owner/products';
  const slug = 'new-test';
  const { id } = await data<{ id: string }>(
    await call(products, 'POST', { slug, details: { name: 'Sample' } }),
    201
  );
  const target = products + '/' + id;
  const pub = target + '/publish';
  assert.equal((await call(pub, 'POST', { version: 1 })).status, 422);
  assert.equal((await call('products/' + slug)).status, 404);
  const original = await data<{ details: object }>(await call(products + '/p01'));
  const details = {
    ...original.details,
    name: 'Test candle',
    categoryId: saved.id,
    attributes: { size: 'Mini', scent: 'Rose' },
  };
  let version = 1;
  const photo = product.photos[0];
  for (const patch of [
    { description: ' ' },
    { basePaise: 0 },
    { photos: [] },
    { photos: [{ ...photo, alt: '' }] },
    { photos: [{ ...photo, publicId: 'https://example.invalid' }] },
    { photos: [{ ...photo, width: 123 }] },
    {
      groups: [
        {
          id: 'one',
          label: 'Colour',
          kind: 'single',
          required: true,
          choices: [{ id: 'one', label: 'Red', extraPaise: 0, disabled: true }],
        },
      ],
    },
  ]) {
    await data(await call(target, 'PUT', { version, details: { ...details, ...patch } }));
    version++;
    assert.equal((await call(pub, 'POST', { version })).status, 422);
  }
  const draftList = await data<{ items: unknown[] }>(await call(products + '?state=draft'));
  assert.equal(draftList.items.length, 1);
  const before = await call('catalogue');
  const etag = before.headers.get('etag')!;
  assert.ok(etag);
  assert.equal((await call('catalogue', 'GET', undefined, { 'If-None-Match': etag })).status, 304);
  await data(await call(target, 'PUT', { version, details }));
  await data(await call(pub, 'POST', { version: ++version }));
  assert.notEqual((await call('catalogue')).headers.get('etag'), etag);
  const filtered = await data<{ items: { id: string }[] }>(
    await call(
      'catalogue?q=test&category=more&size=Mini&scent=Rose&minPaise=49900&maxPaise=49900&sort=newest'
    )
  );
  assert.deepEqual(
    filtered.items.map((i) => i.id),
    [id]
  );
  assert.equal((await call('catalogue?sort=low&sort=high')).status, 422);
  await assert.rejects(
    db.prepare('DELETE FROM categories WHERE id=?').bind(saved.id).run(),
    /FOREIGN KEY/
  );
  await data(await call(target + '/hide', 'POST', { version: ++version }));
  assert.equal((await call('products/' + slug)).status, 404);
  assert.equal((await call('catalogue')).headers.get('etag'), etag);
});
test('T08 racing writes preserve the paid snapshot, capture deadline and manual receipt rule', async (t) => {
  const { db, call, data } = await setup(t);
  const { capture, due } = dates[0];
  const lines = [
    { productId: 'p01', revision: 3, quantity: 2, options: { scent: 'rose', label: 'For Mira' } },
  ];
  const quote = await data<{ lines: object[]; productPaise: number }>(
    await call('price', 'POST', { lines })
  );
  assert.equal(quote.productPaise, 109600);
  const snapshot = JSON.stringify(quote.lines[0]);
  await db.batch([
    db.prepare(
      "INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state) VALUES('o','ref','{}',109600,'test','2026-12-23T10:00:00Z','awaiting_payment')"
    ),
    db.prepare("INSERT INTO lines VALUES('o','l','p01',3,?,2,54800)").bind(snapshot),
    db.prepare(
      "INSERT INTO payments(id,order_id,purpose,amount_paise,provider_order,state) VALUES('p','o','product',109600,'order','pending')"
    ),
  ]);
  await reconcileCapture(db, 'p', 'test', async () => ({
    id: 'test',
    purpose: 'product',
    reference: 'order',
    state: 'captured',
    currency: 'INR',
    amountPaise: 109600,
    capturedAt: capture,
  }));
  const target = 'owner/products/p01';
  const { details } = await data<{ details: object }>(await call(target));
  const results = await Promise.all(
    [70000, 80000].map((basePaise) =>
      call(target, 'PUT', { version: 1, details: { ...details, basePaise } })
    )
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await data<typeof product>(await call('products/rose-jar'))).basePaise, 49900);
  await data(await call(target + '/publish', 'POST', { version: 2 }));
  assert.equal((await call('price', 'POST', { lines })).status, 409);
  assert.equal((await data<typeof product>(await call('products/rose-jar'))).revision, 4);
  await data(await call(target + '/hide', 'POST', { version: 3 }));
  assert.equal(
    await db.prepare("SELECT count(*) n FROM audit WHERE action='saveRevision'").first('n'),
    1
  );
  assert.equal(await db.prepare('SELECT snapshot FROM lines').first('snapshot'), snapshot);
  assert.equal(await db.prepare('SELECT due_date FROM orders').first('due_date'), due);
  assert.equal(await db.prepare('SELECT count(*) n FROM receipts').first('n'), 0);
});
test('T07 reject oversize, invalid, reused and private photo uploads', async (t) => {
  const { call } = await setup(t);
  assert.equal(
    (await call('owner/upload', 'POST', { bytes: 5000001, mime: 'image/png' })).status,
    422
  );
  const photos = localPhotos(false);
  async function upload(body: Buffer, mime: string) {
    const ticket = await photos.service({
      url: 'http://photos/ticket',
      method: 'POST',
      json: async () => ({ bytes: body.length, mime }),
    });
    const { uploadUrl } = (await ticket.json()) as { uploadUrl: string };
    const id = uploadUrl.split('/').at(-1)!;
    return () => photos.upload(id, mime, body);
  }
  const bytes = readFileSync('apps/store/images/jar-0.webp');
  await assert.rejects(await upload(bytes, 'image/png'));
  await assert.rejects(await upload(Buffer.from('invalid'), 'image/png'));
  const send = await upload(bytes, 'image/webp');
  await send();
  await assert.rejects(send);
  for (const file of ['checkoutpage', 'completelandingpage', 'productlisting']) {
    const path = 'references/' + file + '.jpeg';
    if (existsSync(path))
      await assert.rejects(await upload(readFileSync(path), 'image/jpeg'), /Private reference/);
  }
});
