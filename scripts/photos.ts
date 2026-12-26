import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { Response as LocalResponse } from 'miniflare';

import { readFileSync } from 'node:fs';
export const privateFiles = readFileSync('checks/assets.sha256', 'utf8')
  .split('\n')
  .filter((line) => line.includes('references/'))
  .map((line) => line.slice(0, 64));
type Ticket = { bytes: number; mime: string; expires: number };
export function localPhotos(persist: boolean) {
  const directory = '.local/photos';
  const tickets = new Map<string, Ticket>();
  const files = new Map<string, Buffer>();
  async function read(id: string) {
    if (!/^[a-f0-9-]{36}$/.test(id)) return;
    return persist
      ? readFile(directory + '/' + id + '.webp').catch(() => undefined)
      : files.get(id);
  }
  // Only the authenticated Worker can issue a ticket or look up a private photo.
  async function service(req: { url: string; method: string; json: () => Promise<unknown> }) {
    const path = new URL(req.url).pathname;
    if (path === '/ticket' && req.method === 'POST') {
      const now = Date.now();
      for (const [key, value] of tickets) if (value.expires <= now) tickets.delete(key);
      if (tickets.size >= 100) return new LocalResponse(null, { status: 429 });
      const id = randomUUID();
      const { bytes, mime } = (await req.json()) as Ticket;
      tickets.set(id, { bytes, mime, expires: now + 120000 });
      return LocalResponse.json({ uploadUrl: '/api/v1/owner/local-photo/' + id });
    }
    const data = await read(path.slice(1));
    if (!data) return new LocalResponse(null, { status: 404 });
    const { width, height } = await sharp(data).metadata();
    return LocalResponse.json({ width, height, version: 1 });
  }
  async function upload(ticket: string, mime: string, body: Buffer) {
    const expected = tickets.get(ticket);
    tickets.delete(ticket);
    if (
      !expected ||
      expected.expires <= Date.now() ||
      expected.mime !== mime ||
      expected.bytes !== body.length ||
      body.length > 5000000
    )
      throw Error('Invalid upload');
    if (privateFiles.includes(createHash('sha256').update(body).digest('hex')))
      throw Error('Private reference');
    const signature = body.subarray(0, 12).toString('hex');
    if (!(
      (mime === 'image/jpeg' && signature.startsWith('ffd8ff')) ||
      (mime === 'image/png' && signature.startsWith('89504e470d0a1a0a')) ||
      (mime === 'image/webp' && /^52494646.{8}57454250$/.test(signature))
    ))
      throw Error('Invalid signature');
    const image = sharp(body, { limitInputPixels: 25_000_000, failOn: 'warning' });
    const meta = await image.metadata();
    if (
      !['jpeg', 'png', 'webp'].includes(meta.format) ||
      mime !== 'image/' + meta.format ||
      (meta.pages ?? 1) !== 1
    )
      throw Error('Invalid photo');
    const { data, info } = await image
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    const id = randomUUID();
    if (persist) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(directory + '/' + id + '.webp', data, { flag: 'wx', mode: 0o600 });
    } else files.set(id, data);
    return { publicId: 'local/' + id, version: 1, width: info.width, height: info.height };
  }
  return { service, upload, read };
}
