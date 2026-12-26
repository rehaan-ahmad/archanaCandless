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
export const query = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).optional() });
export type CatalogueQuery = operations['listProducts']['parameters']['query'];
