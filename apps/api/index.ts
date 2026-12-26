import type { D1Database } from '@cloudflare/workers-types';
import { route, query } from '@candles/contracts';
import { SelectionError } from '@candles/domain';
import { authorize, OwnerError, type LocalOwner } from './owner';
import { catalogue, quote } from './catalogue';
import { localAdapters } from './adapters';
interface Env extends LocalOwner {
  DB: D1Database;
  TOKEN: string;

  ENVIRONMENT: string;
  STORAGE_FULL: boolean;
}
// Retain the test inbox for the lifetime of this local Worker environment.
const providers = new WeakMap<Env, ReturnType<typeof localAdapters>>();
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const traceId = crypto.randomUUID();
    function reply(data: object, status = 200, cookie?: string) {
      return Response.json(status === 200 ? { traceId, data } : { traceId, ...data }, {
        status,
        headers: {
          'Cache-Control': 'no-store',
          ...(cookie ? { 'Set-Cookie': cookie } : {}),
          ...(status === 429 ? { 'Retry-After': '60' } : {}),
        },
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
    try {
      if (op.audience === 'owner') {
        const auth = await authorize(request, env, op.id);
        if (auth) return reply(auth.data, 200, auth.cookie);
      }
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
          let cursor = '';
          if (parsed.data.cursor) {
            try {
              cursor = decodeURIComponent(atob(parsed.data.cursor));
            } catch {
              return reply({ code: 'INVALID_QUERY', message: 'Invalid cursor.' }, 422);
            }
          }
          return reply(await catalogue(env.DB, parsed.data.limit ?? 50, cursor));
        }
        case 'priceBag': {
          if (!request.headers.get('content-type')?.startsWith('application/json'))
            return reply({ code: 'BAD_REQUEST', message: 'Send JSON.' }, 400);
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return reply({ code: 'BAD_REQUEST', message: 'Invalid JSON.' }, 400);
          }
          return reply(await quote(env.DB, body));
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
    } catch (error) {
      if (error instanceof OwnerError) {
        if (error.status === 403) return forbidden();
        return reply(
          {
            code: error.status === 429 ? 'RATE_LIMIT' : 'UNAUTHORIZED',
            message: 'Sign in required.',
          },
          error.status
        );
      }
      if (error instanceof SelectionError) {
        if (error.message === 'PRICE_CHANGED')
          return reply({ code: error.message, message: 'Review the new amount.' }, 409);
        return reply(
          {
            code: error.message,
            message: 'Check the selected options.',
            fields: { [error.field]: error.message },
          },
          422
        );
      }
      return reply({ code: 'UNAVAILABLE', message: 'Service unavailable.' }, 503);
    }
  },
};
