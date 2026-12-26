import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { z } from 'zod';
import { CatalogueError } from './editor';
import { digest, now } from './access';
export type DB = D1Database;
export type Batch = D1PreparedStatement[];
export const sql =
  (db: DB) =>
  (query: string, ...args: unknown[]) =>
    db.prepare(query).bind(...args);
export const uid = () => crypto.randomUUID();
export const conflict = (message = 'The record changed. Reload before continuing.') =>
  new CatalogueError(409, message);
export const deny = () => new CatalogueError(403, 'Access denied.');
export const missing = () => new CatalogueError(404, 'Record not found.');
export const field = z
  .string()
  .trim()
  .min(1)
  .max(250)
  .regex(/^[^\p{Cc}]+$/u);
export const version = z.int().positive();
export async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    throw new CatalogueError(400, 'Send JSON.');
  const input = await request.json().catch(() => {
    throw new CatalogueError(400, 'Invalid JSON.');
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new CatalogueError(422, 'Check your input.', parsed.error.issues[0].path.join('.'));
  return parsed.data;
}
export function audit(db: DB, action: string, id: string, trace: string) {
  return sql(db)(
    "INSERT INTO audit(actor,action,resource,event_at,trace_id) VALUES('owner',?,?,?,?)",
    action,
    id,
    now(),
    trace
  );
}
export function job(
  db: DB,
  id: string,
  template: string,
  suffix = '',
  role = 'buyer',
  jobId: string = uid()
) {
  return sql(db)(
    "INSERT OR IGNORE INTO mail(id,order_id,event_key,template,recipient_role,state,next_at) VALUES(?,?,?,?,?,'queued',?)",
    jobId,
    id,
    [id, template, suffix, role].join('/'),
    template,
    role,
    now()
  );
}
export async function operation(db: DB, req: Request, scope: string, input: unknown) {
  const key = req.headers.get('idempotency-key');
  if (!key || !key.trim() || key.length > 200)
    throw new CatalogueError(422, 'Supply an idempotency key.');
  const hash = await digest(JSON.stringify(input));
  const s = sql(db);
  const replay = async () => {
    const old = await s(
      'SELECT request_digest,state FROM operations WHERE scope=? AND key=?',
      scope,
      key
    ).first<{ request_digest: string; state: string }>();
    if (!old) return;
    if (old.request_digest !== hash) throw conflict('This key belongs to a different request.');
    return JSON.parse(old.state) as {
      id: string;
      state: string;
      version: number;
      receipt?: string;
    };
  };
  async function commit(
    batch: Batch,
    data: { id: string; state: string; version: number; receipt?: string }
  ) {
    batch.push(
      s(
        'INSERT INTO operations VALUES(?,?,?,?,?,?)',
        scope,
        key,
        hash,
        data.id,
        JSON.stringify(data),
        now()
      )
    );
    try {
      await db.batch(batch);
      return data;
    } catch (e) {
      const prior = await replay();
      if (prior) return prior;
      if (/constraint|invalid|fixed|manual confirmation|required|evidence|stale/i.test(String(e)))
        throw conflict();
      throw e;
    }
  }
  return { replay, commit };
}
const attempts = new Map<string, { end: number; count: number }>();
export function limit(name: string, max = 30) {
  const time = Date.now();
  let entry = attempts.get(name);
  if (!entry || entry.end <= time) {
    entry = { end: time + 60000, count: 0 };
    attempts.set(name, entry);
  }
  if (++entry.count > max) throw new CatalogueError(429, 'Try again in one minute.');
}
