import { z } from 'zod'
import {
  DutyStatusSchema,
  PaginationQuerySchema,
  paginatedSchema,
  SearchQuerySchema,
} from './common.js'
import { register } from './registry.js'

/**
 * A technician is a profile with trade details attached. The two job counts are
 * computed from the repairs table on every read rather than stored, so they
 * cannot drift from the actual board.
 */
export const TechnicianSchema = register(
  'Technician',
  z.object({
    id: z.uuid().describe('The technician profile id. Use this value when assigning a repair.'),
    name: z.string(),
    email: z.string(),
    specialty: z.string(),
    phone: z.string().nullable(),
    dutyStatus: DutyStatusSchema,
    activeJobsCount: z
      .number()
      .int()
      .describe('Derived: assigned repairs not yet Completed or Verified.'),
    completedJobsTotal: z
      .number()
      .int()
      .describe('Derived: assigned repairs that reached Completed or Verified.'),
  }),
)

export type Technician = z.infer<typeof TechnicianSchema>

export const UpdateTechnicianBodySchema = register(
  'UpdateTechnicianBody',
  z
    .object({
      specialty: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(40).nullable().optional(),
      dutyStatus: DutyStatusSchema.optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update.',
    }),
)

export type UpdateTechnicianBody = z.infer<typeof UpdateTechnicianBodySchema>

export const ListTechniciansQuerySchema = PaginationQuerySchema.extend(SearchQuerySchema.shape).extend({
  dutyStatus: DutyStatusSchema.optional(),
  specialty: z.string().trim().min(1).max(120).optional(),
})

export type ListTechniciansQuery = z.infer<typeof ListTechniciansQuerySchema>

export const TechnicianPageSchema = register('TechnicianPage', paginatedSchema(TechnicianSchema))
