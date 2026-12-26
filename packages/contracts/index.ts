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
  return routes.find((r) => r.method === method && r.path === path);
}
export const query = z.strictObject({
  cursor: z.string().min(1).max(2048).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type CatalogueQuery = operations['listProducts']['parameters']['query'];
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
