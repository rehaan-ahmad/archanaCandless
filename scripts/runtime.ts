import { localPhotos } from './photos';
import { createHash, randomBytes } from 'node:crypto';
import { Miniflare } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';
import { parseEnv } from 'node:util';
import { product, cases } from '../contracts/examples.json';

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
export async function runtime(
  persist = false,
  full = false,
  ownerOrigin = 'http://localhost:5174',
  ownerCode = randomBytes(32).toString('hex')
) {
  localConfig();
  const token = crypto.randomUUID();
  if (!/^http:\/\/localhost:(5174|15174)$/.test(ownerOrigin) || !/^[a-f0-9]{64}$/.test(ownerCode))
    throw Error('Invalid local owner configuration');
  const usage = Number(persist ? (process.env.SIMULATE_STORAGE_PERCENT ?? 0) : 0);
  if (!Number.isInteger(usage) || usage < 0 || usage > 100)
    throw Error('Use a storage percentage from 0 to 100.');
  const photos = localPhotos(persist);
  const mf = new Miniflare({
    serviceBindings: { IMAGES: photos.service },
    host: '127.0.0.1',
    port: persist ? 8787 : 0,
    modules: true,
    script: await bundleWorker(),
    compatibilityDate: '2026-06-01',
    d1Databases: { DB: 'candles-local' },
    d1Persist: persist ? '.local/d1' : false,
    bindings: {
      ENVIRONMENT: 'local',
      TOKEN: token,
      OWNER_ORIGIN: ownerOrigin,
      OWNER_DIGEST: createHash('sha256').update(ownerCode).digest('hex'),
      STORAGE_FULL: full || usage === 100,
      STORAGE_PERCENT: full ? 100 : usage,
    },
    outboundService: () => new Response(null, { status: 403 }),
  });
  return { mf, token, ownerCode, photos };
}
export async function migrate(db: D1Database) {
  await db.exec('CREATE TABLE IF NOT EXISTS d1_migrations(name TEXT PRIMARY KEY)');
  for (const name of readdirSync('migrations')
    .filter((n) => /^\d+_.*\.sql$/.test(n))
    .sort()) {
    if (await db.prepare('SELECT name FROM d1_migrations WHERE name=?').bind(name).first())
      continue;
    // Later migrations separate complete statements explicitly to preserve trigger bodies.

    const sql = readFileSync('migrations/' + name, 'utf8').trim();
    const statements = sql.includes('-- statement')
      ? sql.split('-- statement')
      : sql.split(/;[ \t]*\r?\n/);
    await db.batch([
      ...statements.map((s) => db.prepare(s.trim())),
      db.prepare('INSERT INTO d1_migrations VALUES (?)').bind(name),
    ]);
    console.log('Applied', name);
  }
}
export async function seed(db: D1Database) {
  localConfig();
  const { id, revision, ...details } = product;
  const fixtures = [
    { id, revision, details, slug: 'rose-jar' },
    ...['Ivory', 'Blush', 'Olive'].map((name, index) => {
      const lime = index !== 1;
      const scent = lime ? 'Lime' : 'Rose';
      return {
        id: 'p0' + (index + 2),
        revision: 1,
        slug: name.toLowerCase() + '-jar',
        details: {
          ...details,
          name: name + ' jar',
          attributes: { scent },
          basePaise: lime ? cases[3].expectedPaise : product.basePaise,
          photos: [
            {
              ...details.photos[0],
              publicId: 'test/' + name.toLowerCase(),
              alt: name + ' jar with ' + scent.toLowerCase(),
            },
          ],
          groups: [
            {
              ...details.groups[0],
              choices: [{ id: scent.toLowerCase(), label: scent, extraPaise: 0 }],
            },
            ...details.groups.slice(1),
          ],
        },
      };
    }),
  ];
  await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO categories(id,slug,name) VALUES(?,'samples','Samples')")
      .bind(details.categoryId),
    ...fixtures.flatMap(({ id, slug, revision, details }) => [
      db.prepare('INSERT OR IGNORE INTO products(id,slug) VALUES(?,?)').bind(id, slug),
      db
        .prepare("INSERT OR IGNORE INTO revisions VALUES(?,?,?,?,'2026-12-24T00:00:00Z')")
        .bind(id, revision, details.categoryId, JSON.stringify(details)),
      db
        .prepare(
          'UPDATE products SET current_rev=?,latest_rev=?,hidden=0 WHERE id=? AND latest_rev=0'
        )
        .bind(revision, revision, id),
    ]),
  ]);
}
