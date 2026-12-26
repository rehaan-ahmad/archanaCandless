import { page, settings, editPage, overview } from './content';
import { copy } from '@candles/domain';
import { shipping, isShipping, refund, payLink } from './shipping';
import { access, listOrders, order, transition } from './orders';
import { mailWorker, resend } from './mail';
import { start, payment, webhook } from './payments';
import { CatalogueError, edit, ownerList, inspect } from './editor';
import type { D1Database, Fetcher } from '@cloudflare/workers-types';
import { route, query, catalogueWrites } from '@candles/contracts';
import { SelectionError } from '@candles/domain';
import { authorize, OwnerError, type LocalOwner } from './owner';
import { catalogue, quote, readProduct } from './catalogue';

interface Env extends LocalOwner {
  DB: D1Database;
  IMAGES: Fetcher;
  TOKEN: string;

  ENVIRONMENT: string;
  STORAGE_FULL: boolean;
  STORAGE_PERCENT: number;
}
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const traceId = crypto.randomUUID();
    function reply(data: object, status = 200, cookie?: string) {
      return Response.json(status < 300 ? { traceId, data } : { traceId, ...data }, {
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
    const simulate = url.pathname === '/api/v1/checkout/local' && request.method === 'POST';
    const localLink = url.pathname === '/api/v1/local-postage' && request.method === 'POST';
    const op = route(
      request.method,
      localLink ? '/api/v1/price' : simulate ? '/api/v1/checkout/verify' : url.pathname
    );
    if (!op || request.headers.get('x-audience') !== op.audience) return forbidden();
    try {
      if (env.STORAGE_FULL && (op.id === 'startCheckout' || localLink || simulate))
        return reply({ code: 'STORAGE_LIMIT', message: 'Payments paused.' }, 503);
      if (localLink) {
        if (request.headers.get('origin') !== env.OWNER_ORIGIN.replace(/4$/, '3'))
          return forbidden();
        return reply(await payLink(env.DB, request));
      }
      if (op.id === 'providerEvent')
        return reply(await webhook(env.DB, request, env.TOKEN + '-hook'));
      if (op.audience === 'worker') {
        if (request.headers.get('authorization') !== 'Bearer ' + env.TOKEN + '-mail')
          return forbidden();
        return reply(await mailWorker(env.DB, request, op.params.id, env.OWNER_ORIGIN));
      }
      if (op.audience === 'owner') {
        const auth = await authorize(request, env, op.id);
        if (auth) return reply(auth.data, 200, auth.cookie);
      }
      if (env.STORAGE_FULL && op.id === 'requestShipment')
        return reply({ code: 'STORAGE_LIMIT', message: 'Payments paused.' }, 503);
      if (isShipping(op.id)) {
        const result = await shipping(env.DB, request, op.id, op.params.id, traceId);
        return reply(result.data, result.status);
      }
      if (op.id === 'refundPayment')
        return reply(await refund(env.DB, request, op.params.id, traceId), 202);
      const parsed = query.safeParse(Object.fromEntries(url.searchParams));
      if (
        !parsed.success ||
        [...url.searchParams.keys()].some((key) => url.searchParams.getAll(key).length > 1)
      )
        return reply(
          {
            code: 'INVALID_QUERY',
            message: 'Check query fields.',
            fields: { query: 'Use one limit from 1 to 50.' },
          },
          422
        );
      if (Object.hasOwn(catalogueWrites, op.id)) {
        const result = await edit(
          env.DB,
          env.IMAGES,
          request,
          op.id as keyof typeof catalogueWrites,
          op.params.id,
          traceId
        );
        return reply(result.data, result.status);
      }
      let cursor = '';
      if (parsed.data.cursor) {
        try {
          cursor = atob(parsed.data.cursor);
          if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cursor)) throw Error();
        } catch {
          return reply({ code: 'INVALID_QUERY', message: 'Invalid cursor.' }, 422);
        }
      }
      switch (op.id) {
        case 'ownerCategories':
        case 'ownerProducts':
          return reply(
            await ownerList(
              env.DB,
              op.id === 'ownerProducts',
              url.searchParams,
              parsed.data.limit ?? 50,
              cursor
            )
          );
        case 'inspectProduct':
          return reply(await inspect(env.DB, op.params.id));
        case 'readProduct': {
          const product = await readProduct(env.DB, op.params.slug);
          if (!product) throw new CatalogueError(404, 'Product not found.');
          return reply(product);
        }
        case 'listProducts': {
          const data = await catalogue(env.DB, parsed.data.limit ?? 50, cursor, parsed.data);
          const hash = await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(JSON.stringify(data))
          );
          const etag = '"' + btoa(String.fromCharCode(...new Uint8Array(hash))) + '"';
          if (request.headers.get('if-none-match') === etag)
            return new Response(null, { status: 304, headers: { etag } });
          const response = reply(data);
          response.headers.set('ETag', etag);
          return response;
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
          return reply(await overview(env.DB, env.STORAGE_PERCENT));
        case 'readContent':
          return reply(await page(env.DB, op.params.section));
        case 'ownerContent': {
          const sections = await Promise.all(
            Object.keys(copy).map((key) => page(env.DB, key, true))
          );
          const matches = sections.filter(
            (p) =>
              (!parsed.data.q || p.section.includes(parsed.data.q)) &&
              (!parsed.data.state || parsed.data.state === (p.published ? 'published' : 'draft'))
          );
          const offset = Number(cursor) || 0,
            end = offset + (parsed.data.limit ?? 50);
          return reply({
            items: matches.slice(offset, end),
            nextCursor: end < matches.length ? btoa(String(end)) : null,
          });
        }
        case 'ownerSettings':
          return reply({ ...(await settings(env.DB)), storageFull: env.STORAGE_FULL });
        case 'changeContent':
        case 'changeSettings':
          return reply(
            await editPage(env.DB, op.params.section, request, traceId, op.id === 'changeSettings')
          );

        case 'ownerMail': {
          const size = parsed.data.limit ?? 50;
          const offset = Number(cursor) || 0;
          const state = parsed.data.state ?? '';
          const rows = await env.DB.prepare(
            "SELECT id,template,recipient_role,state,last_code,attempts,order_id FROM mail WHERE (?='' OR state=?) ORDER BY rowid DESC LIMIT ? OFFSET ?"
          )
            .bind(state, state, size + 1, offset)
            .all();
          return reply({
            items: rows.results.slice(0, size),
            nextCursor: rows.results.length > size ? btoa(String(offset + size)) : null,
          });
        }
        case 'resendMessage':
          return reply(await resend(env.DB, op.params.id, request, traceId), 202);
        case 'ownerOrders':
          return reply(await listOrders(env.DB, url.searchParams, cursor));
        case 'inspectOrder':
          return reply(await order(env.DB, op.params.id));
        case 'confirmOrder':
        case 'startOrder':
        case 'packOrder':
          return reply(await transition(env.DB, request, op.params.id, op.id, traceId));
        case 'requestLink':
        case 'exchangeToken':
        case 'readStatus': {
          if (
            request.method === 'POST' &&
            request.headers.get('origin') !== env.OWNER_ORIGIN.replace(/4$/, '3')
          )
            return forbidden();
          const result = await access(env.DB, request, op.id);
          return reply(result.data, result.status, result.cookie);
        }
        case 'startCheckout':
        case 'checkoutState':
        case 'verifyPayment': {
          if (
            request.method === 'POST' &&
            request.headers.get('origin') !== env.OWNER_ORIGIN.replace(/4$/, '3')
          )
            return forbidden();
          if (op.id === 'startCheckout') {
            const result = await start(env.DB, request);
            return reply(result.data, result.status, result.cookie);
          }
          return reply(await payment(env.DB, request, simulate ? 'simulate' : op.id, env.TOKEN));
        }
      }
      return reply({ code: 'NOT_FOUND', message: 'Unavailable.' }, 404);
    } catch (error) {
      if (error instanceof CatalogueError)
        return reply(
          {
            code:
              error.status === 409
                ? 'CONFLICT'
                : error.status === 404
                  ? 'NOT_FOUND'
                  : 'INVALID_DATA',
            message: error.message,
            fields: { [error.field]: error.message },
          },
          error.status
        );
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
