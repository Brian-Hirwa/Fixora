import type { Db } from '../db/types.js'
import { ApiError } from '../lib/ApiError.js'
import type { Paginated } from '../lib/pagination.js'
import * as inventoryRepo from '../repositories/inventory.repo.js'
import type {
  AdjustStockBody,
  CreateInventoryItemBody,
  InventoryItem,
  ListInventoryQuery,
  UpdateInventoryItemBody,
} from '../schemas/inventory.schema.js'

export function listInventory(db: Db, query: ListInventoryQuery): Promise<Paginated<InventoryItem>> {
  return inventoryRepo.listInventory(db, query)
}

export async function getInventoryItem(db: Db, id: string): Promise<InventoryItem> {
  const item = await inventoryRepo.findInventoryItemById(db, id)
  if (!item) throw ApiError.notFound('Inventory item', id)
  return item
}

export async function createInventoryItem(
  db: Db,
  body: CreateInventoryItemBody,
): Promise<InventoryItem> {
  const sku = body.sku ?? (await inventoryRepo.nextSku(db, body.category))
  const id = await inventoryRepo.insertInventoryItem(db, { ...body, sku })
  return getInventoryItem(db, id)
}

export async function updateInventoryItem(
  db: Db,
  id: string,
  patch: UpdateInventoryItemBody,
): Promise<InventoryItem> {
  const updated = await inventoryRepo.updateInventoryItem(db, id, patch)
  if (!updated) throw ApiError.notFound('Inventory item', id)
  return getInventoryItem(db, id)
}

/**
 * Moves stock by a signed delta.
 *
 * The refusal below is checked against a locked row and the arithmetic is done
 * in the database, so the usual race - two people consuming the last unit at
 * once - cannot leave the balance negative. The CHECK constraint on the column
 * is still there as a backstop, but reaching it would mean a bug here; a
 * caller should get INSUFFICIENT_STOCK with the real figure instead of a
 * constraint error.
 */
export async function adjustStock(
  db: Db,
  id: string,
  body: AdjustStockBody,
): Promise<InventoryItem> {
  return db.transaction(async (tx) => {
    const item = await inventoryRepo.lockInventoryItem(tx, id)
    if (!item) throw ApiError.notFound('Inventory item', id)

    if (body.delta < 0 && item.quantity + body.delta < 0) {
      throw ApiError.insufficientStock(item.name, item.quantity, Math.abs(body.delta))
    }

    await inventoryRepo.adjustQuantity(tx, id, body.delta)
    return getInventoryItem(tx, id)
  })
}

/**
 * Removal is refused while any repair still records having used the part - the
 * foreign key is `on delete restrict`, and that history is worth more than the
 * tidiness of deleting the row.
 */
export async function removeInventoryItem(db: Db, id: string): Promise<void> {
  const { rows } = await db.query<{ total: number }>(
    'select count(*)::int as total from repair_parts where inventory_item_id = $1',
    [id],
  )
  const usages = rows[0]?.total ?? 0
  if (usages > 0) {
    throw ApiError.conflict(
      `This part is recorded against ${usages} repair${usages === 1 ? '' : 's'}, so it cannot be deleted. Set its quantity to zero instead.`,
      { repairsUsingItem: usages },
    )
  }

  const deleted = await inventoryRepo.deleteInventoryItem(db, id)
  if (!deleted) throw ApiError.notFound('Inventory item', id)
}
