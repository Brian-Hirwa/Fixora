import { z } from 'zod'
import { AssetStatusSchema, PrioritySchema, RepairCategorySchema, RepairStatusSchema } from './common.js'
import { register } from './registry.js'

/**
 * One request that answers everything the dashboard shows, so the page does not
 * need six round trips to render its header.
 */
export const DashboardStatsSchema = register(
  'DashboardStats',
  z.object({
    repairs: z.object({
      total: z.number().int(),
      open: z.number().int().describe('Not yet Completed or Verified.'),
      overdueUrgent: z
        .number()
        .int()
        .describe('Urgent repairs still open after more than 24 hours.'),
      byStatus: z.record(RepairStatusSchema, z.number().int()).describe('Every status, including zero counts.'),
      byPriority: z.record(PrioritySchema, z.number().int()),
      openByCategory: z.record(RepairCategorySchema, z.number().int()),
      completedLast7Days: z.number().int(),
      averageHoursToComplete: z
        .number()
        .nullable()
        .describe('Mean wall-clock hours from report to completion, or null with nothing completed yet.'),
    }),
    assets: z.object({
      total: z.number().int(),
      byStatus: z.record(AssetStatusSchema, z.number().int()),
      needingAttention: z.number().int().describe('Needs Repair or In Maintenance.'),
      warrantyExpiringSoon: z.number().int().describe('Warranty ends within 90 days.'),
    }),
    inventory: z.object({
      totalItems: z.number().int(),
      lowStockCount: z.number().int(),
      outOfStockCount: z.number().int(),
      stockValue: z.number().describe('Sum of quantity x unitCost across all items.'),
    }),
    technicians: z.object({
      total: z.number().int(),
      onDuty: z.number().int(),
      unassignedOpenRepairs: z.number().int().describe('Open repairs with nobody assigned.'),
    }),
  }),
)

export type DashboardStats = z.infer<typeof DashboardStatsSchema>

export const HealthSchema = register(
  'Health',
  z.object({
    status: z.enum(['ok', 'degraded']),
    uptimeSeconds: z.number(),
    database: z.object({
      reachable: z.boolean(),
      latencyMs: z.number().nullable(),
    }),
  }),
)

export type Health = z.infer<typeof HealthSchema>
