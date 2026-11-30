import type { Db } from '../db/types.js'
import { offsetOf, paginate, type Paginated } from '../lib/pagination.js'
import { OPEN_STATUSES, type DutyStatus } from '../schemas/common.js'
import type {
  ListTechniciansQuery,
  Technician,
  UpdateTechnicianBody,
} from '../schemas/technician.schema.js'

interface TechnicianRow {
  id: string
  name: string
  email: string
  specialty: string
  phone: string | null
  duty_status: DutyStatus
  active_jobs_count: number
  completed_jobs_total: number
}

function toTechnician(row: TechnicianRow): Technician {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    specialty: row.specialty,
    phone: row.phone,
    dutyStatus: row.duty_status,
    activeJobsCount: row.active_jobs_count,
    completedJobsTotal: row.completed_jobs_total,
  }
}

/**
 * Workload is aggregated from `repairs` on every read rather than kept as
 * counters on the technician row. A stored counter has to be maintained by
 * every path that touches a repair - assignment, reassignment, status change,
 * deletion - and the first path that forgets leaves the figure permanently
 * wrong. Counting is cheap here and cannot drift.
 *
 * `$1` is the list of open statuses.
 */
function selectTechnician(openStatuses: string): string {
  return `
  select
    t.profile_id as id,
    p.full_name  as name,
    p.email      as email,
    t.specialty,
    t.phone,
    t.duty_status,
    (select count(*)::int from repairs r
      where r.assigned_technician_id = t.profile_id
        and r.status = any(${openStatuses})) as active_jobs_count,
    (select count(*)::int from repairs r
      where r.assigned_technician_id = t.profile_id
        and not (r.status = any(${openStatuses}))) as completed_jobs_total
  from technicians t
  join profiles p on p.id = t.profile_id
`
}

export async function listTechnicians(
  db: Db,
  query: ListTechniciansQuery,
): Promise<Paginated<Technician>> {
  const values: unknown[] = []
  const clauses: string[] = ['1 = 1']
  const add = (fragment: (placeholder: string) => string, value: unknown) => {
    values.push(value)
    clauses.push(fragment(`$${values.length}`))
  }

  if (query.dutyStatus) add((p) => `t.duty_status = ${p}`, query.dutyStatus)
  if (query.specialty) add((p) => `t.specialty ilike '%' || ${p} || '%'`, query.specialty)
  if (query.q) {
    add(
      (p) =>
        `(p.full_name ilike '%' || ${p} || '%'
          or p.email ilike '%' || ${p} || '%'
          or t.specialty ilike '%' || ${p} || '%')`,
      query.q,
    )
  }

  const where = clauses.join(' and ')

  const { rows: countRows } = await db.query<{ total: number }>(
    `select count(*)::int as total
       from technicians t join profiles p on p.id = t.profile_id
      where ${where}`,
    values,
  )

  const openStatuses = `$${values.length + 1}`
  const { rows } = await db.query<TechnicianRow>(
    `${selectTechnician(openStatuses)}
      where ${where}
      order by p.full_name asc
      limit $${values.length + 2} offset $${values.length + 3}`,
    [...values, OPEN_STATUSES, query.limit, offsetOf(query)],
  )

  return paginate(rows.map(toTechnician), countRows[0]?.total ?? 0, query)
}

export async function findTechnicianById(db: Db, id: string): Promise<Technician | null> {
  const { rows } = await db.query<TechnicianRow>(
    `${selectTechnician('$2')} where t.profile_id = $1`,
    [id, OPEN_STATUSES],
  )
  return rows[0] ? toTechnician(rows[0]) : null
}

export async function technicianExists(db: Db, id: string): Promise<boolean> {
  const { rows } = await db.query<{ exists: boolean }>(
    'select exists (select 1 from technicians where profile_id = $1) as exists',
    [id],
  )
  return rows[0]?.exists ?? false
}

export async function updateTechnician(
  db: Db,
  id: string,
  patch: UpdateTechnicianBody,
): Promise<boolean> {
  const sets: string[] = []
  const values: unknown[] = []
  const assign = (column: string, value: unknown) => {
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }

  if (patch.specialty !== undefined) assign('specialty', patch.specialty)
  if (patch.phone !== undefined) assign('phone', patch.phone)
  if (patch.dutyStatus !== undefined) assign('duty_status', patch.dutyStatus)

  if (sets.length === 0) return true

  values.push(id)
  const { rowCount } = await db.query(
    `update technicians set ${sets.join(', ')} where profile_id = $${values.length}`,
    values,
  )
  return rowCount > 0
}
