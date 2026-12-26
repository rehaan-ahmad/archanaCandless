import type { D1Database, D1PreparedStatement, Fetcher } from '@cloudflare/workers-types';
import { catalogueWrites } from '@candles/contracts';
import {
  draft,
  startingPrice,
  type Draft,
  type Category,
  type ProductRecord,
} from '@candles/domain';

export class CatalogueError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field = 'catalogue'
  ) {
    super(message);
  }
}
const stale = () => new CatalogueError(409, 'This item changed. Reload before editing again.');
const invalid = (message: string, field: string) => new CatalogueError(422, message, field);

const records = `SELECT p.id,p.slug,p.version,p.latest_rev revision,p.current_rev published,r.details,
 CASE WHEN p.current_rev IS NULL THEN 'Draft' WHEN p.hidden THEN 'Hidden'
 WHEN p.current_rev!=p.latest_rev THEN 'Published with draft' ELSE 'Published' END state
 FROM products p JOIN revisions r ON r.product_id=p.id AND r.rev=p.latest_rev`;
type Stored = Omit<ProductRecord, 'details'> & { details: string };
function unpack(row: Stored): ProductRecord {
  return { ...row, details: draft.parse(JSON.parse(row.details)) };
}
async function inspect(db: D1Database, id: string) {
  const row = await db
    .prepare(records + ' WHERE p.id=?')
    .bind(id)
    .first<Stored>();
  if (!row) throw new CatalogueError(404, 'Product not found.');
  return unpack(row);
}
export async function ownerList(
  db: D1Database,
  products: boolean,
  params: URLSearchParams,
  limit: number,
  cursor: string
) {
  const where = products ? "json_extract(details,'$.name')" : 'name';
  const state = products && params.has('state') ? ' AND lower(state)=lower(?)' : '';
  const results = await db
    .prepare(
      `SELECT * FROM (${products ? records : 'SELECT * FROM categories'}) WHERE id>? AND instr(lower(${where}),lower(?))>0${state} ORDER BY id LIMIT ?`
    )
    .bind(cursor, params.get('q') ?? '', ...(state ? [params.get('state')] : []), limit + 1)
    .all<Stored | Category>();
  const page = results.results.slice(0, limit);
  return {
    items: page.map((item) => ('details' in item ? unpack(item) : item)),
    nextCursor: results.results.length > limit ? btoa(page.at(-1)!.id) : null,
  };
}
async function validatePublication(db: D1Database, images: Fetcher, item: Draft) {
  if (
    !item.categoryId ||
    !(await db.prepare('SELECT id FROM categories WHERE id=?').bind(item.categoryId).first())
  )
    throw invalid('Choose a category.', 'categoryId');
  if (!item.description) throw invalid('Enter a description.', 'description');
  if (item.basePaise <= 0) throw invalid('Enter a positive price.', 'basePaise');
  if (!item.photos.length) throw invalid('Add at least one photo.', 'photos');
  for (const [index, p] of item.photos.entries()) {
    if (!p.alt || p.position !== index)
      throw invalid('Check photo order and alternative text.', 'photos');
    if (
      ['test/rose', 'test/ivory', 'test/blush', 'test/olive'].includes(p.publicId) &&
      p.version === 1 &&
      p.width === 1600 &&
      p.height === 1600
    )
      continue;
    if (!/^local\/[a-f0-9-]{36}$/.test(p.publicId)) throw invalid('Unknown photo.', 'photos');
    const response = await images.fetch('http://photos/' + p.publicId.slice(6));
    if (!response.ok) throw invalid('Upload this photo again.', 'photos');
    const saved = await response.json<{ version: number; width: number; height: number }>();
    if (saved.version !== p.version || saved.width !== p.width || saved.height !== p.height)
      throw invalid('Photo metadata changed.', 'photos');
  }
  for (const g of item.groups) {
    if (
      !g.label.trim() ||
      (g.kind !== 'text' &&
        (!g.choices.some((c) => !c.disabled) || g.choices.some((c) => !c.label.trim())))
    )
      throw invalid('Check option labels and choices.', 'groups');
  }
  const maximum = item.groups.reduce(
    (sum, g) =>
      sum + (g.kind === 'text' ? g.textPaise : Math.max(...g.choices.map((c) => c.extraPaise))),
    item.basePaise
  );
  if (!Number.isSafeInteger(maximum * 99 * 30) || startingPrice(item) > maximum)
    throw invalid('Price is too large.', 'basePaise');
}

type Change = { id: string; state: string; version: number };
type Edit = keyof typeof catalogueWrites;
export async function edit(
  db: D1Database,
  images: Fetcher,
  request: Request,
  op: Edit,
  target: string | undefined,
  traceId: string
) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    throw new CatalogueError(400, 'Send JSON.');
  const raw = await request.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new CatalogueError(400, 'Invalid JSON.');
  }
  const checked = catalogueWrites[op].safeParse(body);
  if (!checked.success)
    throw invalid('Check the fields and try again.', checked.error.issues[0].path.join('.'));
  const input = checked.data;
  if ('mime' in input) {
    const ticket = await images.fetch('http://photos/ticket', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (!ticket.ok) throw new CatalogueError(ticket.status, 'Photo service unavailable.');
    return { data: await ticket.json<object>(), status: 200 };
  }
  const scope = 'owner/' + op + '/' + (target ?? '');
  const key = request.headers.get('idempotency-key');
  const keyed = request.method === 'POST';
  if (keyed && (!key?.trim() || key.length > 200))
    throw invalid('Provide an idempotency key.', 'Idempotency-Key');
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))
  ).join('-');
  async function replay() {
    if (!keyed) return;
    const saved = await db
      .prepare('SELECT request_digest,state FROM operations WHERE scope=? AND key=?')
      .bind(scope, key)
      .first<{ request_digest: string; state: string }>();
    if (!saved) return;
    if (saved.request_digest !== digest)
      throw new CatalogueError(409, 'This key was already used for another request.');
    return { data: JSON.parse(saved.state) as Change, status: 200 };
  }
  const previous = await replay();
  if (previous) return previous;
  const id = target ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const version = 'version' in input ? input.version : 0;
  const sql = (statement: string, ...values: unknown[]) => db.prepare(statement).bind(...values);
  const batch: D1PreparedStatement[] = [];
  const category = op === 'createCategory' || op === 'renameCategory';
  // A stale version produces a NULL audit resource. Its NOT NULL constraint aborts the whole batch.
  if (target)
    batch.push(
      sql(
        `INSERT INTO audit(actor,action,resource,event_at,trace_id) VALUES ('owner',?,(SELECT id FROM ${category ? 'categories' : 'products'} WHERE id=? AND version=?),?,?)`,
        op,
        id,
        version,
        now,
        traceId
      )
    );
  else
    batch.push(
      sql(
        "INSERT INTO audit(actor,action,resource,event_at,trace_id) VALUES('owner',?,?,?,?)",
        op,
        id,
        now,
        traceId
      )
    );
  let state = 'Draft';
  if ('name' in input) {
    state = 'Active';
    batch.push(
      'position' in input
        ? sql(
            'UPDATE categories SET name=?,slug=?,position=?,version=version+1 WHERE id=? AND version=?',
            input.name,
            input.slug,
            input.position,
            id,
            version
          )
        : sql('INSERT INTO categories(id,slug,name) VALUES(?,?,?)', id, input.slug, input.name)
    );
  } else {
    const current = target ? await inspect(db, id) : null;
    if (current && current.version !== version) throw stale();
    if ('details' in input) {
      const parsed = draft.safeParse(input.details);
      if (!parsed.success)
        throw invalid(
          'Check the product fields and option choices.',
          parsed.error.issues[0].path.join('.')
        );
      const item = parsed.data;
      const revision = (current?.revision ?? 0) + 1;
      if ('slug' in input)
        batch.push(sql('INSERT INTO products(id,slug,latest_rev) VALUES(?,?,1)', id, input.slug));
      else
        batch.push(
          sql(
            'UPDATE products SET latest_rev=?,version=version+1 WHERE id=? AND version=?',
            revision,
            id,
            version
          )
        );
      batch.push(
        sql(
          'INSERT INTO revisions(product_id,rev,category_id,details,created_at) VALUES(?,?,?,?,?)',
          id,
          revision,
          item.categoryId || null,
          JSON.stringify(item),
          now
        )
      );
      if (current?.state.startsWith('Published')) state = 'Published with draft';
      else if (current?.state === 'Hidden') state = 'Hidden';
    } else if (current && op === 'publishProduct') {
      await validatePublication(db, images, current.details);
      state = 'Published';
      batch.push(
        sql(
          'UPDATE products SET current_rev=latest_rev,hidden=0,version=version+1 WHERE id=? AND version=?',
          id,
          version
        )
      );
    } else {
      if (!current?.state.startsWith('Published'))
        throw new CatalogueError(409, 'Only published products can be hidden.');
      state = 'Hidden';
      batch.push(
        sql('UPDATE products SET hidden=1,version=version+1 WHERE id=? AND version=?', id, version)
      );
    }
  }
  const data = { id, version: version + 1, state };
  if (keyed)
    batch.push(
      sql(
        'INSERT INTO operations(scope,key,request_digest,resource_id,state,created_at) VALUES(?,?,?,?,?,?)',
        scope,
        key,
        digest,
        id,
        JSON.stringify(data),
        now
      )
    );
  try {
    await db.batch(batch);
  } catch (error) {
    const saved = await replay();
    if (saved) return saved;
    const message = String(error);
    if (message.includes('audit.resource')) throw stale();
    if (message.includes('UNIQUE'))
      throw new CatalogueError(409, 'This slug is already in use.', 'slug');
    if (message.includes('FOREIGN KEY'))
      throw invalid('Choose an existing category.', 'categoryId');
    throw error;
  }
  return { data, status: target ? 200 : 201 };
}
export { inspect };
