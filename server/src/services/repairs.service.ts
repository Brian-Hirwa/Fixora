import type { Db } from '../db/types.js'
import {
  assertMayChangeStatus,
  assertMayEdit,
  assertMayRecordWork,
  assertTransition,
  isClosed,
} from '../domain/repair-workflow.js'
import { ApiError } from '../lib/ApiError.js'
import type { Paginated } from '../lib/pagination.js'
import type { AuthenticatedUser } from '../middleware/requireAuth.js'
import * as assetsRepo from '../repositories/assets.repo.js'
import * as inventoryRepo from '../repositories/inventory.repo.js'
import * as profilesRepo from '../repositories/profiles.repo.js'
import * as repairsRepo from '../repositories/repairs.repo.js'
import * as techniciansRepo from '../repositories/technicians.repo.js'
import type {
  AddRepairPartBody,
  AssignTechnicianBody,
  CreateActivityBody,
  CreateRepairBody,
  ListRepairsQuery,
  Repair,
  RepairActivity,
  RepairDetail,
  UpdateRepairBody,
  UpdateRepairStatusBody,
} from '../schemas/repair.schema.js'

/**
 * Everything the API can do to a repair, with the rules applied.
 *
 * Two conventions hold throughout this file:
 *
 *  1. Anything that changes state runs inside `db.transaction`, and every
 *     query in it goes through the `tx` handle. A status change that updates
 *     the repair, flips an asset and appends to the audit trail either happens
 *     completely or not at all.
 *
 *  2. Every mutation appends a `repair_activities` row. The trail is the
 *     answer to "who changed this, and when", which for a maintenance system
 *     is half the point of having a system.
 */

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export function listRepairs(db: Db, query: ListRepairsQuery): Promise<Paginated<Repair>> {
  return repairsRepo.listRepairs(db, query)
}

export async function getRepair(db: Db, id: string): Promise<RepairDetail> {
  const repair = await repairsRepo.findRepairDetail(db, id)
  if (!repair) throw ApiError.notFound('Repair', id)
  return repair
}

export async function getActivities(db: Db, id: string): Promise<RepairActivity[]> {
  await requireRepairExists(db, id)
  return repairsRepo.listActivities(db, id)
}

async function requireRepairExists(db: Db, id: string): Promise<repairsRepo.RepairCore> {
  const repair = await repairsRepo.findRepairCore(db, id)
  if (!repair) throw ApiError.notFound('Repair', id)
  return repair
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createRepair(
  db: Db,
  user: AuthenticatedUser,
  body: CreateRepairBody,
): Promise<RepairDetail> {
  const reportedById = await resolveReporter(db, user, body.reportedById)

  const id = await db.transaction(async (tx) => {
    if (body.assetId) {
      const status = await assetsRepo.assetStatusOf(tx, body.assetId)
      if (status === null) throw ApiError.notFound('Asset', body.assetId)

      // Reporting a fault against an asset says something about that asset's
      // condition, so the register is updated to match. A decommissioned asset
      // is left alone: it is out of service already, and quietly reviving it to
      // "Needs Repair" would misrepresent the register.
      if (status !== 'Decommissioned' && status !== 'Needs Repair') {
        await assetsRepo.setAssetStatus(tx, body.assetId, 'Needs Repair')
      }
    }

    const repairId = await repairsRepo.insertRepair(tx, { ...body, reportedById })

    await repairsRepo.insertActivity(tx, {
      repairId,
      actorId: user.id,
      action: `Fault reported (${body.priority} priority)`,
      ...(reportedById !== user.id ? { note: 'Filed on behalf of the reporter.' } : {}),
    })

    return repairId
  })

  return getRepair(db, id)
}

/**
 * A repair is normally reported by whoever is calling. An administrator may
 * name someone else - a front desk filing what was phoned in - which is why
 * the override exists and why it is restricted.
 */
async function resolveReporter(
  db: Db,
  user: AuthenticatedUser,
  reportedById: string | undefined,
): Promise<string> {
  if (!reportedById || reportedById === user.id) return user.id

  if (user.role !== 'admin') {
    throw ApiError.forbidden(
      'Only an administrator can file a repair on behalf of someone else. Omit reportedById to report it as yourself.',
    )
  }

  if (!(await profilesRepo.profileExists(db, reportedById))) {
    throw ApiError.notFound('Profile', reportedById)
  }
  return reportedById
}

// ---------------------------------------------------------------------------
// Edit
// ---------------------------------------------------------------------------

export async function updateRepair(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  patch: UpdateRepairBody,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    assertMayEdit(user, repair)

    if (patch.assetId !== undefined && patch.assetId !== null && patch.assetId !== repair.assetId) {
      const status = await assetsRepo.assetStatusOf(tx, patch.assetId)
      if (status === null) throw ApiError.notFound('Asset', patch.assetId)
      if (status !== 'Decommissioned' && status !== 'Needs Repair') {
        await assetsRepo.setAssetStatus(tx, patch.assetId, 'Needs Repair')
      }
    }

    await repairsRepo.updateRepairFields(tx, id, patch)

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: 'Updated the work order details',
      note: describeChanges(patch),
    })
  })

  return getRepair(db, id)
}

/** Names the fields that changed, so the trail says what was edited. */
function describeChanges(patch: UpdateRepairBody): string {
  const labels: Record<string, string> = {
    title: 'title',
    description: 'description',
    assetId: 'linked asset',
    building: 'building',
    room: 'room',
    category: 'category',
    priority: 'priority',
    estimatedHours: 'estimated hours',
  }
  const changed = Object.keys(patch)
    .map((key) => labels[key] ?? key)
    .join(', ')
  return `Changed: ${changed}.`
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export async function changeStatus(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  body: UpdateRepairStatusBody,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    // The lock matters: without it two callers could both read "Assigned" and
    // both be allowed to advance, and the trail would record two transitions
    // out of a status the repair only left once.
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    assertMayChangeStatus(user, repair, body.status)
    assertTransition(repair.status, body.status)

    if (body.status === 'Assigned' && !repair.assignedTechnicianId) {
      throw ApiError.conflict(
        'A repair cannot be marked Assigned with nobody on it. Assign a technician instead, which moves it on automatically.',
        { status: repair.status },
      )
    }

    await repairsRepo.updateRepairStatus(tx, id, body.status)

    if (isClosed(body.status) && repair.assetId) {
      await restoreAssetIfSettled(tx, repair.assetId, id)
    }

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: `Status updated to ${body.status}`,
      note: body.note ?? null,
    })
  })

  return getRepair(db, id)
}

/**
 * Puts an asset back into service once the work on it is finished.
 *
 * Only when nothing else is outstanding against it: an asset with two faults
 * reported should not be declared Operational because one of them was fixed.
 * The repair being closed is excluded from the count because its new status is
 * not yet visible to this query in every isolation level.
 */
async function restoreAssetIfSettled(tx: Db, assetId: string, closingRepairId: string): Promise<void> {
  const { rows } = await tx.query<{ remaining: number }>(
    `select count(*)::int as remaining
       from repairs
      where asset_id = $1
        and id <> $2
        and status not in ('Completed', 'Verified')`,
    [assetId, closingRepairId],
  )

  if ((rows[0]?.remaining ?? 0) > 0) return

  const status = await assetsRepo.assetStatusOf(tx, assetId)
  if (status === null || status === 'Decommissioned') return

  await assetsRepo.setAssetStatus(tx, assetId, 'Operational', { stampServiced: true })
}

// ---------------------------------------------------------------------------
// Assignment
// ---------------------------------------------------------------------------

export async function assignTechnician(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  body: AssignTechnicianBody,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    if (isClosed(repair.status)) {
      throw ApiError.conflict(
        `Repair ${repair.ticketNumber} is ${repair.status}, so there is no work left to assign.`,
        { status: repair.status },
      )
    }

    const technician = await techniciansRepo.findTechnicianById(tx, body.technicianId)
    if (!technician) throw ApiError.notFound('Technician', body.technicianId)

    const reassignment = repair.assignedTechnicianId !== null
    // Picking up a submitted fault is what moves it to Assigned. Doing it here
    // rather than making the client send a second status request keeps the
    // board consistent: there is no window where a repair has a technician but
    // still reads as unassigned.
    const nextStatus = repair.status === 'Submitted' ? ('Assigned' as const) : undefined

    await repairsRepo.updateRepairAssignee(tx, id, technician.id, nextStatus)

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: reassignment
        ? `Reassigned to ${technician.name} (${technician.specialty})`
        : `Assigned to ${technician.name} (${technician.specialty})`,
      note: body.note ?? null,
    })

    if (nextStatus) {
      await repairsRepo.insertActivity(tx, {
        repairId: id,
        actorId: user.id,
        action: 'Status updated to Assigned',
        note: null,
      })
    }
  })

  return getRepair(db, id)
}

export async function unassignTechnician(
  db: Db,
  user: AuthenticatedUser,
  id: string,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    if (!repair.assignedTechnicianId) {
      throw ApiError.conflict(`Repair ${repair.ticketNumber} has nobody assigned to it.`)
    }
    if (isClosed(repair.status)) {
      throw ApiError.conflict(
        `Repair ${repair.ticketNumber} is ${repair.status}; its record of who did the work stands.`,
        { status: repair.status },
      )
    }

    // Returning it to the unassigned pool means returning it to Submitted:
    // "Assigned" with nobody on it would be a lie the board would show.
    await repairsRepo.updateRepairAssignee(tx, id, null, 'Submitted')

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: 'Returned to the unassigned queue',
      note: null,
    })
  })

  return getRepair(db, id)
}

// ---------------------------------------------------------------------------
// Activity trail
// ---------------------------------------------------------------------------

export async function addActivity(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  body: CreateActivityBody,
): Promise<RepairActivity> {
  return db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    assertMayRecordWork(user, repair)

    const activity = await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: body.action,
      note: body.note ?? null,
    })

    // insertActivity cannot see the joined actor name, so fill it in from the
    // caller rather than issuing another query for a value already in hand.
    return { ...activity, actorName: user.fullName }
  })
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

export async function addPart(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  body: AddRepairPartBody,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    assertMayRecordWork(user, repair)

    const item = await inventoryRepo.lockInventoryItem(tx, body.inventoryItemId)
    if (!item) throw ApiError.notFound('Inventory item', body.inventoryItemId)

    if (item.quantity < body.quantity) {
      throw ApiError.insufficientStock(item.name, item.quantity, body.quantity)
    }

    await inventoryRepo.adjustQuantity(tx, item.id, -body.quantity)
    await repairsRepo.upsertPart(tx, id, item.id, body.quantity)

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: `Used ${body.quantity} ${item.unit} of ${item.name}`,
      note: `Stock remaining: ${item.quantity - body.quantity} ${item.unit}.`,
    })
  })

  return getRepair(db, id)
}

export async function removePart(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  itemId: string,
): Promise<RepairDetail> {
  await db.transaction(async (tx) => {
    const repair = await repairsRepo.findRepairCore(tx, id, { forUpdate: true })
    if (!repair) throw ApiError.notFound('Repair', id)

    assertMayRecordWork(user, repair)

    const part = await repairsRepo.findPart(tx, id, itemId)
    if (!part) {
      throw ApiError.notFound(`Part ${itemId} on repair ${repair.ticketNumber}`)
    }

    const item = await inventoryRepo.lockInventoryItem(tx, itemId)
    if (!item) throw ApiError.notFound('Inventory item', itemId)

    // Removing the record of a part means it was not used after all, so the
    // stock it was deducted from gets it back.
    await inventoryRepo.adjustQuantity(tx, itemId, part.quantity)
    await repairsRepo.deletePart(tx, id, itemId)

    await repairsRepo.insertActivity(tx, {
      repairId: id,
      actorId: user.id,
      action: `Returned ${part.quantity} ${item.unit} of ${item.name} to stock`,
      note: null,
    })
  })

  return getRepair(db, id)
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/**
 * Deleting a repair discards its audit trail with it (the activities cascade),
 * which is why it is restricted to administrators and is not part of the normal
 * workflow - a repair that should not have been reported gets deleted, a repair
 * that was handled gets Verified.
 */
export async function removeRepair(db: Db, id: string): Promise<void> {
  const deleted = await repairsRepo.deleteRepair(db, id)
  if (!deleted) throw ApiError.notFound('Repair', id)
}
