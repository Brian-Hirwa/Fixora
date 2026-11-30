import { z } from 'zod'
import { DEFAULT_LIMIT, MAX_LIMIT } from '../lib/pagination.js'
import { ERROR_CODES } from '../lib/ApiError.js'
import { register } from './registry.js'

/**
 * Values shared across resources: the workflow vocabularies, the shapes every
 * endpoint can return, and the query parameters every list accepts.
 *
 * These enums are the same lists the database CHECK constraints enforce. If
 * one changes, change supabase/migrations too - a value accepted here and
 * rejected by Postgres would surface as a 500.
 */

export const RoleSchema = register('Role', z.enum(['admin', 'technician', 'staff']))
export type Role = z.infer<typeof RoleSchema>

export const PrioritySchema = register('Priority', z.enum(['Urgent', 'High', 'Medium', 'Low']))
export type Priority = z.infer<typeof PrioritySchema>

export const RepairStatusSchema = register(
  'RepairStatus',
  z.enum(['Submitted', 'Assigned', 'In Progress', 'Awaiting Parts', 'Completed', 'Verified']),
)
export type RepairStatus = z.infer<typeof RepairStatusSchema>

export const RepairCategorySchema = register(
  'RepairCategory',
  z.enum(['Electrical', 'Plumbing', 'HVAC', 'Furniture', 'IT / AV', 'Structural']),
)
export type RepairCategory = z.infer<typeof RepairCategorySchema>

export const AssetStatusSchema = register(
  'AssetStatus',
  z.enum(['Operational', 'Needs Repair', 'In Maintenance', 'Decommissioned']),
)
export type AssetStatus = z.infer<typeof AssetStatusSchema>

export const DutyStatusSchema = register(
  'DutyStatus',
  z.enum(['On Duty', 'Dispatched', 'Off Duty']),
)
export type DutyStatus = z.infer<typeof DutyStatusSchema>

/** Statuses that mean a repair is still outstanding. Used by counts and workload figures. */
export const OPEN_STATUSES: readonly RepairStatus[] = [
  'Submitted',
  'Assigned',
  'In Progress',
  'Awaiting Parts',
]

// ---------------------------------------------------------------------------
// Reusable request pieces
// ---------------------------------------------------------------------------

/** Path parameter shared by every /:id route. */
export const IdParamSchema = z.object({
  id: z.uuid('Expected a UUID.'),
})

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
})

/** Free-text search shared by the list endpoints. */
export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200).optional(),
})

export const SortDirectionSchema = z.enum(['asc', 'desc'])

// ---------------------------------------------------------------------------
// Reusable response pieces
// ---------------------------------------------------------------------------

export const PageMetaSchema = register(
  'PageMeta',
  z.object({
    page: z.number().int().describe('1-based page number that was returned.'),
    limit: z.number().int().describe('Maximum items per page.'),
    total: z.number().int().describe('Total items matching the filter, across all pages.'),
    totalPages: z.number().int().describe('Total number of pages, or 0 when there are no matches.'),
  }),
)

export const ErrorResponseSchema = register(
  'ErrorResponse',
  z.object({
    error: z.object({
      code: z.enum(ERROR_CODES).describe('Stable, machine-readable error code.'),
      message: z.string().describe('Human-readable explanation, safe to show a user.'),
      details: z
        .record(z.string(), z.unknown())
        .optional()
        .describe('Extra context. VALIDATION_FAILED carries fieldErrors; INVALID_TRANSITION carries the allowed statuses.'),
    }),
  }),
)

/** Builds the `{ data, meta }` envelope every list endpoint returns. */
export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    meta: PageMetaSchema,
  })
}
