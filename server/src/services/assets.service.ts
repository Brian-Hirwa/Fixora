import type { Db } from '../db/types.js'
import { ApiError } from '../lib/ApiError.js'
import type { Paginated } from '../lib/pagination.js'
import type { AuthenticatedUser } from '../middleware/requireAuth.js'
import * as assetsRepo from '../repositories/assets.repo.js'
import * as repairsRepo from '../repositories/repairs.repo.js'
import type {
  Asset,
  CreateAssetBody,
  ListAssetsQuery,
  UpdateAssetBody,
  UpdateAssetStatusBody,
} from '../schemas/asset.schema.js'

export function listAssets(db: Db, query: ListAssetsQuery): Promise<Paginated<Asset>> {
  return assetsRepo.listAssets(db, query)
}

export async function getAsset(db: Db, id: string): Promise<Asset> {
  const asset = await assetsRepo.findAssetById(db, id)
  if (!asset) throw ApiError.notFound('Asset', id)
  return asset
}

export async function createAsset(db: Db, body: CreateAssetBody): Promise<Asset> {
  // A tag is generated when the caller does not supply one, so the register
  // keeps a consistent house style instead of a mix of conventions.
  const assetTag = body.assetTag ?? (await assetsRepo.nextAssetTag(db, body.category))
  const id = await assetsRepo.insertAsset(db, { ...body, assetTag })
  return getAsset(db, id)
}

export async function updateAsset(db: Db, id: string, patch: UpdateAssetBody): Promise<Asset> {
  const updated = await assetsRepo.updateAsset(db, id, patch)
  if (!updated) throw ApiError.notFound('Asset', id)
  return getAsset(db, id)
}

/**
 * Changing an asset's condition directly, outside the repair workflow - an
 * administrator decommissioning a unit, a technician flagging something they
 * noticed in passing.
 *
 * The change is noted on every open repair against the asset, because a
 * technician holding that ticket needs to know the asset was decommissioned
 * underneath them.
 */
export async function setAssetStatus(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  body: UpdateAssetStatusBody,
): Promise<Asset> {
  await db.transaction(async (tx) => {
    const current = await assetsRepo.assetStatusOf(tx, id)
    if (current === null) throw ApiError.notFound('Asset', id)

    if (current === body.status) {
      throw ApiError.conflict(`This asset is already marked ${body.status}.`, { status: current })
    }

    await assetsRepo.setAssetStatus(tx, id, body.status)

    const { rows } = await tx.query<{ id: string }>(
      `select id from repairs
        where asset_id = $1 and status not in ('Completed', 'Verified')`,
      [id],
    )

    for (const repair of rows) {
      await repairsRepo.insertActivity(tx, {
        repairId: repair.id,
        actorId: user.id,
        action: `Linked asset marked ${body.status}`,
        note: body.note ?? null,
      })
    }
  })

  return getAsset(db, id)
}

/**
 * Deleting an asset is allowed, and any repair that referenced it keeps its
 * history with the link set to null (`on delete set null`). Decommissioning is
 * usually the better move, and the register says so - but a mistyped asset
 * should be removable.
 */
export async function removeAsset(db: Db, id: string): Promise<void> {
  const deleted = await assetsRepo.deleteAsset(db, id)
  if (!deleted) throw ApiError.notFound('Asset', id)
}
