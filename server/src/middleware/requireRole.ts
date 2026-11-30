import type { RequestHandler } from 'express'
import { ApiError } from '../lib/ApiError.js'
import type { Role } from '../schemas/common.js'
import { currentUser } from './requireAuth.js'

/**
 * Gate a route on the caller's role. Mount after requireAuth.
 *
 * This covers the coarse case - "only an admin may delete an asset". Rules
 * that depend on the record itself, such as a technician only advancing a
 * repair assigned to them, cannot be decided here and live in the service
 * layer where the record is in hand.
 */
export function requireRole(...allowed: readonly Role[]): RequestHandler {
  return (req, _res, next) => {
    try {
      const user = currentUser(req)
      if (!allowed.includes(user.role)) {
        throw ApiError.forbidden(
          `This action is restricted to ${formatRoles(allowed)}. Your role is ${user.role}.`,
        )
      }
      next()
    } catch (error) {
      next(error)
    }
  }
}

function formatRoles(roles: readonly Role[]): string {
  if (roles.length === 1) return `${roles[0]}s`
  const plural = roles.map((role) => `${role}s`)
  const last = plural.pop()
  return `${plural.join(', ')} and ${last}`
}
