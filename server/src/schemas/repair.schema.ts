import { z } from 'zod'
import {
  PaginationQuerySchema,
  paginatedSchema,
  PrioritySchema,
  RepairCategorySchema,
  RepairStatusSchema,
  SearchQuerySchema,
  SortDirectionSchema,
} from './common.js'
import { register } from './registry.js'

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

export const RepairActivitySchema = register(
  'RepairActivity',
  z.object({
    id: z.uuid(),
    repairId: z.uuid(),
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable().describe('Null when the actor\'s profile has since been removed.'),
    action: z.string(),
    note: z.string().nullable(),
    createdAt: z.iso.datetime(),
  }),
)

export type RepairActivity = z.infer<typeof RepairActivitySchema>

export const RepairPartSchema = register(
  'RepairPart',
  z.object({
    inventoryItemId: z.uuid(),
    sku: z.string(),
    name: z.string(),
    unit: z.string(),
    quantity: z.number().int(),
    createdAt: z.iso.datetime(),
  }),
)

export type RepairPart = z.infer<typeof RepairPartSchema>

export const RepairSchema = register(
  'Repair',
  z.object({
    id: z.uuid().describe('The API identifier.'),
    ticketNumber: z.string().describe('Human-facing work order reference, e.g. REP-000143.'),
    title: z.string(),
    description: z.string(),

    assetId: z.uuid().nullable(),
    assetTag: z.string().nullable(),
    assetName: z.string().nullable(),

    building: z.string(),
    room: z.string(),
    location: z.string().describe('Derived: "{building} · {room}". Not stored.'),

    category: RepairCategorySchema,
    priority: PrioritySchema,
    status: RepairStatusSchema,

    reportedById: z.uuid(),
    reportedBy: z.string().describe('Full name of the reporter.'),
    reporterEmail: z.string(),

    assignedTechnicianId: z.uuid().nullable(),
    assignedTechnicianName: z.string().nullable(),

    estimatedHours: z.number().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
)

export type Repair = z.infer<typeof RepairSchema>

/** What GET /repairs/:id returns: the repair plus its full history. */
export const RepairDetailSchema = register(
  'RepairDetail',
  RepairSchema.extend({
    activities: z.array(RepairActivitySchema).describe('Newest first.'),
    parts: z.array(RepairPartSchema),
  }),
)

export type RepairDetail = z.infer<typeof RepairDetailSchema>

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export const CreateRepairBodySchema = register(
  'CreateRepairBody',
  z.object({
    title: z.string().trim().min(5, 'Give the fault a recognisable title.').max(200),
    description: z.string().trim().min(10, 'Describe the fault so a technician can prepare.').max(4000),
    assetId: z.uuid().nullable().optional().describe('Link the fault to a registered asset when there is one.'),
    building: z.string().trim().min(1).max(80),
    room: z.string().trim().min(1).max(80),
    category: RepairCategorySchema,
    priority: PrioritySchema.default('Medium'),
    estimatedHours: z.number().min(0).max(1000).nullable().optional(),
    reportedById: z
      .uuid()
      .optional()
      .describe(
        'Admin only: file the report on behalf of another person, as a front desk would. Defaults to the caller.',
      ),
  }),
)

export type CreateRepairBody = z.infer<typeof CreateRepairBodySchema>

export const UpdateRepairBodySchema = register(
  'UpdateRepairBody',
  CreateRepairBodySchema.omit({ reportedById: true })
    .partial()
    // `.partial()` makes a field optional but keeps the default declared on the
    // create schema, which on a PATCH is actively wrong: a request that omits
    // `priority` would silently reset it to Medium. Re-declaring the defaulted
    // field as a plain optional restores the only sensible meaning of an
    // omitted field in a patch - leave it as it is.
    .extend({ priority: PrioritySchema.optional() })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update.',
    }),
)

export type UpdateRepairBody = z.infer<typeof UpdateRepairBodySchema>

export const UpdateRepairStatusBodySchema = register(
  'UpdateRepairStatusBody',
  z.object({
    status: RepairStatusSchema,
    note: z.string().trim().max(1000).optional().describe('Recorded on the activity trail entry.'),
  }),
)

export type UpdateRepairStatusBody = z.infer<typeof UpdateRepairStatusBodySchema>

export const AssignTechnicianBodySchema = register(
  'AssignTechnicianBody',
  z.object({
    technicianId: z.uuid().describe('A technician profile id, from GET /api/technicians.'),
    note: z.string().trim().max(1000).optional(),
  }),
)

export type AssignTechnicianBody = z.infer<typeof AssignTechnicianBodySchema>

export const CreateActivityBodySchema = register(
  'CreateActivityBody',
  z.object({
    action: z.string().trim().min(3).max(200).describe('What happened, in the past tense.'),
    note: z.string().trim().max(1000).optional(),
  }),
)

export type CreateActivityBody = z.infer<typeof CreateActivityBodySchema>

export const AddRepairPartBodySchema = register(
  'AddRepairPartBody',
  z.object({
    inventoryItemId: z.uuid(),
    quantity: z.number().int().min(1).describe('Units taken from stock. Deducted from the inventory item.'),
  }),
)

export type AddRepairPartBody = z.infer<typeof AddRepairPartBodySchema>

// ---------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------

export const REPAIR_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'priority',
  'status',
  'ticketNumber',
] as const

export const ListRepairsQuerySchema = PaginationQuerySchema.extend(SearchQuerySchema.shape).extend({
  status: RepairStatusSchema.optional(),
  priority: PrioritySchema.optional(),
  category: RepairCategorySchema.optional(),
  assignedTo: z
    .union([z.uuid(), z.literal('unassigned')])
    .optional()
    .describe('A technician id, or the literal "unassigned" for repairs with nobody on them.'),
  reportedBy: z.uuid().optional(),
  assetId: z.uuid().optional(),
  building: z.string().trim().min(1).max(80).optional(),
  open: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true'))
    .describe('Shortcut for "not yet Completed or Verified".'),
  sort: z.enum(REPAIR_SORT_FIELDS).default('createdAt'),
  direction: SortDirectionSchema.default('desc'),
})

export type ListRepairsQuery = z.infer<typeof ListRepairsQuerySchema>

/** Path parameters for the parts sub-resource. */
export const RepairPartParamsSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
})

/** Registered envelopes, so the documented responses are named components. */
export const RepairPageSchema = register('RepairPage', paginatedSchema(RepairSchema))
export const RepairActivityListSchema = register(
  'RepairActivityList',
  z.array(RepairActivitySchema),
)
