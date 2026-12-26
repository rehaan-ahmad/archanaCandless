import { readEvidence, saveEvidence } from './evidence';
import { mailbox } from './inbox';
import { receipt } from './documents';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, renameSync, readFileSync } from 'node:fs';
import { localConfig, migrate, runtime, seed } from './runtime';
import { route, type Audience } from '@candles/contracts';
import { buildSites } from './sites';

const [command, ...args] = process.argv.slice(2);
if (!['dev', 'seed', 'migrate'].includes(command) || args.length)
  throw Error('Only local commands without arguments are supported');
const e2e = command === 'dev' && process.env.E2E === 'true';
const origins = e2e
  ? { store: 'http://localhost:15173', owner: 'http://localhost:15174' }
  : localConfig();
const output = e2e ? 'dist-e2e' : 'dist';
const { mf, token, ownerCode, photos } = await runtime(
  !e2e,
  process.env.SIMULATE_STORAGE_FULL === 'true',
  origins.owner,
  e2e ? process.env.E2E_OWNER_CODE : undefined
);
try {
  const db = await mf.getD1Database('DB');
  await migrate(db);
  if (command !== 'migrate') await seed(db);
  if (command === 'dev') {
    await buildSites(output);
    const mail = mailbox(mf, db, token, !e2e);
    if (!e2e)
      setInterval(
        () => mail.send().catch(() => console.warn('Check the local mail queue.')),
        300000
      ).unref();
    if (!e2e) {
      mkdirSync('.local', { recursive: true, mode: 0o700 });
      const temporary = '.local/' + crypto.randomUUID() + '.key';
      writeFileSync(temporary, ownerCode + '\n', { mode: 0o600, flag: 'wx' });
      renameSync(temporary, '.local/owner-code');
      console.log('Use the private code in .local/owner-code to sign in.');
    }
    for (const site of ['store', 'owner'] as Audience[]) {
      const origin = new URL(origins[site]);
      const html = readFileSync('apps/' + site + '/' + output + '/index.html', 'utf8');
      const init = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
      if (!init) throw Error('Missing theme script');
      const hash = createHash('sha256').update(init).digest('base64');
      createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; script-src 'self' 'sha256-" +
            hash +
            "'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        const path = req.url ?? '/';
        const deny = () => {
          res.writeHead(403, { 'content-type': 'application/json' }).end(
            JSON.stringify({
              traceId: crypto.randomUUID(),
              code: 'FORBIDDEN',
              message: 'Access denied.',
            })
          );
        };
        if (
          req.headers.host !== origin.host ||
          req.headers.forwarded ||
          req.headers['x-forwarded-for'] ||
          (req.headers.origin && req.headers.origin !== origin.origin) ||
          req.headers['sec-fetch-site'] === 'cross-site' ||
          !/^\/(?!\/)/.test(path)
        )
          return deny();
        if (!URL.canParse(path, origin)) return deny();
        const url = new URL(path, origin);
        if (url.origin !== origin.origin) return deny();
        const evidence = url.pathname.match(
          /^\/api\/v1\/owner\/orders\/([a-f0-9-]{36})\/evidence(?:\/([a-f0-9-]{36}))?$/
        );
        const pdf = url.pathname.match(/^\/api\/v1\/owner\/orders\/([a-f0-9-]{36})\/receipt$/);
        if (site === 'owner' && (evidence || pdf || url.pathname === '/api/v1/owner/local-inbox')) {
          try {
            const session = await mf.dispatchFetch(origin.origin + '/api/v1/owner/session', {
              headers: {
                'x-binding': token,
                'x-audience': 'owner',
                cookie: req.headers.cookie ?? '',
              },
            });
            if (!session.ok) return deny();
            if (req.method === 'POST' && !pdf) {
              const { data } = (await session.json()) as { data: { csrfToken: string } };
              if (
                req.headers.origin !== origin.origin ||
                req.headers['x-csrf-token'] !== data.csrfToken
              )
                return deny();
              if (evidence) {
                if (evidence[2]) return deny();
                const chunks: Buffer[] = [];
                let n = 0;
                for await (const c of req) {
                  n += c.length;
                  if (n > 5000000) return deny();
                  chunks.push(c);
                }
                const id = await saveEvidence(
                  db,
                  evidence[1],
                  req.headers['content-type'] ?? '',
                  Buffer.concat(chunks),
                  !e2e
                );
                res
                  .writeHead(201, { 'content-type': 'application/json' })
                  .end(JSON.stringify({ traceId: crypto.randomUUID(), data: { id } }));
                return;
              }
              await mail.send();
            } else if (req.method !== 'GET') return deny();
            if (evidence) {
              const { mime, data } = await readEvidence(db, evidence[1], evidence[2], !e2e);
              res
                .writeHead(200, {
                  'content-type': mime,
                  'content-disposition':
                    'attachment; filename="evidence.' +
                    (mime === 'image/png' ? 'png' : 'pdf') +
                    '"',
                })
                .end(data);
              return;
            }
            if (pdf) {
              const bytes = await receipt(db, pdf[1], !e2e);
              res
                .writeHead(200, {
                  'Content-Type': 'application/pdf',
                  'Content-Disposition': 'attachment; filename="receipt.pdf"',
                })
                .end(bytes);
            } else
              res
                .writeHead(200, { 'Content-Type': 'application/json' })
                .end(JSON.stringify({ data: mail.inbox, traceId: crypto.randomUUID() }));
          } catch {
            deny();
          }
          return;
        }
        // Local Cloudinary substitute. Draft photos use the same session as the editor.
        const media = url.pathname.match(
          site === 'owner'
            ? /^\/api\/v1\/owner\/local-photo\/([a-f0-9-]{36})$/
            : /^\/local-photo\/([a-f0-9-]{36})$/
        );
        if (media) {
          const id = media[1];
          try {
            if (site === 'owner') {
              const auth = await mf.dispatchFetch(origin.origin + '/api/v1/owner/session', {
                headers: {
                  'x-binding': token,
                  'x-audience': 'owner',
                  cookie: req.headers.cookie ?? '',
                },
              });
              if (!auth.ok) return deny();
              const { data } = (await auth.json()) as { data: { csrfToken: string } };
              if (req.method === 'PUT') {
                if (
                  req.headers.origin !== origin.origin ||
                  req.headers['x-csrf-token'] !== data.csrfToken
                )
                  return deny();
                const chunks: Buffer[] = [];
                let size = 0;
                for await (const chunk of req) {
                  size += chunk.length;
                  if (size > 5_000_000) return deny();
                  chunks.push(chunk);
                }
                const photo = await photos.upload(
                  id,
                  req.headers['content-type'] ?? '',
                  Buffer.concat(chunks)
                );
                res
                  .writeHead(201, { 'content-type': 'application/json' })
                  .end(JSON.stringify({ data: photo, traceId: crypto.randomUUID() }));
                return;
              }
            } else if (
              !(await db
                .prepare(
                  `SELECT 1 FROM products p JOIN revisions r ON p.id=r.product_id AND p.current_rev=r.rev, json_each(r.details,'$.photos') photo WHERE p.hidden=0 AND json_extract(photo.value,'$.publicId')=? LIMIT 1`
                )
                .bind('local/' + id)
                .first())
            )
              return deny();
            if (req.method !== 'GET') return deny();
            const bytes = await photos.read(id);
            if (!bytes) return deny();
            res.writeHead(200, { 'content-type': 'image/webp' }).end(bytes);
          } catch {
            deny();
          }
          return;
        }
        if (url.pathname.startsWith('/api/')) {
          if (
            route(req.method!, url.pathname)?.audience !== site &&
            !(
              site === 'store' &&
              req.method === 'POST' &&
              ['/api/v1/checkout/local', '/api/v1/local-postage'].includes(url.pathname)
            )
          )
            return deny();
          if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
            return deny();
          const headers = new Headers();
          for (const name of [
            'content-type',
            'origin',
            'x-csrf-token',
            'idempotency-key',
            'if-none-match',
            'cookie',
          ]) {
            const value = req.headers[name];
            if (typeof value === 'string') headers.set(name, value);
          }
          headers.set('x-binding', token);
          headers.set('x-audience', site);
          const chunks: Buffer[] = [];
          let size = 0;
          try {
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 65536) {
                res.writeHead(413).end();
                return;
              }
              chunks.push(chunk);
            }
            const response = await mf.dispatchFetch(url.href, {
              method: req.method,
              headers: Object.fromEntries(headers),
              body: size ? Buffer.concat(chunks) : undefined,
            });
            const etag = response.headers.get('etag');
            if (etag && site === 'store') {
              res.setHeader('ETag', etag);
              res.setHeader('Cache-Control', 'no-cache');
            }
            const cookie = response.headers.get('set-cookie');
            if (cookie) res.setHeader('Set-Cookie', cookie);
            if (response.status === 429) res.setHeader('Retry-After', '60');
            res
              .writeHead(response.status, { 'Content-Type': 'application/json' })
              .end(await response.text());
          } catch {
            res.writeHead(503).end();
          }
          return;
        }
        if (!['GET', 'HEAD'].includes(req.method!)) return deny();
        const file =
          url.pathname === '/' ||
          (site === 'owner' &&
            (/^\/orders\/[a-f0-9-]+$/.test(url.pathname) ||
              [
                '/login',
                '/content',
                '/settings',
                '/orders',
                '/production',
                '/mail',
                '/products',
                '/categories',
              ].includes(url.pathname))) ||
          (site === 'store' &&
            ([
              '/care',
              '/contact',
              '/shop',
              '/postage',
              '/bag',
              '/status',
              '/policies/terms',
              '/checkout',
            ].includes(url.pathname) ||
              /^\/policies\/(delivery|terms|privacy|returns|receipts)$/.test(url.pathname) ||
              /^\/p\/[a-z0-9-]+$/.test(url.pathname)))
            ? '/index.html'
            : url.pathname;
        if (!/^\/(index\.html|assets\/[\w.-]+\.(js|css|png|woff2|webp))$/.test(file)) return deny();
        try {
          const data = readFileSync('apps/' + site + '/' + output + file);
          res.setHeader(
            'Content-Type',
            file.endsWith('.js')
              ? 'text/javascript'
              : file.endsWith('.css')
                ? 'text/css'
                : file.endsWith('.woff2')
                  ? 'font/woff2'
                  : file.endsWith('.webp')
                    ? 'image/webp'
                    : file.endsWith('.png')
                      ? 'image/png'
                      : 'text/html; charset=utf-8'
          );
          res.end(data);
        } catch {
          res.writeHead(404).end();
        }
      }).listen(Number(origin.port), '127.0.0.1', () => console.log(site, origin.href));
    }
  }
} finally {
  if (command !== 'dev') await mf.dispose();
}
