import type { Db } from '../db/types.js'
import { ApiError } from '../lib/ApiError.js'
import type { Paginated } from '../lib/pagination.js'
import type { AuthenticatedUser } from '../middleware/requireAuth.js'
import * as techniciansRepo from '../repositories/technicians.repo.js'
import type {
  ListTechniciansQuery,
  Technician,
  UpdateTechnicianBody,
} from '../schemas/technician.schema.js'

export function listTechnicians(
  db: Db,
  query: ListTechniciansQuery,
): Promise<Paginated<Technician>> {
  return techniciansRepo.listTechnicians(db, query)
}

export async function getTechnician(db: Db, id: string): Promise<Technician> {
  const technician = await techniciansRepo.findTechnicianById(db, id)
  if (!technician) throw ApiError.notFound('Technician', id)
  return technician
}

/**
 * A technician maintains their own trade details and duty status - going off
 * duty should not need an administrator - and an administrator may maintain
 * anyone's.
 */
export async function updateTechnician(
  db: Db,
  user: AuthenticatedUser,
  id: string,
  patch: UpdateTechnicianBody,
): Promise<Technician> {
  if (user.role !== 'admin' && user.id !== id) {
    throw ApiError.forbidden('You can only update your own technician details.')
  }

  const updated = await techniciansRepo.updateTechnician(db, id, patch)
  if (!updated) throw ApiError.notFound('Technician', id)
  return getTechnician(db, id)
}
