import type { Db } from '../db/types.js'
import { toIso, toNumber } from '../lib/dates.js'
import { offsetOf, paginate, type Paginated } from '../lib/pagination.js'
import type {
  CreateInventoryItemBody,
  InventoryItem,
  ListInventoryQuery,
  UpdateInventoryItemBody,
} from '../schemas/inventory.schema.js'

interface InventoryRow {
  id: string
  sku: string
  name: string
  category: string
  quantity: number
  min_threshold: number
  unit: string
  shelf_location: string | null
  unit_cost: number | string
  created_at: Date | string
  updated_at: Date | string
}

function toItem(row: InventoryRow): InventoryItem {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category,
    quantity: row.quantity,
    minThreshold: row.min_threshold,
    unit: row.unit,
    shelfLocation: row.shelf_location,
    unitCost: toNumber(row.unit_cost),
    isLowStock: row.quantity <= row.min_threshold,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const COLUMNS = `
  id, sku, name, category, quantity, min_threshold, unit, shelf_location,
  unit_cost, created_at, updated_at
`

const SORT_COLUMNS = {
  createdAt: 'created_at',
  name: 'name',
  sku: 'sku',
  quantity: 'quantity',
} as const

export async function listInventory(
  db: Db,
  query: ListInventoryQuery,
): Promise<Paginated<InventoryItem>> {
  const values: unknown[] = []
  const clauses: string[] = ['1 = 1']
  const add = (fragment: (placeholder: string) => string, value: unknown) => {
    values.push(value)
    clauses.push(fragment(`$${values.length}`))
  }

  if (query.category) add((p) => `category = ${p}`, query.category)
  if (query.lowStock === true) clauses.push('quantity <= min_threshold')
  if (query.lowStock === false) clauses.push('quantity > min_threshold')
  if (query.q) {
    add(
      (p) =>
        `(name ilike '%' || ${p} || '%'
          or sku ilike '%' || ${p} || '%'
          or shelf_location ilike '%' || ${p} || '%')`,
      query.q,
    )
  }

  const where = clauses.join(' and ')

  const { rows: countRows } = await db.query<{ total: number }>(
    `select count(*)::int as total from inventory_items where ${where}`,
    values,
  )

  const direction = query.direction === 'asc' ? 'asc' : 'desc'
  const { rows } = await db.query<InventoryRow>(
    `select ${COLUMNS} from inventory_items
      where ${where}
      order by ${SORT_COLUMNS[query.sort]} ${direction}, sku asc
      limit $${values.length + 1} offset $${values.length + 2}`,
    [...values, query.limit, offsetOf(query)],
  )

  return paginate(rows.map(toItem), countRows[0]?.total ?? 0, query)
}

export async function findInventoryItemById(db: Db, id: string): Promise<InventoryItem | null> {
  const { rows } = await db.query<InventoryRow>(
    `select ${COLUMNS} from inventory_items where id = $1`,
    [id],
  )
  return rows[0] ? toItem(rows[0]) : null
}

/**
 * Reads the stock level and takes a row lock for the rest of the transaction.
 *
 * Without the lock, two technicians consuming the last unit at the same moment
 * could both read quantity 1 and both be told they may proceed.
 */
export async function lockInventoryItem(
  db: Db,
  id: string,
): Promise<{ id: string; name: string; unit: string; quantity: number } | null> {
  const { rows } = await db.query<{ id: string; name: string; unit: string; quantity: number }>(
    'select id, name, unit, quantity from inventory_items where id = $1 for update',
    [id],
  )
  return rows[0] ?? null
}

/** Generates the next SKU in the SP-XXX-NNN house style. */
export async function nextSku(db: Db, category: string): Promise<string> {
  const prefix = category.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase() || 'GEN'
  const stem = `SP-${prefix}-`

  const { rows } = await db.query<{ highest: string | null }>(
    `select max(sku) as highest from inventory_items where sku like $1 || '%'`,
    [stem],
  )

  const highest = rows[0]?.highest
  const sequence = highest ? Number(highest.slice(stem.length)) + 1 : 1
  return `${stem}${String(Number.isFinite(sequence) ? sequence : 1).padStart(3, '0')}`
}

export async function insertInventoryItem(
  db: Db,
  body: CreateInventoryItemBody & { sku: string },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into inventory_items
       (sku, name, category, quantity, min_threshold, unit, shelf_location, unit_cost)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id`,
    [
      body.sku,
      body.name,
      body.category,
      body.quantity,
      body.minThreshold,
      body.unit,
      body.shelfLocation ?? null,
      body.unitCost,
    ],
  )
  const id = rows[0]?.id
  if (!id) throw new Error('Insert of an inventory item returned no id.')
  return id
}

export async function updateInventoryItem(
  db: Db,
  id: string,
  patch: UpdateInventoryItemBody,
): Promise<boolean> {
  const sets: string[] = []
  const values: unknown[] = []
  const assign = (column: string, value: unknown) => {
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }

  if (patch.sku !== undefined) assign('sku', patch.sku)
  if (patch.name !== undefined) assign('name', patch.name)
  if (patch.category !== undefined) assign('category', patch.category)
  if (patch.minThreshold !== undefined) assign('min_threshold', patch.minThreshold)
  if (patch.unit !== undefined) assign('unit', patch.unit)
  if (patch.shelfLocation !== undefined) assign('shelf_location', patch.shelfLocation)
  if (patch.unitCost !== undefined) assign('unit_cost', patch.unitCost)

  if (sets.length === 0) return true

  values.push(id)
  const { rowCount } = await db.query(
    `update inventory_items set ${sets.join(', ')} where id = $${values.length}`,
    values,
  )
  return rowCount > 0
}

/**
 * Applies a signed delta. Expressed as `quantity = quantity + $1` rather than
 * an absolute value so the arithmetic happens in the database: two concurrent
 * movements then add up instead of one overwriting the other.
 *
 * Returns the new balance, or null when the row is gone.
 */
export async function adjustQuantity(db: Db, id: string, delta: number): Promise<number | null> {
  const { rows } = await db.query<{ quantity: number }>(
    'update inventory_items set quantity = quantity + $1 where id = $2 returning quantity',
    [delta, id],
  )
  return rows[0]?.quantity ?? null
}

export async function deleteInventoryItem(db: Db, id: string): Promise<boolean> {
  const { rowCount } = await db.query('delete from inventory_items where id = $1', [id])
  return rowCount > 0
}
