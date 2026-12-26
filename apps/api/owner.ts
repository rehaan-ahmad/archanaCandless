import type { D1Database } from '@cloudflare/workers-types';
import { login } from '@candles/contracts';

export interface LocalOwner {
  DB: D1Database;
  OWNER_ORIGIN: string;
  OWNER_DIGEST: string;
  ENVIRONMENT: string;
}

const nonceLifetime = 120_000;
const idleLimit = 30 * 60_000;
const lifetime = 8 * 60 * 60_000;
const challenges = new Map<string, number>();
let attempts = 0;
let retryAt = 0;

async function hash(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function sessionCookie(value: string) {
  return (
    'owner_session=' +
    value +
    '; Path=/api/v1/owner/; Secure; HttpOnly; SameSite=Strict; Max-Age=' +
    (value ? lifetime / 1000 : 0)
  );
}

export class OwnerError extends Error {
  constructor(readonly status: 401 | 403 | 429) {
    super('Owner access denied');
  }
}

function readCookie(request: Request) {
  const matches = request.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .filter((value) => value.startsWith('owner_session='));
  if (matches?.length !== 1) return '';
  return matches[0].slice('owner_session='.length);
}

// A per-run local credential is the only supported identity until Google verification is configured.
export async function authorize(request: Request, env: LocalOwner, operation: string) {
  const now = Date.now();
  const timestamp = new Date(now).toISOString();
  if (
    env.ENVIRONMENT !== 'local' ||
    !env.OWNER_DIGEST ||
    new URL(request.url).origin !== env.OWNER_ORIGIN
  )
    throw new OwnerError(403);
  if (request.method !== 'GET' && request.headers.get('Origin') !== env.OWNER_ORIGIN)
    throw new OwnerError(403);
  if (operation === 'getChallenge') {
    for (const [nonce, expiry] of challenges) if (expiry <= now) challenges.delete(nonce);
    if (challenges.size >= 100) throw new OwnerError(429);
    const nonce = crypto.randomUUID();
    challenges.set(nonce, now + nonceLifetime);
    return { data: { nonce } };
  }
  const oldToken = readCookie(request);
  const digest = await hash(oldToken);
  if (operation === 'signIn') {
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
      throw new OwnerError(403);
    if (now >= retryAt) {
      retryAt = now + 60_000;
      attempts = 0;
    }
    if (++attempts > 10) throw new OwnerError(429);
    const parsed = login.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new OwnerError(401);
    const { nonce, credential } = parsed.data;
    const expiry = challenges.get(nonce);
    challenges.delete(nonce);
    if (!expiry || expiry <= now || (await hash(credential)) !== env.OWNER_DIGEST)
      throw new OwnerError(401);
    attempts = 0;
    const token = crypto.randomUUID() + crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM grants WHERE kind='owner' AND (digest=? OR expires_at<=? OR revoked_at IS NOT NULL OR subject!=?)"
      ).bind(digest, timestamp, env.OWNER_DIGEST),
      env.DB.prepare(
        "INSERT INTO grants(digest,kind,subject,expires_at,last_used) VALUES(?,'owner',?,?,?)"
      ).bind(
        await hash(token),
        env.OWNER_DIGEST,
        new Date(now + lifetime).toISOString(),
        timestamp
      ),
    ]);
    return { data: { csrfToken: await hash('csrf:' + token) }, cookie: sessionCookie(token) };
  }
  if (!oldToken) throw new OwnerError(401);
  const csrfToken = await hash('csrf:' + oldToken);
  if (request.method !== 'GET' && request.headers.get('X-CSRF-Token') !== csrfToken)
    throw new OwnerError(403);
  const logout = operation === 'signOut';
  const grant = await env.DB.prepare(
    "UPDATE grants SET last_used=?,revoked_at=? WHERE digest=? AND kind='owner' AND subject=? AND revoked_at IS NULL AND expires_at>? AND last_used>? RETURNING digest"
  )
    .bind(
      timestamp,
      logout ? timestamp : null,
      digest,
      env.OWNER_DIGEST,
      operation === 'refundPayment' ? new Date(now + lifetime - 300000).toISOString() : timestamp,
      new Date(now - idleLimit).toISOString()
    )
    .first();
  if (!grant) throw new OwnerError(401);
  if (logout) return { data: { signedOut: true }, cookie: sessionCookie('') };
  if (operation === 'session') return { data: { csrfToken } };
}
