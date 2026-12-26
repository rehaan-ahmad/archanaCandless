import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { snapshot, restore } from '../scripts/recovery';
test('T30 restore a paid order and private file without overwriting local records', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'candles-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'd1'));
  mkdirSync(join(root, 'documents'));
  writeFileSync(join(root, 'documents', 'sample'), 'private test file');
  writeFileSync(join(root, 'owner-code'), 'excluded');
  const path = 'd1/test.sqlite';
  const db = new DatabaseSync(join(root, path));
  t.after(() => db.close());
  db.exec(readFileSync('contracts/schema.sql', 'utf8'));
  db.exec(`PRAGMA journal_mode=WAL;
  INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state) VALUES('o','example','{}',109600,'test','2026-12-23T10:00:00Z','awaiting_payment');
  INSERT INTO payments(id,order_id,purpose,amount_paise,provider_order,state) VALUES('p','o','product',109600,'order_test','pending');
  UPDATE payments SET state='captured',provider_payment='pay_test',captured_at='2026-12-23T19:00:00Z' WHERE id='p';`);
  const query =
    'SELECT reference,due_date,payments.* FROM orders JOIN payments ON order_id=orders.id';
  const original = db.prepare(query).get();
  assert.equal(original?.due_date, '2027-01-07');
  const source = await snapshot(root);
  db.exec('CREATE TABLE later(id TEXT)');
  const { output, orders, payments } = restore(root, source);
  assert.equal(orders, 1);
  assert.equal(payments, 1);
  assert.equal(existsSync(join(source, 'owner-code')), false);
  const copy = new DatabaseSync(join(output, path), { readOnly: true });
  try {
    assert.deepEqual(copy.prepare(query).get(), original);
    assert.throws(() => copy.prepare('SELECT * FROM later'));
    assert.ok(db.prepare('SELECT * FROM later'));
  } finally {
    copy.close();
  }
  assert.equal(readFileSync(join(output, 'documents/sample'), 'utf8'), 'private test file');
  writeFileSync(join(source, 'documents/sample'), 'damaged');
  assert.throws(() => restore(root, source), /checksum/);
  symlinkSync(join(root, 'owner-code'), join(root, 'documents', 'link'));
  await assert.rejects(snapshot(root), /file type/);
});
