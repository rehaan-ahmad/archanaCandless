import { copy, type Section, type PageCopy } from '@candles/domain';
import { z } from 'zod';
import { audit, body, field, conflict, missing, sql, type DB } from './business';
const reserved = 'store-settings';
type Row = { section: string; body: string; version: number; published: number };
async function read<T = PageCopy>(db: DB, section: string, latest = false) {
  const row = await sql(db)(
    'SELECT * FROM content WHERE section=? ' +
      (latest ? '' : 'AND published=1 ') +
      'ORDER BY version DESC LIMIT 1',
    section
  ).first<Row>();
  return row
    ? {
        section,
        version: row.version,
        published: !!row.published,
        body: JSON.parse(row.body) as T,
      }
    : null;
}
export async function page(db: DB, section: string, latest = false) {
  if (!Object.hasOwn(copy, section)) throw missing();
  return (
    (await read(db, section, latest)) ?? {
      section,
      version: 0,
      published: false,
      body: copy[section as Section],
    }
  );
}
export async function settings(db: DB) {
  const row = await read<{ paused: boolean; originPin: string }>(db, reserved);
  return row ? { ...row.body, version: row.version } : { paused: false, originPin: '', version: 1 };
}
export async function editPage(
  db: DB,
  section: string,
  req: Request,
  trace: string,
  isSettings = false
) {
  const s = sql(db);
  let version: number, publish: boolean, value: object;
  if (isSettings) {
    section = reserved;
    const input = await body(
      req,
      z.strictObject({
        version: z.int().positive(),
        paused: z.boolean(),
        originPin: z.string().regex(/^[1-9]\d{5}$/),
      })
    );
    if (input.version !== (await settings(db)).version) throw conflict();
    version = input.version + 1;
    publish = true;
    value = { paused: input.paused, originPin: input.originPin };
  } else {
    const current = await page(db, section, true);
    const input = await body(
      req,
      z.strictObject({
        expectedVersion: z.int().nonnegative(),
        body: z.strictObject({
          title: field.max(100),
          text: z
            .string()
            .trim()
            .max(section === 'hero' || section === 'announcement' ? 100 : 8000),
        }),
        publish: z.boolean(),
      })
    );
    if (input.expectedVersion !== current.version) throw conflict();
    if (input.publish && !input.body.text && section !== 'announcement')
      throw conflict('Enter the page text.');
    version = current.version + 1;
    publish = input.publish;
    value = input.body;
  }
  const batch = [audit(db, publish ? 'publish' : 'draft', section, trace)];
  if (publish)
    batch.push(s('UPDATE content SET published=0 WHERE section=? AND published=1', section));
  batch.push(
    s(
      'INSERT INTO content VALUES(?,?,?,?)',
      section,
      version,
      JSON.stringify(value),
      Number(publish)
    )
  );
  try {
    await db.batch(batch);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw conflict();
    throw e;
  }
  return { id: section, state: publish ? 'Published' : 'Draft', version };
}
export function storageAlert(usage: number) {
  if (usage >= 100) return 'Storage limit reached. Payments paused.';
  if (usage >= 90) return 'Critical storage use · ' + usage + '%';
  if (usage >= 75) return 'Storage warning · ' + usage + '%';
  return null;
}
export async function overview(db: DB, usage: number) {
  const totals = await db
    .prepare(
      `SELECT
 (SELECT coalesce(sum(amount_paise),0) FROM payments WHERE purpose='product' AND state='captured') product,
 (SELECT coalesce(sum(amount_paise),0) FROM payments WHERE purpose='shipping' AND state='captured') shipping,
 (SELECT coalesce(sum(paise),0) FROM refunds WHERE state='processed') refunds,
 (SELECT count(*) FROM mail WHERE state='review' OR (state='queued' AND attempts>0)) mailIssues,
 (SELECT count(*) FROM shipments WHERE state='requested') shippingDue,
 (SELECT count(*) FROM events WHERE state='review') paymentIssues`
    )
    .first();
  return {
    ...totals,
    storageFull: usage >= 100,
    storageAlert: storageAlert(usage),
    paused: (await settings(db)).paused,
    paymentsEnabled: false,
  };
}
