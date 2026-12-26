import { reconcileCapture } from '../apps/api/reconcile';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, migrate } from '../scripts/runtime';
import { dates } from '../contracts/examples.json';
import { readFileSync } from 'node:fs';
test('T10 T14 T18 T20 require matching payment evidence, owner confirmation and the original deadline', async (t) => {
  const { mf } = await runtime();
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  const run = (sql: string, ...params: string[]) =>
    db
      .prepare(sql)
      .bind(...params)
      .run();
  const deny = (sql: string) => assert.rejects(run(sql), /D1_ERROR/);
  await migrate(db);
  const initial = readFileSync('migrations/0001_initial.sql', 'utf8');
  assert.equal(
    initial + readFileSync('migrations/0002_evidence.sql', 'utf8'),
    readFileSync('contracts/schema.sql', 'utf8')
  );
  for (const [index, { capture, due }] of dates.entries()) {
    const id = 'o' + index;
    await run(
      "INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state) VALUES(?,?,'{}',109600,'test','2026-12-23T10:00:00Z','awaiting_payment')",
      id,
      id
    );
    const intent =
      "INSERT INTO payments(id,order_id,purpose,amount_paise,provider_order,state) VALUES(?,?,'product',109600,?,'pending')";
    await assert.rejects(run(intent.replace('109600', '1'), id, id, id), /invalid payment intent/);
    await run(intent, id, id, id);
    const receipt = "INSERT INTO receipts VALUES('r','o0','R1','2026-12-24T05:00:00Z','{}',NULL)";
    if (!index) await deny(receipt);
    const settle =
      "UPDATE payments SET state='captured',provider_payment=?,captured_at=? WHERE id=?";
    await assert.rejects(
      run(settle.replace('SET', "SET provider_order='other',"), 'test', capture, id),
      /fixed payment/
    );
    const evidence = {
      id: 'pay' + id,
      purpose: 'product' as const,
      reference: id,
      state: 'captured',
      amountPaise: 109600,
      currency: 'INR',
      capturedAt: capture,
    };
    for (const mismatch of [
      { reference: 'wrong' },
      { amountPaise: 1 },
      { currency: 'USD' },
      { state: 'authorized' },
      { id: 'unrelated' },
      { capturedAt: '2026-02-30T00:00:00Z' },
    ]) {
      await assert.rejects(
        reconcileCapture(db, id, evidence.id, async () => ({ ...evidence, ...mismatch })),
        /Invalid capture|does not match/
      );
    }
    assert.equal(await reconcileCapture(db, id, evidence.id, async () => evidence), 'captured');
    assert.equal(await reconcileCapture(db, id, evidence.id, async () => evidence), 'replay');
    assert.equal(
      await db.prepare('SELECT due_date FROM orders WHERE id=?').bind(id).first('due_date'),
      due
    );
    if (index) continue;
    await deny("UPDATE orders SET due_date='2027-01-31'");
    await deny("UPDATE orders SET captured_at=NULL,due_date=NULL,state='cancelled'");
    await deny('UPDATE payments SET amount_paise=1');
    await deny('DELETE FROM payments');
    await deny(receipt);
    await deny("UPDATE orders SET state='confirmed',transition_id='confirm'");
    await run(
      "INSERT INTO audit(actor,action,resource,event_at,trace_id) VALUES('owner','confirm','o0','2026-12-24T05:00:00Z','confirm')"
    );
    await run("UPDATE orders SET state='confirmed',transition_id='confirm'");
    await deny(receipt.replace('2026-12-24', '2026-12-22'));
    await deny('DELETE FROM audit');
    await run(receipt);
    await deny(receipt);
    await deny("UPDATE receipts SET number='other'");
    await run("UPDATE orders SET state='making'");
    await run("UPDATE orders SET state='packed'");
    await deny("UPDATE orders SET state='dispatched'");
    const quote =
      "INSERT INTO shipments(id,order_id,rev,carrier,service,grams,measurements,postage,method,state,quote_file) VALUES('s','o0',1,'test','test',1250,'{}',12500,'razorpay','requested','file')";
    await deny(quote.replace("'requested'", "'dispatched'"));
    await run(quote);
    const paid = "UPDATE shipments SET state='paid', verified_at='2026-12-25T00:00:00Z'";
    await deny(paid);
    await deny(
      "UPDATE shipments SET state='dispatched',invoice_file='i',tracking='t',verified_at='2026-12-25T00:00:00Z'"
    );
    const shipping =
      "INSERT INTO payments(id,order_id,shipment_id,purpose,amount_paise,provider_link,state) VALUES('p','o0','s','shipping',12500,'link','pending')";
    await deny(shipping.replace('12500', '1'));
    await run(shipping);
    await deny(paid);
    const shippingEvidence = {
      id: 'shipping',
      purpose: 'shipping' as const,
      reference: 'link',
      state: 'captured',
      amountPaise: 12500,
      currency: 'INR',
      capturedAt: '2026-12-25T00:00:00Z',
    };
    await assert.rejects(
      reconcileCapture(db, 'p', 'shipping', async () => ({
        ...shippingEvidence,
        reference: 'previous',
      })),
      /does not match/
    );
    await deny(paid);
    await reconcileCapture(db, 'p', 'shipping', async () => shippingEvidence);
    await deny("UPDATE shipments SET state='replaced'");
    await run(paid);
    await deny("UPDATE shipments SET state='dispatched'");
    await run("UPDATE shipments SET state='dispatched',invoice_file='i',tracking='t'");
    await run("UPDATE orders SET state='dispatched'");
    assert.equal(await db.prepare('SELECT due_date FROM orders').first('due_date'), due);
  }
});
test('An inconsistent 0001 database stops the upgrade without rewriting history', async (t) => {
  const { mf } = await runtime();
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('DB');
  await db.exec('CREATE TABLE d1_migrations(name TEXT PRIMARY KEY)');
  const initial = readFileSync('migrations/0001_initial.sql', 'utf8').trim();
  await db.batch(initial.split(/;[ \t]*\r?\n/).map((sql) => db.prepare(sql)));
  await db.exec("INSERT INTO d1_migrations VALUES('0001_initial.sql')");
  await db.exec(
    "INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state,captured_at,due_date) VALUES('bad','synthetic','{}',109600,'test','2026-12-23','confirmed','2026-12-23T18:35:00Z','2027-01-31')"
  );
  await assert.rejects(migrate(db), /CHECK constraint failed/);
  assert.equal(await db.prepare('SELECT due_date FROM orders').first('due_date'), '2027-01-31');
  assert.equal(await db.prepare('SELECT count(*) AS n FROM d1_migrations').first('n'), 1);
  assert.equal(
    await db
      .prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='settled_products'")
      .first('n'),
    0
  );
});
