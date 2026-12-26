import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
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
const { mf, token, session } = await runtime(!e2e, process.env.SIMULATE_STORAGE_FULL === 'true');
try {
  const db = await mf.getD1Database('DB');
  await migrate(db);
  if (command !== 'migrate') await seed(db);
  if (command === 'dev') {
    await buildSites(output);
    for (const site of ['store', 'owner'] as Audience[]) {
      const origin = new URL(origins[site]);
      createServer(async (req, res) => {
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
        const url = new URL(path, origin);
        if (url.origin !== origin.origin) return deny();
        res.setHeader('Cache-Control', 'no-store');
        if (url.pathname.startsWith('/api/')) {
          if (route(req.method!, url.pathname)?.audience !== site) return deny();
          const headers = new Headers();
          for (const [name, value] of Object.entries(req.headers)) {
            if (
              typeof value === 'string' &&
              ![
                'connection',
                'host',
                'content-length',
                'transfer-encoding',
                'x-binding',
                'x-audience',
              ].includes(name)
            )
              headers.set(name, value);
          }
          headers.set('x-binding', token);
          headers.set('x-audience', site);
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 65536) {
              res.writeHead(413).end();
              return;
            }
            chunks.push(chunk);
          }
          try {
            const response = await mf.dispatchFetch(url.href, {
              method: req.method,
              headers: Object.fromEntries(headers),
              body: size ? Buffer.concat(chunks) : undefined,
            });
            res
              .writeHead(response.status, { 'Content-Type': 'application/json' })
              .end(await response.text());
          } catch {
            res.writeHead(503).end();
          }
          return;
        }
        if (site === 'owner' && url.pathname === '/')
          res.setHeader(
            'Set-Cookie',
            'owner_session=' + session + '; Path=/api/v1/owner/; HttpOnly; SameSite=Strict'
          );
        const file =
          url.pathname === '/' ||
          (site === 'store' && ['/shop', '/checkout'].includes(url.pathname))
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
