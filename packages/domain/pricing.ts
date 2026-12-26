import { z } from 'zod';
import { paise } from './money';

const id = z.string().min(1);
const choice = z.strictObject({
  id,
  label: id,
  extraPaise: paise,
  disabled: z.boolean().optional(),
});
const group = z.object({ id, label: id, required: z.boolean() });
const choices = z
  .array(choice)
  .min(1)
  .refine((list) => new Set(list.map((item) => item.id)).size === list.length);
const groups = z
  .array(
    z.discriminatedUnion('kind', [
      group.extend({ kind: z.literal('single'), choices }).strict(),
      group.extend({ kind: z.literal('toggle'), choices: choices.length(1) }).strict(),
      group
        .extend({ kind: z.literal('text'), maxChars: z.int().positive(), textPaise: paise })
        .strict(),
    ])
  )
  .refine((list) => new Set(list.map((g) => g.id)).size === list.length);
export const details = z.object({
  name: id,
  basePaise: paise.positive(),
  groups,
  photos: z.array(z.object({ publicId: id, alt: id })),
  attributes: z.object({ scent: id.optional() }),
});
type Details = z.infer<typeof details>;
export class SelectionError extends Error {
  constructor(
    code: string,
    readonly field: string
  ) {
    super(code);
  }
}
export function startingPrice(product: Details) {
  let amount = product.basePaise;
  for (const g of product.groups) {
    if (!g.required) continue;
    amount +=
      g.kind === 'text'
        ? g.textPaise
        : Math.min(...g.choices.filter((c) => !c.disabled).map((c) => c.extraPaise));
  }
  return paise.parse(amount);
}
export function priceLine(
  product: Details,
  line: {
    productId: string;
    revision: number;
    quantity: number;
    options: Record<string, unknown>;
  }
) {
  const { productId, revision, quantity, options } = line;
  const { name, basePaise, groups } = product;
  let unitPaise = basePaise;
  const selections = [];
  for (const key of Object.keys(options)) {
    if (!groups.some((g) => g.id === key)) throw new SelectionError('UNKNOWN_GROUP', 'options');
  }
  for (const g of groups) {
    const value = Object.hasOwn(options, g.id) ? options[g.id] : undefined;
    const field = 'options.' + g.id;
    if (
      value === undefined ||
      (g.kind === 'text' && value === '') ||
      (g.kind === 'toggle' && value === false)
    ) {
      if (g.required) throw new SelectionError('MISSING_CHOICE', field);
      continue;
    }
    let extraPaise: number;
    let display: string;
    if (g.kind === 'text') {
      if (
        typeof value !== 'string' ||
        (g.required && !value.trim()) ||
        /\p{Cc}/u.test(value) ||
        Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(value)).length >
          g.maxChars
      )
        throw new SelectionError('INVALID_TEXT', field);
      display = value;
      extraPaise = g.textPaise;
    } else {
      const selected =
        g.kind === 'toggle'
          ? value === true
            ? g.choices[0]
            : undefined
          : g.choices.find((c) => c.id === value);
      if (!selected || selected.disabled) throw new SelectionError('UNKNOWN_CHOICE', field);
      display = selected.label;
      extraPaise = selected.extraPaise;
    }
    selections.push({ groupId: g.id, groupLabel: g.label, value, display, extraPaise });
    unitPaise = paise.parse(unitPaise + extraPaise);
  }
  return {
    productId,
    revision,
    name,
    basePaise,
    selections,
    unitPaise,
    quantity,
    linePaise: paise.parse(quantity * unitPaise),
  };
}

const photo = z.strictObject({
  publicId: id,
  alt: z.string().trim().max(250),
  version: z.int().positive(),
  position: z.int().nonnegative(),
  width: z.int().positive(),
  height: z.int().positive(),
});
export const draft = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(5000).default(''),
  categoryId: z.string().max(128).default(''),
  basePaise: paise.default(0),
  photos: z.array(photo).max(8).default([]),
  groups: groups.default([]),
  attributes: z
    .strictObject({
      scent: z.string().trim().min(1).max(100).optional(),
      size: z.string().trim().max(100).optional(),
      wax: z.string().trim().max(100).optional(),
      netWeight: z.string().trim().max(100).optional(),
      labelArea: z.enum(['centre', 'lower']).optional(),
      burnTime: z.string().trim().max(100).optional(),
    })
    .default({}),
  featuredRank: z.int().nonnegative().default(0),
});
export type Draft = z.infer<typeof draft>;
export type Category = {
  id: string;
  name: string;
  slug: string;
  version: number;
  position: number;
};
export type ProductRecord = {
  id: string;
  slug: string;
  version: number;
  revision: number;
  published: number | null;
  state: string;
  details: Draft;
};
export function variablePrice(product: Details) {
  return product.groups.some((g) => {
    if (g.kind === 'text') return !g.required && g.textPaise > 0;
    const amounts = g.choices.filter((c) => !c.disabled).map((c) => c.extraPaise);
    if (!g.required) amounts.push(0);
    return new Set(amounts).size > 1;
  });
}
