import { z } from 'zod'
import {
  PaginationQuerySchema,
  paginatedSchema,
  SearchQuerySchema,
  SortDirectionSchema,
} from './common.js'
import { register } from './registry.js'

export const InventoryItemSchema = register(
  'InventoryItem',
  z.object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    category: z.string(),
    quantity: z.number().int().describe('Current stock on hand. Never negative.'),
    minThreshold: z.number().int().describe('Reorder level. At or below this, the item counts as low stock.'),
    unit: z.string().describe('What the quantity counts, e.g. "tubes", "boxes (4pk)".'),
    shelfLocation: z.string().nullable(),
    unitCost: z.number(),
    isLowStock: z.boolean().describe('Derived: quantity <= minThreshold. Not stored.'),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
)

export type InventoryItem = z.infer<typeof InventoryItemSchema>

export const CreateInventoryItemBodySchema = register(
  'CreateInventoryItemBody',
  z.object({
    /** Generated in the SP-XXX-NNN house style when omitted. */
    sku: z.string().trim().min(3).max(40).optional(),
    name: z.string().trim().min(2).max(160),
    category: z.string().trim().min(2).max(60),
    quantity: z.number().int().min(0).default(0),
    minThreshold: z.number().int().min(0).default(0),
    unit: z.string().trim().min(1).max(40).default('units'),
    shelfLocation: z.string().trim().max(60).nullable().optional(),
    unitCost: z.number().min(0).default(0),
  }),
)

export type CreateInventoryItemBody = z.infer<typeof CreateInventoryItemBodySchema>

export const UpdateInventoryItemBodySchema = register(
  'UpdateInventoryItemBody',
  CreateInventoryItemBodySchema.partial()
    // `quantity` is absent here on purpose: stock moves through
    // POST /inventory/:id/adjust so that every movement is a delta and can be
    // attributed. Letting PATCH set an absolute quantity would let two
    // concurrent edits silently discard one another's movement.
    .omit({ quantity: true })
    // `.partial()` keeps the create schema's defaults, which on a PATCH would
    // reset the reorder threshold, the unit and the cost to zero-ish values
    // whenever the caller edited only the name. An omitted field must mean
    // "leave it alone".
    .extend({
      minThreshold: z.number().int().min(0).optional(),
      unit: z.string().trim().min(1).max(40).optional(),
      unitCost: z.number().min(0).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update.',
    }),
)

export type UpdateInventoryItemBody = z.infer<typeof UpdateInventoryItemBodySchema>

export const AdjustStockBodySchema = register(
  'AdjustStockBody',
  z.object({
    delta: z
      .number()
      .int()
      .refine((value) => value !== 0, { message: 'delta must not be zero.' })
      .describe('Signed change: positive restocks, negative consumes.'),
    reason: z.string().trim().max(200).optional(),
  }),
)

export type AdjustStockBody = z.infer<typeof AdjustStockBodySchema>

export const INVENTORY_SORT_FIELDS = ['createdAt', 'name', 'sku', 'quantity'] as const

export const ListInventoryQuerySchema = PaginationQuerySchema.extend(SearchQuerySchema.shape).extend({
  category: z.string().trim().min(1).max(60).optional(),
  lowStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true'))
    .describe('When true, returns only items at or below their reorder threshold.'),
  sort: z.enum(INVENTORY_SORT_FIELDS).default('createdAt'),
  direction: SortDirectionSchema.default('desc'),
})

export type ListInventoryQuery = z.infer<typeof ListInventoryQuerySchema>

export const InventoryPageSchema = register('InventoryItemPage', paginatedSchema(InventoryItemSchema))
