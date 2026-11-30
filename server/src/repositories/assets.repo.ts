import type { Db } from '../db/types.js'
import { toDateOnly, toIso } from '../lib/dates.js'
import { offsetOf, paginate, type Paginated } from '../lib/pagination.js'
import { OPEN_STATUSES, type AssetStatus } from '../schemas/common.js'
import type {
  Asset,
  CreateAssetBody,
  ListAssetsQuery,
  UpdateAssetBody,
} from '../schemas/asset.schema.js'

interface AssetRow {
  id: string
  asset_tag: string
  name: string
  category: string
  building: string
  room: string
  status: AssetStatus
  serial_number: string | null
  purchase_date: Date | string | null
  warranty_expiry: Date | string | null
  last_serviced: Date | string | null
  open_repair_count: number
  created_at: Date | string
  updated_at: Date | string
}

function toAsset(row: AssetRow): Asset {
  return {
    id: row.id,
    assetTag: row.asset_tag,
    name: row.name,
    category: row.category,
    building: row.building,
    room: row.room,
    location: `${row.building} · ${row.room}`,
    status: row.status,
    serialNumber: row.serial_number,
    purchaseDate: toDateOnly(row.purchase_date),
    warrantyExpiry: toDateOnly(row.warranty_expiry),
    lastServiced: toDateOnly(row.last_serviced),
    openRepairCount: row.open_repair_count,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

/**
 * `open_repair_count` is computed per row by a correlated subquery rather than
 * stored on the asset. It is the figure that tells an administrator whether an
 * asset marked Operational still has work outstanding against it.
 *
 * The subquery needs a parameter of its own, and its number depends on how
 * many filter parameters precede it, so the caller says where it lands.
 */
function selectAsset(openStatuses: string): string {
  return `
  select
    a.id, a.asset_tag, a.name, a.category, a.building, a.room, a.status,
    a.serial_number, a.purchase_date, a.warranty_expiry, a.last_serviced,
    (select count(*)::int from repairs r
      where r.asset_id = a.id and r.status = any(${openStatuses})) as open_repair_count,
    a.created_at, a.updated_at
  from assets a
`
}

const SORT_COLUMNS = {
  createdAt: 'a.created_at',
  name: 'a.name',
  assetTag: 'a.asset_tag',
  status: 'a.status',
  lastServiced: 'a.last_serviced',
} as const

export async function listAssets(db: Db, query: ListAssetsQuery): Promise<Paginated<Asset>> {
  // Filter parameters come first and are shared verbatim by both queries. The
  // extra parameters the page query needs are appended after them.
  const values: unknown[] = []
  const clauses: string[] = ['1 = 1']
  const add = (fragment: (placeholder: string) => string, value: unknown) => {
    values.push(value)
    clauses.push(fragment(`$${values.length}`))
  }

  if (query.status) add((p) => `a.status = ${p}`, query.status)
  if (query.category) add((p) => `a.category = ${p}`, query.category)
  if (query.building) add((p) => `a.building = ${p}`, query.building)
  if (query.q) {
    add(
      (p) =>
        `(a.name ilike '%' || ${p} || '%'
          or a.asset_tag ilike '%' || ${p} || '%'
          or a.serial_number ilike '%' || ${p} || '%'
          or a.room ilike '%' || ${p} || '%')`,
      query.q,
    )
  }

  const where = clauses.join(' and ')

  const { rows: countRows } = await db.query<{ total: number }>(
    `select count(*)::int as total from assets a where ${where}`,
    values,
  )

  const direction = query.direction === 'asc' ? 'asc' : 'desc'
  const openStatuses = `$${values.length + 1}`
  const limit = `$${values.length + 2}`
  const offset = `$${values.length + 3}`

  const { rows } = await db.query<AssetRow>(
    `${selectAsset(openStatuses)}
      where ${where}
      order by ${SORT_COLUMNS[query.sort]} ${direction} nulls last, a.asset_tag asc
      limit ${limit} offset ${offset}`,
    [...values, OPEN_STATUSES, query.limit, offsetOf(query)],
  )

  return paginate(rows.map(toAsset), countRows[0]?.total ?? 0, query)
}

export async function findAssetById(db: Db, id: string): Promise<Asset | null> {
  const { rows } = await db.query<AssetRow>(`${selectAsset('$2')} where a.id = $1`, [
    id,
    OPEN_STATUSES,
  ])
  return rows[0] ? toAsset(rows[0]) : null
}

export async function assetStatusOf(db: Db, id: string): Promise<AssetStatus | null> {
  const { rows } = await db.query<{ status: AssetStatus }>(
    'select status from assets where id = $1',
    [id],
  )
  return rows[0]?.status ?? null
}

/**
 * Generates the next tag in the AST-XX-YYYY-NNN house style, where XX comes
 * from the category and NNN counts that category's existing tags for the year.
 * Mirrors what the frontend's "register asset" form produces.
 */
export async function nextAssetTag(db: Db, category: string): Promise<string> {
  const prefix = category.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase() || 'GN'
  const year = new Date().getFullYear()
  const stem = `AST-${prefix}-${year}-`

  const { rows } = await db.query<{ highest: string | null }>(
    `select max(asset_tag) as highest from assets where asset_tag like $1 || '%'`,
    [stem],
  )

  const highest = rows[0]?.highest
  const sequence = highest ? Number(highest.slice(stem.length)) + 1 : 1
  return `${stem}${String(Number.isFinite(sequence) ? sequence : 1).padStart(3, '0')}`
}

export async function insertAsset(db: Db, body: CreateAssetBody & { assetTag: string }): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into assets
       (asset_tag, name, category, building, room, status, serial_number,
        purchase_date, warranty_expiry, last_serviced)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     returning id`,
    [
      body.assetTag,
      body.name,
      body.category,
      body.building,
      body.room,
      body.status,
      body.serialNumber ?? null,
      body.purchaseDate ?? null,
      body.warrantyExpiry ?? null,
      body.lastServiced ?? null,
    ],
  )
  const id = rows[0]?.id
  if (!id) throw new Error('Insert of an asset returned no id.')
  return id
}

export async function updateAsset(db: Db, id: string, patch: UpdateAssetBody): Promise<boolean> {
  const sets: string[] = []
  const values: unknown[] = []
  const assign = (column: string, value: unknown) => {
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }

  if (patch.assetTag !== undefined) assign('asset_tag', patch.assetTag)
  if (patch.name !== undefined) assign('name', patch.name)
  if (patch.category !== undefined) assign('category', patch.category)
  if (patch.building !== undefined) assign('building', patch.building)
  if (patch.room !== undefined) assign('room', patch.room)
  if (patch.status !== undefined) assign('status', patch.status)
  if (patch.serialNumber !== undefined) assign('serial_number', patch.serialNumber)
  if (patch.purchaseDate !== undefined) assign('purchase_date', patch.purchaseDate)
  if (patch.warrantyExpiry !== undefined) assign('warranty_expiry', patch.warrantyExpiry)
  if (patch.lastServiced !== undefined) assign('last_serviced', patch.lastServiced)

  if (sets.length === 0) return true

  values.push(id)
  const { rowCount } = await db.query(
    `update assets set ${sets.join(', ')} where id = $${values.length}`,
    values,
  )
  return rowCount > 0
}

export async function setAssetStatus(
  db: Db,
  id: string,
  status: AssetStatus,
  options: { stampServiced?: boolean } = {},
): Promise<void> {
  if (options.stampServiced) {
    await db.query(
      'update assets set status = $1, last_serviced = current_date where id = $2',
      [status, id],
    )
    return
  }
  await db.query('update assets set status = $1 where id = $2', [status, id])
}

export async function deleteAsset(db: Db, id: string): Promise<boolean> {
  const { rowCount } = await db.query('delete from assets where id = $1', [id])
  return rowCount > 0
}
