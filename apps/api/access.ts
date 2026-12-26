import type { D1Database } from '@cloudflare/workers-types';
import { CatalogueError } from './editor';
export const now = () => new Date().toISOString();
export const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('');
export async function digest(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (n) => n.toString(16).padStart(2, '0')
  ).join('');
}
const denied = () => new CatalogueError(401, 'Request a new link.');
export async function grant(
  db: D1Database,
  kind: 'checkout' | 'tracking' | 'status',
  order: string
) {
  const token = random();
  await db
    .prepare('INSERT INTO grants(digest,kind,subject,expires_at) VALUES(?,?,?,?)')
    .bind(await digest(token), kind, order, new Date(Date.now() + 1800000).toISOString())
    .run();
  return token;
}
export function cookie(kind: 'checkout' | 'status', value: string) {
  return (
    kind +
    '_session=' +
    value +
    '; HttpOnly; Secure; SameSite=Strict; Max-Age=1800; Path=/api/v1/' +
    kind
  );
}
export async function subject(db: D1Database, kind: 'checkout' | 'status', request: Request) {
  const values = (request.headers.get('cookie') ?? '')
    .split(';')
    .map((v) => v.trim())
    .filter((v) => v.startsWith(kind + '_session='));
  if (values.length !== 1) throw denied();
  const token = values[0].slice(kind.length + 9);
  const id = await db
    .prepare(
      'SELECT subject FROM grants WHERE digest=? AND kind=? AND revoked_at IS NULL AND expires_at>?'
    )
    .bind(await digest(token), kind, now())
    .first<string>('subject');
  if (!id) throw denied();
  return { id, csrfToken: await digest('csrf:' + token) };
}
export async function exchange(db: D1Database, token: string) {
  const id = await db
    .prepare(
      "UPDATE grants SET revoked_at=? WHERE digest=? AND kind='tracking' AND expires_at>? AND revoked_at IS NULL RETURNING subject"
    )
    .bind(now(), await digest(token), now())
    .first<string>('subject');
  if (!id) throw denied();
  return cookie('status', await grant(db, 'status', id));
}
