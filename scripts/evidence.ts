import { mkdir, writeFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { sql, uid, type DB } from '../apps/api/business';
import { now } from '../apps/api/access';
import { createHash } from 'node:crypto';
import { privateFiles } from './photos';
const memory = new Map<string, Buffer>();
export async function saveEvidence(
  db: DB,
  order: string,
  mime: string,
  bytes: Buffer,
  persist: boolean
) {
  const s = sql(db);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (
    bytes.length > 5000000 ||
    privateFiles.includes(hash) ||
    !(await s('SELECT 1 FROM orders WHERE id=?', order).first())
  )
    throw Error('Invalid evidence');
  let data: Buffer;
  if (mime === 'application/pdf') {
    const raw = bytes.toString('latin1');
    if (
      !/^%PDF-1\.[0-7]/.test(raw) ||
      !raw.trimEnd().endsWith('%%EOF') ||
      !raw.includes('startxref') ||
      !raw.includes('/Page') ||
      /\/(JavaScript|JS|Launch|OpenAction|EmbeddedFile|RichMedia|URI|Encrypt)\b/i.test(raw)
    )
      throw Error('Invalid document');
    data = bytes;
  } else {
    if (!['image/png', 'image/jpeg'].includes(mime)) throw Error('Invalid type');
    const image = sharp(bytes, { limitInputPixels: 25000000 });
    const meta = await image.metadata();
    if ('image/' + meta.format !== mime || (meta.pages ?? 1) !== 1) throw Error('Invalid image');
    data = await image
      .rotate()
      .resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    mime = 'image/png';
  }
  const id = uid();
  if (persist) {
    await mkdir('.local/evidence', { mode: 0o700, recursive: true });
    await writeFile('.local/evidence/' + id, data, { flag: 'wx', mode: 0o600 });
  } else memory.set(id, data);
  await s(
    "INSERT INTO operations VALUES('private-file',?,?,?,?,?)",
    id,
    hash,
    order,
    mime,
    now()
  ).run();
  return id;
}
export async function readEvidence(db: DB, order: string, id: string, persist: boolean) {
  const mime = await sql(db)(
    "SELECT state FROM operations WHERE scope='private-file' AND key=? AND resource_id=?",
    id,
    order
  ).first<string>('state');
  if (!mime || !/^[-a-f0-9]{36}$/.test(id)) throw Error('Missing file');
  const data = persist ? await readFile('.local/evidence/' + id) : memory.get(id);
  if (!data) throw Error('Missing file');
  return { mime, data };
}
