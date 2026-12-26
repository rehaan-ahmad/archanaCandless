import type { publicProduct } from './index';
type Candle = typeof publicProduct._output;
type Filters = {
  q?: string;
  category?: string;
  scent?: string;
  size?: string;
  minPaise?: number;
  maxPaise?: number;
  sort?: string;
};
export function filterProducts(items: Candle[], filters: Filters) {
  const q = filters.q?.trim().toLowerCase();
  return items
    .filter(
      (c) =>
        (!q ||
          [c.name, c.description, c.scent, c.category, c.size]
            .join(' ')
            .toLowerCase()
            .includes(q)) &&
        (!filters.category || filters.category === c.categorySlug) &&
        (!filters.scent || filters.scent === c.scent) &&
        (!filters.size || filters.size === c.size) &&
        c.price >= (filters.minPaise ?? 0) &&
        c.price <= (filters.maxPaise ?? Number.MAX_SAFE_INTEGER)
    )
    .sort(
      (a, b) =>
        (filters.sort === 'newest'
          ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
          : filters.sort === 'low'
            ? a.price - b.price
            : filters.sort === 'high'
              ? b.price - a.price
              : (a.featuredRank || Infinity) - (b.featuredRank || Infinity)) ||
        a.id.localeCompare(b.id)
    );
}
