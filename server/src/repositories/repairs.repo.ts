import type { Db } from '../db/types.js'
import { toIso, toNumberOrNull } from '../lib/dates.js'
import { offsetOf, paginate, type Paginated } from '../lib/pagination.js'
import { OPEN_STATUSES, type Priority, type RepairCategory, type RepairStatus } from '../schemas/common.js'
import type {
  CreateRepairBody,
  ListRepairsQuery,
  Repair,
  RepairActivity,
  RepairDetail,
  RepairPart,
  UpdateRepairBody,
} from '../schemas/repair.schema.js'

// ---------------------------------------------------------------------------
// Row shapes and mapping
// ---------------------------------------------------------------------------

interface RepairRow {
  id: string
  ticket_number: string
  title: string
  description: string
  asset_id: string | null
  asset_tag: string | null
  asset_name: string | null
  building: string
  room: string
  category: RepairCategory
  priority: Priority
  status: RepairStatus
  reported_by: string
  reporter_name: string
  reporter_email: string
  assigned_technician_id: string | null
  technician_name: string | null
  estimated_hours: number | string | null
  created_at: Date | string
  updated_at: Date | string
}

function toRepair(row: RepairRow): Repair {
  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    title: row.title,
    description: row.description,
    assetId: row.asset_id,
    assetTag: row.asset_tag,
    assetName: row.asset_name,
    building: row.building,
    room: row.room,
    location: `${row.building} · ${row.room}`,
    category: row.category,
    priority: row.priority,
    status: row.status,
    reportedById: row.reported_by,
    reportedBy: row.reporter_name,
    reporterEmail: row.reporter_email,
    assignedTechnicianId: row.assigned_technician_id,
    assignedTechnicianName: row.technician_name,
    estimatedHours: toNumberOrNull(row.estimated_hours),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

/**
 * The reporter is joined, not left-joined: reported_by is NOT NULL and
 * restricted on delete, so a repair always has one.
 */
const SELECT_REPAIR = `
  select
    r.id, r.ticket_number, r.title, r.description,
    r.asset_id, a.asset_tag, a.name as asset_name,
    r.building, r.room, r.category, r.priority, r.status,
    r.reported_by, reporter.full_name as reporter_name, reporter.email as reporter_email,
    r.assigned_technician_id, tech.full_name as technician_name,
    r.estimated_hours, r.created_at, r.updated_at
  from repairs r
  left join assets a        on a.id = r.asset_id
  join      profiles reporter on reporter.id = r.reported_by
  left join profiles tech     on tech.id = r.assigned_technician_id
`

// ---------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------

/**
 * Severity and workflow order, so that sorting by priority or status follows
 * the real sequence rather than the alphabet. Higher rank sorts later under
 * `asc`, so `direction=desc` puts Urgent, and the furthest-along status, first.
 */
const PRIORITY_RANK = `case r.priority
    when 'Urgent' then 4 when 'High' then 3 when 'Medium' then 2 else 1 end`

const STATUS_RANK = `case r.status
    when 'Submitted' then 1 when 'Assigned' then 2 when 'In Progress' then 3
    when 'Awaiting Parts' then 4 when 'Completed' then 5 else 6 end`

const SORT_EXPRESSIONS = {
  createdAt: 'r.created_at',
  updatedAt: 'r.updated_at',
  ticketNumber: 'r.ticket_number',
  priority: PRIORITY_RANK,
  status: STATUS_RANK,
} as const

/** Collects WHERE fragments and their parameters so both the page and count query share them. */
class Filter {
  readonly clauses: string[] = ['1 = 1']
  readonly values: unknown[] = []

  add(fragment: (placeholder: string) => string, value: unknown): void {
    this.values.push(value)
    this.clauses.push(fragment(`$${this.values.length}`))
  }

  addRaw(clause: string): void {
    this.clauses.push(clause)
  }

  get where(): string {
    return this.clauses.join(' and ')
  }

  /** Placeholder numbers continue past the filter's own parameters. */
  next(offset = 1): string {
    return `$${this.values.length + offset}`
  }
}

function buildFilter(query: ListRepairsQuery): Filter {
  const filter = new Filter()

  if (query.status) filter.add((p) => `r.status = ${p}`, query.status)
  if (query.priority) filter.add((p) => `r.priority = ${p}`, query.priority)
  if (query.category) filter.add((p) => `r.category = ${p}`, query.category)
  if (query.reportedBy) filter.add((p) => `r.reported_by = ${p}`, query.reportedBy)
  if (query.assetId) filter.add((p) => `r.asset_id = ${p}`, query.assetId)
  if (query.building) filter.add((p) => `r.building = ${p}`, query.building)

  if (query.assignedTo === 'unassigned') {
    filter.addRaw('r.assigned_technician_id is null')
  } else if (query.assignedTo) {
    filter.add((p) => `r.assigned_technician_id = ${p}`, query.assignedTo)
  }

  if (query.open !== undefined) {
    filter.add(
      (p) => (query.open ? `r.status = any(${p})` : `not (r.status = any(${p}))`),
      OPEN_STATUSES,
    )
  }

  if (query.q) {
    // Matches the fields someone would actually search by: what broke, where,
    // and the ticket reference they were given.
    filter.add(
      (p) =>
        `(r.title ilike '%' || ${p} || '%'
          or r.description ilike '%' || ${p} || '%'
          or r.ticket_number ilike '%' || ${p} || '%'
          or r.building ilike '%' || ${p} || '%'
          or r.room ilike '%' || ${p} || '%')`,
      query.q,
    )
  }

  return filter
}

export async function listRepairs(db: Db, query: ListRepairsQuery): Promise<Paginated<Repair>> {
  const filter = buildFilter(query)
  const sortExpression = SORT_EXPRESSIONS[query.sort]
  const direction = query.direction === 'asc' ? 'asc' : 'desc'

  const { rows: countRows } = await db.query<{ total: number }>(
    `select count(*)::int as total from repairs r where ${filter.where}`,
    filter.values,
  )

  const { rows } = await db.query<RepairRow>(
    `${SELECT_REPAIR}
     where ${filter.where}
     order by ${sortExpression} ${direction}, r.ticket_number desc
     limit ${filter.next(1)} offset ${filter.next(2)}`,
    [...filter.values, query.limit, offsetOf(query)],
  )

  return paginate(rows.map(toRepair), countRows[0]?.total ?? 0, query)
}

export async function findRepairById(db: Db, id: string): Promise<Repair | null> {
  const { rows } = await db.query<RepairRow>(`${SELECT_REPAIR} where r.id = $1`, [id])
  return rows[0] ? toRepair(rows[0]) : null
}

export async function findRepairDetail(db: Db, id: string): Promise<RepairDetail | null> {
  const repair = await findRepairById(db, id)
  if (!repair) return null
  const [activities, parts] = await Promise.all([listActivities(db, id), listParts(db, id)])
  return { ...repair, activities, parts }
}

// ---------------------------------------------------------------------------
// The record as the domain layer needs it: no joins, lockable
// ---------------------------------------------------------------------------

export interface RepairCore {
  id: string
  ticketNumber: string
  title: string
  status: RepairStatus
  assetId: string | null
  assignedTechnicianId: string | null
  reportedById: string
}

/**
 * `forUpdate` takes a row lock for the rest of the transaction, so two callers
 * cannot both read status 'Assigned' and both advance it. Not available with
 * the joined select, which is why this reads from `repairs` alone.
 */
export async function findRepairCore(
  db: Db,
  id: string,
  options: { forUpdate?: boolean } = {},
): Promise<RepairCore | null> {
  const { rows } = await db.query<{
    id: string
    ticket_number: string
    title: string
    status: RepairStatus
    asset_id: string | null
    assigned_technician_id: string | null
    reported_by: string
  }>(
    `select id, ticket_number, title, status, asset_id, assigned_technician_id, reported_by
       from repairs where id = $1${options.forUpdate ? ' for update' : ''}`,
    [id],
  )
  const row = rows[0]
  if (!row) return null
  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    title: row.title,
    status: row.status,
    assetId: row.asset_id,
    assignedTechnicianId: row.assigned_technician_id,
    reportedById: row.reported_by,
  }
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export async function insertRepair(
  db: Db,
  body: CreateRepairBody & { reportedById: string },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into repairs
       (title, description, asset_id, building, room, category, priority, reported_by, estimated_hours)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning id`,
    [
      body.title,
      body.description,
      body.assetId ?? null,
      body.building,
      body.room,
      body.category,
      body.priority,
      body.reportedById,
      body.estimatedHours ?? null,
    ],
  )
  const id = rows[0]?.id
  if (!id) throw new Error('Insert of a repair returned no id.')
  return id
}

export async function updateRepairFields(
  db: Db,
  id: string,
  patch: UpdateRepairBody,
): Promise<boolean> {
  const sets: string[] = []
  const values: unknown[] = []
  const assign = (column: string, value: unknown) => {
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }

  if (patch.title !== undefined) assign('title', patch.title)
  if (patch.description !== undefined) assign('description', patch.description)
  if (patch.assetId !== undefined) assign('asset_id', patch.assetId)
  if (patch.building !== undefined) assign('building', patch.building)
  if (patch.room !== undefined) assign('room', patch.room)
  if (patch.category !== undefined) assign('category', patch.category)
  if (patch.priority !== undefined) assign('priority', patch.priority)
  if (patch.estimatedHours !== undefined) assign('estimated_hours', patch.estimatedHours)

  if (sets.length === 0) return true

  values.push(id)
  const { rowCount } = await db.query(
    `update repairs set ${sets.join(', ')} where id = $${values.length}`,
    values,
  )
  return rowCount > 0
}

export async function updateRepairStatus(db: Db, id: string, status: RepairStatus): Promise<void> {
  await db.query('update repairs set status = $1 where id = $2', [status, id])
}

export async function updateRepairAssignee(
  db: Db,
  id: string,
  technicianId: string | null,
  status?: RepairStatus,
): Promise<void> {
  if (status) {
    await db.query('update repairs set assigned_technician_id = $1, status = $2 where id = $3', [
      technicianId,
      status,
      id,
    ])
    return
  }
  await db.query('update repairs set assigned_technician_id = $1 where id = $2', [technicianId, id])
}

export async function deleteRepair(db: Db, id: string): Promise<boolean> {
  const { rowCount } = await db.query('delete from repairs where id = $1', [id])
  return rowCount > 0
}

// ---------------------------------------------------------------------------
// Activity trail
// ---------------------------------------------------------------------------

interface ActivityRow {
  id: string
  repair_id: string
  actor_id: string | null
  actor_name: string | null
  action: string
  note: string | null
  created_at: Date | string
}

function toActivity(row: ActivityRow): RepairActivity {
  return {
    id: row.id,
    repairId: row.repair_id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    action: row.action,
    note: row.note,
    createdAt: toIso(row.created_at),
  }
}

export async function listActivities(db: Db, repairId: string): Promise<RepairActivity[]> {
  const { rows } = await db.query<ActivityRow>(
    `select act.id, act.repair_id, act.actor_id, p.full_name as actor_name,
            act.action, act.note, act.created_at
       from repair_activities act
       left join profiles p on p.id = act.actor_id
      where act.repair_id = $1
      order by act.created_at desc, act.id desc`,
    [repairId],
  )
  return rows.map(toActivity)
}

/**
 * Appends to the audit trail. Always called with the same `db` handle as the
 * change it describes, so that a failed change leaves no activity behind.
 */
export async function insertActivity(
  db: Db,
  entry: { repairId: string; actorId: string | null; action: string; note?: string | null },
): Promise<RepairActivity> {
  const { rows } = await db.query<ActivityRow>(
    `insert into repair_activities (repair_id, actor_id, action, note)
     values ($1, $2, $3, $4)
     returning id, repair_id, actor_id, null::text as actor_name, action, note, created_at`,
    [entry.repairId, entry.actorId, entry.action, entry.note ?? null],
  )
  const row = rows[0]
  if (!row) throw new Error('Insert of a repair activity returned no row.')
  return toActivity(row)
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

interface PartRow {
  inventory_item_id: string
  sku: string
  name: string
  unit: string
  quantity: number
  created_at: Date | string
}

export async function listParts(db: Db, repairId: string): Promise<RepairPart[]> {
  const { rows } = await db.query<PartRow>(
    `select rp.inventory_item_id, i.sku, i.name, i.unit, rp.quantity, rp.created_at
       from repair_parts rp
       join inventory_items i on i.id = rp.inventory_item_id
      where rp.repair_id = $1
      order by rp.created_at asc`,
    [repairId],
  )
  return rows.map((row) => ({
    inventoryItemId: row.inventory_item_id,
    sku: row.sku,
    name: row.name,
    unit: row.unit,
    quantity: row.quantity,
    createdAt: toIso(row.created_at),
  }))
}

export async function findPart(
  db: Db,
  repairId: string,
  itemId: string,
): Promise<{ quantity: number } | null> {
  const { rows } = await db.query<{ quantity: number }>(
    'select quantity from repair_parts where repair_id = $1 and inventory_item_id = $2',
    [repairId, itemId],
  )
  return rows[0] ?? null
}

/**
 * Records consumption. A part already recorded has its quantity increased
 * rather than raising a duplicate-key conflict, because taking two more of the
 * same part out of stock is an ordinary thing to do mid-job.
 */
export async function upsertPart(
  db: Db,
  repairId: string,
  itemId: string,
  quantity: number,
): Promise<void> {
  await db.query(
    `insert into repair_parts (repair_id, inventory_item_id, quantity)
     values ($1, $2, $3)
     on conflict (repair_id, inventory_item_id)
     do update set quantity = repair_parts.quantity + excluded.quantity`,
    [repairId, itemId, quantity],
  )
}

export async function deletePart(db: Db, repairId: string, itemId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    'delete from repair_parts where repair_id = $1 and inventory_item_id = $2',
    [repairId, itemId],
  )
  return rowCount > 0
}

/** How many repairs against this asset are still outstanding. */
export async function repairsOpenForAsset(db: Db, assetId: string): Promise<number> {
  const { rows } = await db.query<{ total: number }>(
    `select count(*)::int as total from repairs
      where asset_id = $1 and status = any($2)`,
    [assetId, OPEN_STATUSES],
  )
  return rows[0]?.total ?? 0
}
