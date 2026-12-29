import { z } from 'zod';

/** Planning > WBS Progress (PD-057): computed on every request, nothing stored (PD-005). */

/**
 * Amounts of an element including everything below it. Quantities are not rolled up: the items
 * under an element have different units.
 */
export const WbsProgressAmounts = z.object({
  boqAmount: z.string(),
  orderedAmount: z.string(),
  balanceAmount: z.string(),
  /** Ordered amount as a percentage of BoQ amount; null without a BoQ amount. */
  orderedPercent: z.string().nullable(),
});

export type WbsProgressAmounts = z.infer<typeof WbsProgressAmounts>;

/** One item on one element. Balance = BoQ less ordered; percent is by quantity. */
export const WbsProgressItem = WbsProgressAmounts.extend({
  itemId: z.uuid(),
  itemCode: z.string(),
  description: z.string(),
  unitCode: z.string(),
  boqQuantity: z.string(),
  indentedQuantity: z.string(),
  orderedQuantity: z.string(),
  balanceQuantity: z.string(),
});

export type WbsProgressItem = z.infer<typeof WbsProgressItem>;

export const WbsProgressNode = WbsProgressAmounts.extend({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  code: z.string(),
  name: z.string(),
  level: z.number().int(),
  isActive: z.boolean(),
  items: z.array(WbsProgressItem),
});

export type WbsProgressNode = z.infer<typeof WbsProgressNode>;

/** A flat list in tree order, like WbsTreeResponse. */
export const WbsProgressResponse = z.object({
  hasApprovedBoq: z.boolean(),
  nodes: z.array(WbsProgressNode),
});

export type WbsProgressResponse = z.infer<typeof WbsProgressResponse>;
