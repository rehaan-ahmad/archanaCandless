import api from '../../contracts/openapi.json';
import { z } from 'zod';
import type { operations } from './api';
export type { operations };
export type Audience = 'owner' | 'store';
export const base = api.servers[0].url;
export const routes = Object.entries(api.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, spec]) => ({
    path: base + path,
    method: method.toUpperCase(),
    audience: spec.tags[0],
    security: spec.security,
    id: spec.operationId as keyof operations,
  }))
);
export function route(method: string, path: string) {
  const parts = path.split('/');
  for (const r of routes) {
    if (r.method !== method) continue;
    const pattern = r.path.split('/');
    if (parts.length !== pattern.length) continue;
    const params: Record<string, string> = {};
    if (
      pattern.every((part, i) => {
        if (!part.startsWith('{')) return part === parts[i];
        params[part.slice(1, -1)] = parts[i];
        return /^[a-zA-Z0-9_-]{1,128}$/.test(parts[i]);
      })
    )
      return { ...r, params };
  }
}
export const query = z.strictObject({
  q: z.string().max(200).optional(),
  state: z.string().max(40).optional(),
  category: z.string().max(128).optional(),
  scent: z.string().max(128).optional(),
  size: z.string().max(128).optional(),
  minPaise: z.coerce.number().int().nonnegative().optional(),
  maxPaise: z.coerce.number().int().nonnegative().optional(),
  sort: z.enum(['featured', 'newest', 'low', 'high']).optional(),
  cursor: z.string().min(1).max(2048).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type CatalogueQuery = z.infer<typeof query>;
export const login = z.strictObject({ nonce: z.uuid(), credential: z.string().min(1).max(256) });
export const priceRequest = z.strictObject({
  lines: z
    .array(
      z.strictObject({
        productId: z.string().min(1).max(256),
        revision: z.int().positive(),
        quantity: z.int().min(1).max(99),
        // Resolve group IDs before validating each value against its published kind.
        options: z.record(z.string(), z.unknown()),
      })
    )
    .min(1)
    .max(30),
});

export const slug = z
  .string()
  .max(90)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const version = z.int().positive();
const category = z.strictObject({ name: z.string().trim().min(1).max(100), slug });
export const catalogueWrites = {
  createCategory: category,
  renameCategory: category.extend({ version, position: z.int() }),
  createDraft: z.strictObject({ slug, details: z.record(z.string(), z.unknown()) }),
  saveRevision: z.strictObject({ version, details: z.record(z.string(), z.unknown()) }),
  publishProduct: z.strictObject({ version }),
  hideProduct: z.strictObject({ version }),
  signUpload: z.strictObject({
    mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    bytes: z.int().min(1).max(5000000),
  }),
};
