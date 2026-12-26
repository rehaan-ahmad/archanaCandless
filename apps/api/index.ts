import type { D1Database } from '@cloudflare/workers-types';
import { route, query } from '@candles/contracts';
import { publicProduct } from '@candles/domain';
import { localAdapters } from './adapters';
interface Env {
  DB: D1Database;
  TOKEN: string;
  SESSION: string;
  ENVIRONMENT: string;
  STORAGE_FULL: boolean;
}
// Retain the test inbox for the lifetime of this local Worker environment.
const providers = new WeakMap<Env, ReturnType<typeof localAdapters>>();
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const traceId = crypto.randomUUID();
    function reply(data: object, status = 200) {
      return Response.json(status === 200 ? { traceId, data } : { traceId, ...data }, {
        status,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    const forbidden = () => reply({ code: 'FORBIDDEN', message: 'Access denied.' }, 403);
    if (
      env.ENVIRONMENT !== 'local' ||
      !env.TOKEN ||
      request.headers.get('x-binding') !== env.TOKEN ||
      !['localhost', '127.0.0.1'].includes(url.hostname)
    )
      return forbidden();
    const op = route(request.method, url.pathname);
    if (!op || op.audience === 'worker' || request.headers.get('x-audience') !== op.audience)
      return forbidden();
    if (
      op.audience === 'owner' &&
      (!env.SESSION ||
        !request.headers
          .get('cookie')
          ?.split(/; */)
          .includes('owner_session=' + env.SESSION))
    )
      return reply({ code: 'UNAUTHORIZED', message: 'Sign in required.' }, 401);
    const parsed = query.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success || url.searchParams.getAll('limit').length > 1)
      return reply(
        {
          code: 'INVALID_QUERY',
          message: 'Check query fields.',
          fields: { query: 'Use one limit from 1 to 50.' },
        },
        422
      );
    let adapters = providers.get(env);
    if (!adapters) {
      adapters = localAdapters(env.STORAGE_FULL);
      providers.set(env, adapters);
    }
    switch (op.id) {
      case 'listProducts': {
        try {
          const { results } = await env.DB.prepare(
            "SELECT p.id,p.slug,r.rev revision,json_extract(r.details,'$.name') name,json_extract(r.details,'$.basePaise') basePaise FROM products p JOIN revisions r ON r.product_id=p.id AND r.rev=p.current_rev WHERE p.hidden=0 ORDER BY p.id LIMIT ?"
          )
            .bind(parsed.data.limit ?? 50)
            .all();
          return reply({ items: results.map((row) => publicProduct.parse(row)), nextCursor: null });
        } catch {
          return reply({ code: 'UNAVAILABLE', message: 'Catalogue unavailable.' }, 503);
        }
      }
      case 'ownerSummary':
        return reply({ storageFull: env.STORAGE_FULL, paymentsEnabled: false });
      case 'ownerMail':
        return reply({ items: adapters.messages, nextCursor: null });
      case 'startCheckout':
        if (env.STORAGE_FULL)
          return reply({ code: 'STORAGE_LIMIT', message: 'Payments paused.' }, 503);
    }
    return reply({ code: 'NOT_FOUND', message: 'Unavailable.' }, 404);
  },
};
