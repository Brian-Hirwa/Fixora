import { ApiError } from '../lib/ApiError.js'
import type { RepairStatus } from '../schemas/common.js'
import type { AuthenticatedUser } from '../middleware/requireAuth.js'
import type { RepairCore } from '../repositories/repairs.repo.js'

/**
 * The repair lifecycle, in one place.
 *
 *   Submitted -> Assigned -> In Progress -> Completed -> Verified
 *                                ^   |
 *                                |   v
 *                          Awaiting Parts
 *
 * This lives in the server rather than the client for the obvious reason: a
 * rule enforced only in a browser is not a rule. Two clients would also
 * eventually disagree about it.
 */
export const TRANSITIONS: Readonly<Record<RepairStatus, readonly RepairStatus[]>> = {
  Submitted: ['Assigned'],
  Assigned: ['In Progress'],
  'In Progress': ['Awaiting Parts', 'Completed'],
  'Awaiting Parts': ['In Progress'],
  Completed: ['Verified'],
  Verified: [],
}

/** Work is finished once a repair reaches one of these. */
export const CLOSED_STATUSES: readonly RepairStatus[] = ['Completed', 'Verified']

export function isClosed(status: RepairStatus): boolean {
  return CLOSED_STATUSES.includes(status)
}

export function isOpen(status: RepairStatus): boolean {
  return !isClosed(status)
}

export function allowedNext(from: RepairStatus): readonly RepairStatus[] {
  return TRANSITIONS[from]
}

export function canTransition(from: RepairStatus, to: RepairStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export function assertTransition(from: RepairStatus, to: RepairStatus): void {
  if (from === to) {
    throw ApiError.conflict(`This repair is already ${from}.`, { status: from })
  }
  if (!canTransition(from, to)) {
    throw ApiError.invalidTransition(from, to, TRANSITIONS[from])
  }
}

/**
 * Who may move a repair, and to where.
 *
 * - Admins may make any legal move.
 * - A technician may work the repairs assigned to them, but may not sign off
 *   their own work: Verified is an administrator's acceptance of it, and a
 *   check you can perform on yourself is not a check.
 * - Staff report faults; they do not drive the workflow.
 */
export function assertMayChangeStatus(
  user: AuthenticatedUser,
  repair: RepairCore,
  to: RepairStatus,
): void {
  if (to === 'Verified' && user.role !== 'admin') {
    throw ApiError.forbidden(
      'Only an administrator can verify a completed repair. Mark it Completed and it will be reviewed.',
    )
  }

  if (user.role === 'admin') return

  if (user.role === 'technician') {
    if (repair.assignedTechnicianId !== user.id) {
      throw ApiError.forbidden(
        `Repair ${repair.ticketNumber} is not assigned to you, so you cannot change its status.`,
      )
    }
    return
  }

  throw ApiError.forbidden(
    'Staff accounts report faults and follow their progress; an administrator or the assigned technician moves them along.',
  )
}

/**
 * Who may edit a repair's descriptive fields.
 *
 * The reporter can correct their own ticket while nobody has picked it up yet -
 * the common case of a typo or a forgotten detail. Once it is assigned, the
 * details are what a technician has been dispatched against, so only an
 * administrator changes them.
 */
export function assertMayEdit(user: AuthenticatedUser, repair: RepairCore): void {
  if (user.role === 'admin') return

  if (repair.reportedById === user.id && repair.status === 'Submitted') return

  if (repair.reportedById === user.id) {
    throw ApiError.forbidden(
      `Repair ${repair.ticketNumber} has already been picked up (${repair.status}), so it can no longer be edited. Add a note to the activity trail instead.`,
    )
  }

  throw ApiError.forbidden('Only an administrator, or the reporter before assignment, can edit a repair.')
}

/**
 * Who may record work against a repair: parts used, notes on the trail.
 * The assigned technician and administrators; nobody once it is verified.
 */
export function assertMayRecordWork(user: AuthenticatedUser, repair: RepairCore): void {
  if (repair.status === 'Verified') {
    throw ApiError.conflict(
      `Repair ${repair.ticketNumber} has been verified and closed. Its record is final.`,
      { status: repair.status },
    )
  }

  if (user.role === 'admin') return

  if (user.role === 'technician' && repair.assignedTechnicianId === user.id) return

  throw ApiError.forbidden(
    `Only an administrator or the technician assigned to ${repair.ticketNumber} can record work against it.`,
  )
}
