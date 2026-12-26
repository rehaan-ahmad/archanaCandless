import { z } from 'zod';
import { paise } from './money';
export { paise };
export * from './pricing';
export function dueDate(capture: Date) {
  return new Date(capture.getTime() + (14 * 24 * 60 + 330) * 60000).toISOString().slice(0, 10);
}
export const publicProduct = z.strictObject({
  id: z.string().min(1),
  slug: z.string().min(1),
  revision: z.int().positive(),
  name: z.string().min(1),
  basePaise: paise.positive(),
  price: paise.positive(),
  scent: z.string(),
  photo: z.string(),
  description: z.string(),
  category: z.string(),
  categorySlug: z.string(),
  categoryPosition: z.int(),
  size: z.string(),
  createdAt: z.string(),
  featuredRank: z.number(),
  variable: z.boolean(),
  alt: z.string(),
});
export { filterProducts } from './filter';
