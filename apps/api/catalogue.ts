import type { D1Database } from '@cloudflare/workers-types';
import {
  details,
  priceLine,
  startingPrice,
  publicProduct,
  paise,
  SelectionError,
} from '@candles/domain';
import { priceRequest } from '@candles/contracts';

const published = `SELECT p.id,p.slug,r.rev AS revision,r.details
FROM products p JOIN revisions r ON r.product_id=p.id AND r.rev=p.current_rev
WHERE p.hidden=0`;
type Row = { id: string; slug: string; revision: number; details: string };
export async function catalogue(db: D1Database, limit: number, cursor = '') {
  const { results } = await db
    .prepare(published + ' AND p.id>? ORDER BY p.id LIMIT ?')
    .bind(cursor, limit + 1)
    .all<Row>();
  const items = results.slice(0, limit).map(({ id, slug, revision, details: raw }) => {
    const product = details.parse(JSON.parse(raw));
    const cover = product.photos[0];
    const scentGroup = product.groups.find((g) => g.id === 'scent');
    const scent =
      product.attributes.scent ??
      (scentGroup?.kind === 'single' ? scentGroup.choices[0].label : '');
    return publicProduct.parse({
      id,
      slug,
      revision,
      name: product.name,
      basePaise: product.basePaise,
      price: startingPrice(product),
      photo: cover?.publicId ?? '',
      alt: cover?.alt ?? product.name,
      scent,
    });
  });
  return {
    items,
    nextCursor: results.length > limit ? btoa(encodeURIComponent(items.at(-1)!.id)) : null,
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
