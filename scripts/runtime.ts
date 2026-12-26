import { Miniflare } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';
import { parseEnv } from 'node:util';
import { product } from '../contracts/examples.json';

export function localConfig() {
  const defaults = parseEnv(readFileSync('contracts/config.example.env', 'utf8'));
  for (const key of [
    'ENVIRONMENT',
    'USE_MOCKS',
    'LIVE_EMAIL',
    'LIVE_PAYMENTS',
    'APPROVED_CUSTOMER_FEE',
    'SHIPPING_MODE',
    'STORE_ORIGIN',
    'OWNER_ORIGIN',
  ]) {
    if (process.env[key] !== undefined && process.env[key] !== defaults[key])
      throw Error('Local mode required: ' + key);
  }
  if (
    defaults.ENVIRONMENT !== 'local' ||
    defaults.USE_MOCKS !== 'true' ||
    defaults.LIVE_PAYMENTS !== 'false' ||
    defaults.LIVE_EMAIL !== 'false' ||
    defaults.APPROVED_CUSTOMER_FEE !== 'false' ||
    defaults.SHIPPING_MODE !== 'two_stage' ||
    defaults.STORE_ORIGIN !== 'http://localhost:5173' ||
    defaults.OWNER_ORIGIN !== 'http://localhost:5174' ||
    process.env.NODE_ENV === 'live' ||
    process.env.CLOUDFLARE_ACCOUNT_ID
  )
    throw Error('Local mode required');
  return { store: defaults.STORE_ORIGIN, owner: defaults.OWNER_ORIGIN };
}
export async function bundleWorker() {
  return (
    await build({
      entryPoints: ['apps/api/index.ts'],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      write: false,
    })
  ).outputFiles[0].text;
}
export async function runtime(persist = false, full = false) {
  localConfig();
  const token = crypto.randomUUID();
  const session = crypto.randomUUID();
  const mf = new Miniflare({
    host: '127.0.0.1',
    port: persist ? 8787 : 0,
    modules: true,
    script: await bundleWorker(),
    compatibilityDate: '2026-06-01',
    d1Databases: { DB: 'candles-local' },
    d1Persist: persist ? '.local/d1' : false,
    bindings: { ENVIRONMENT: 'local', TOKEN: token, SESSION: session, STORAGE_FULL: full },
    outboundService: () => new Response(null, { status: 403 }),
  });
  return { mf, token, session };
}
export async function migrate(db: D1Database) {
  await db.exec('CREATE TABLE IF NOT EXISTS d1_migrations(name TEXT PRIMARY KEY)');
  for (const name of readdirSync('migrations')
    .filter((n) => /^\d+_.*\.sql$/.test(n))
    .sort()) {
    if (await db.prepare('SELECT name FROM d1_migrations WHERE name=?').bind(name).first())
      continue;
    // Initial migration ends each statement on its own line, including the trigger END.
    const sql = readFileSync('migrations/' + name, 'utf8').trim();
    await db.batch([
      ...sql.split(/;[ \t]*\r?\n/).map((s) => db.prepare(s)),
      db.prepare('INSERT INTO d1_migrations VALUES (?)').bind(name),
    ]);
    console.log('Applied', name);
  }
}
export async function seed(db: D1Database) {
  localConfig();
  const { id, revision, ...details } = product;
  await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO categories(id,slug,name) VALUES(?,'samples','Samples')")
      .bind(details.categoryId),
    db.prepare("INSERT OR IGNORE INTO products(id,slug) VALUES(?,'rose-jar')").bind(id),
    db
      .prepare("INSERT OR IGNORE INTO revisions VALUES(?,?,?,?,'2026-12-24T00:00:00Z')")
      .bind(id, revision, details.categoryId, JSON.stringify(details)),
    db
      .prepare(
        'UPDATE products SET current_rev=?,latest_rev=?,hidden=0 WHERE id=? AND latest_rev=0'
      )
      .bind(revision, revision, id),
  ]);
}
