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
export function countText(text: string) {
  return Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)).length;
}
const field = z
  .string()
  .trim()
  .min(1)
  .max(250)
  .regex(/^[^\p{Cc}]+$/u);
export const buyerSchema = z.strictObject({
  name: field.refine((v) => countText(v) <= 100),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replaceAll(' ', ''))
    .pipe(z.string().regex(/^(?:\+91)?[6-9]\d{9}$/))
    .transform((v) => '+91' + v.slice(-10)),
  address1: field,
  address2: field.optional(),
  city: field,
  state: field,
  pin: z.string().regex(/^[1-9]\d{5}$/),
  instructions: z
    .string()
    .min(1)
    .max(4000)
    .regex(/^[^\p{Cc}]+$/u)
    .refine((v) => countText(v) <= 250)
    .optional(),
});
export type Buyer = z.infer<typeof buyerSchema>;
export const policyVersion = 'test-1';
export * from './content';
