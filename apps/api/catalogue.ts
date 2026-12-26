import { CatalogueError } from './editor';
import type { D1Database } from '@cloudflare/workers-types';
import {
  details,
  priceLine,
  startingPrice,
  filterProducts,
  publicProduct,
  draft,
  variablePrice,
  paise,
  SelectionError,
} from '@candles/domain';
import { priceRequest, type CatalogueQuery } from '@candles/contracts';

const published = `SELECT p.id,p.slug,r.rev AS revision,r.details,r.created_at,
 c.name AS category,c.slug AS categorySlug,c.position AS categoryPosition
 FROM products p JOIN revisions r ON r.product_id=p.id AND r.rev=p.current_rev
 JOIN categories c ON c.id=r.category_id WHERE p.hidden=0`;
type Row = {
  id: string;
  slug: string;
  revision: number;
  details: string;
  created_at: string;
  category: string;
  categorySlug: string;
  categoryPosition: number;
};
export async function readProduct(db: D1Database, slug: string) {
  const row = await db
    .prepare(published + ' AND p.slug=?')
    .bind(slug)
    .first<Row>();
  if (!row) return null;
  const item = draft.parse(JSON.parse(row.details));
  return {
    id: row.id,
    slug,
    revision: row.revision,
    ...item,
    price: startingPrice(item),
    variable: variablePrice(item),
  };
}

export async function catalogue(
  db: D1Database,
  limit: number,
  cursor: string,
  filters: CatalogueQuery = {}
) {
  // Page the normal store read in D1. Price sorting needs the validated option amounts.
  const direct =
    !filters.q &&
    !filters.scent &&
    !filters.size &&
    !filters.category &&
    filters.minPaise === undefined &&
    filters.maxPaise === undefined &&
    filters.sort !== 'low' &&
    filters.sort !== 'high';
  const order =
    filters.sort === 'newest'
      ? 'julianday(r.created_at) DESC'
      : "COALESCE(NULLIF(json_extract(r.details,'$.featuredRank'),0),1e20)";
  const start = Number(cursor);
  if (!/^\d{0,10}$/.test(cursor)) throw new CatalogueError(422, 'Invalid cursor.', 'cursor');
  const candidates = [];
  let offset = direct ? start : 0;
  const batch = direct ? limit + 1 : 30;
  while (true) {
    const { results } = await db
      .prepare(published + ' ORDER BY ' + order + ',p.id LIMIT ? OFFSET ?')
      .bind(batch, offset)
      .all<Row>();
    for (const row of results) {
      const product = draft.parse(JSON.parse(row.details));
      const cover = product.photos[0];
      const scentGroup = product.groups.find((g) => g.id === 'scent');
      const scent =
        product.attributes.scent ??
        (scentGroup?.kind === 'single'
          ? (scentGroup.choices.find((c) => !c.disabled)?.label ?? '')
          : '');
      const size = product.attributes.size ?? '';
      const price = startingPrice(product);
      candidates.push(
        publicProduct.parse({
          id: row.id,
          slug: row.slug,
          revision: row.revision,
          name: product.name,
          description: product.description,
          category: row.category,
          categorySlug: row.categorySlug,
          categoryPosition: row.categoryPosition,
          size,
          createdAt: row.created_at,
          featuredRank: product.featuredRank,
          basePaise: product.basePaise,
          price,
          variable: variablePrice(product),
          photo: cover.publicId,
          alt: cover.alt,
          scent,
        })
      );
    }
    if (direct || results.length < batch) break;
    offset += batch;
  }
  const items = direct ? candidates : filterProducts(candidates, filters).slice(start);
  return {
    items: items.slice(0, limit),
    nextCursor: items.length > limit ? btoa(String(start + limit)) : null,
  };
}

export async function quote(db: D1Database, body: unknown) {
  const result = priceRequest.safeParse(body);
  if (!result.success) {
    const path = result.error.issues[0].path.join('.');
    throw new SelectionError(
      path.endsWith('.quantity') ? 'QUANTITY' : 'INVALID_LINES',
      path || 'lines'
    );
  }
  const ids = [...new Set(result.data.lines.map((l) => l.productId))];
  const { results } = await db
    .prepare(published + ' AND p.id IN (' + ids.map(() => '?').join(',') + ')')
    .bind(...ids)
    .all<Row>();
  const products = new Map(
    results.map((row) => [
      row.id,
      { revision: row.revision, product: details.parse(JSON.parse(row.details)) },
    ])
  );
  const lines = result.data.lines.map((line, index) => {
    const current = products.get(line.productId);
    if (!current || current.revision !== line.revision)
      throw new SelectionError('PRICE_CHANGED', 'lines.' + index + '.revision');
    try {
      return priceLine(current.product, line);
    } catch (error) {
      if (error instanceof SelectionError)
        throw new SelectionError(error.message, 'lines.' + index + '.' + error.field);
      throw error;
    }
  });
  return {
    lines,
    productPaise: paise.parse(lines.reduce((sum, l) => sum + l.linePaise, 0)),
    feePaise: 0,
    currency: 'INR',
  };
}
