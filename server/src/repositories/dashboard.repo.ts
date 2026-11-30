import type { Db } from '../db/types.js'
import { toNumber } from '../lib/dates.js'
import {
  AssetStatusSchema,
  OPEN_STATUSES,
  PrioritySchema,
  RepairCategorySchema,
  RepairStatusSchema,
} from '../schemas/common.js'
import type { DashboardStats } from '../schemas/dashboard.schema.js'

/**
 * Zero-fills a grouped count so every member of an enumeration is present.
 *
 * A dashboard that omits "Awaiting Parts" because nothing is currently awaiting
 * parts forces the client to decide whether a missing key means zero or means
 * the server does not know. Returning every key removes the question.
 */
function zeroFilled<K extends string>(
  keys: readonly K[],
  rows: readonly { key: string; total: number }[],
): Record<K, number> {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>
  for (const row of rows) {
    if ((keys as readonly string[]).includes(row.key)) {
      counts[row.key as K] = row.total
    }
  }
  return counts
}

export async function getDashboardStats(db: Db): Promise<DashboardStats> {
  const [byStatus, byPriority, openByCategory, repairScalars, assetRows, assetScalars, inventoryRow, technicianRow] =
    await Promise.all([
      db.query<{ key: string; total: number }>(
        'select status as key, count(*)::int as total from repairs group by status',
      ),
      db.query<{ key: string; total: number }>(
        'select priority as key, count(*)::int as total from repairs group by priority',
      ),
      db.query<{ key: string; total: number }>(
        `select category as key, count(*)::int as total
           from repairs where status = any($1) group by category`,
        [OPEN_STATUSES],
      ),
      db.query<{
        total: number
        open: number
        overdue_urgent: number
        completed_last_7_days: number
        average_hours: number | string | null
      }>(
        `select
           count(*)::int as total,
           count(*) filter (where status = any($1))::int as open,
           count(*) filter (
             where status = any($1)
               and priority = 'Urgent'
               and created_at < now() - interval '24 hours'
           )::int as overdue_urgent,
           count(*) filter (
             where status in ('Completed', 'Verified')
               and updated_at >= now() - interval '7 days'
           )::int as completed_last_7_days,
           avg(
             extract(epoch from (updated_at - created_at)) / 3600.0
           ) filter (where status in ('Completed', 'Verified')) as average_hours
         from repairs`,
        [OPEN_STATUSES],
      ),
      db.query<{ key: string; total: number }>(
        'select status as key, count(*)::int as total from assets group by status',
      ),
      db.query<{ total: number; needing_attention: number; warranty_expiring_soon: number }>(
        `select
           count(*)::int as total,
           count(*) filter (where status in ('Needs Repair', 'In Maintenance'))::int as needing_attention,
           count(*) filter (
             where warranty_expiry is not null
               and warranty_expiry >= current_date
               and warranty_expiry <= current_date + interval '90 days'
           )::int as warranty_expiring_soon
         from assets`,
      ),
      db.query<{
        total_items: number
        low_stock_count: number
        out_of_stock_count: number
        stock_value: number | string | null
      }>(
        `select
           count(*)::int as total_items,
           count(*) filter (where quantity <= min_threshold)::int as low_stock_count,
           count(*) filter (where quantity = 0)::int as out_of_stock_count,
           coalesce(sum(quantity * unit_cost), 0) as stock_value
         from inventory_items`,
      ),
      db.query<{ total: number; on_duty: number; unassigned_open: number }>(
        `select
           (select count(*)::int from technicians) as total,
           (select count(*)::int from technicians where duty_status = 'On Duty') as on_duty,
           (select count(*)::int from repairs
             where assigned_technician_id is null and status = any($1)) as unassigned_open`,
        [OPEN_STATUSES],
      ),
    ])

  const repairs = repairScalars.rows[0]
  const assets = assetScalars.rows[0]
  const inventory = inventoryRow.rows[0]
  const technicians = technicianRow.rows[0]

  const averageHours = repairs?.average_hours ?? null

  return {
    repairs: {
      total: repairs?.total ?? 0,
      open: repairs?.open ?? 0,
      overdueUrgent: repairs?.overdue_urgent ?? 0,
      byStatus: zeroFilled(RepairStatusSchema.options, byStatus.rows),
      byPriority: zeroFilled(PrioritySchema.options, byPriority.rows),
      openByCategory: zeroFilled(RepairCategorySchema.options, openByCategory.rows),
      completedLast7Days: repairs?.completed_last_7_days ?? 0,
      // Rounded to one decimal: this is a headline figure, and "13.7 hours"
      // carries every bit of meaning that 13.68333... does.
      averageHoursToComplete:
        averageHours === null ? null : Math.round(toNumber(averageHours) * 10) / 10,
    },
    assets: {
      total: assets?.total ?? 0,
      byStatus: zeroFilled(AssetStatusSchema.options, assetRows.rows),
      needingAttention: assets?.needing_attention ?? 0,
      warrantyExpiringSoon: assets?.warranty_expiring_soon ?? 0,
    },
    inventory: {
      totalItems: inventory?.total_items ?? 0,
      lowStockCount: inventory?.low_stock_count ?? 0,
      outOfStockCount: inventory?.out_of_stock_count ?? 0,
      stockValue: Math.round(toNumber(inventory?.stock_value) * 100) / 100,
    },
    technicians: {
      total: technicians?.total ?? 0,
      onDuty: technicians?.on_duty ?? 0,
      unassignedOpenRepairs: technicians?.unassigned_open ?? 0,
    },
  }
}

/** Liveness probe: round-trips one query and reports how long it took. */
export async function pingDatabase(db: Db): Promise<{ reachable: boolean; latencyMs: number | null }> {
  const started = performance.now()
  try {
    await db.query('select 1 as ok')
    return { reachable: true, latencyMs: Math.round(performance.now() - started) }
  } catch {
    return { reachable: false, latencyMs: null }
  }
}
