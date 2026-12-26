import { z } from 'zod';
export const paise = z.int().nonnegative();
export function dueDate(capture: Date) {
  return new Date(capture.getTime() + (14 * 24 * 60 + 330) * 60000).toISOString().slice(0, 10);
}
export const publicProduct = z.strictObject({
  id: z.string().min(1),
  slug: z.string().min(1),
  revision: z.int().positive(),
  name: z.string().min(1),
  basePaise: paise.positive(),
});
