import { Router, type RequestHandler } from 'express'
import type { AppConfig } from '../config/env.js'
import type { Db } from '../db/types.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'
import { assetRoutes } from './assets.routes.js'
import { coreRoutes } from './core.routes.js'
import { inventoryRoutes } from './inventory.routes.js'
import { repairRoutes } from './repairs.routes.js'
import { technicianRoutes } from './technicians.routes.js'
import type { RouteDef } from './types.js'

export interface RouteDeps {
  db: Db
  config: AppConfig
  /** Applied to mutating routes only; omitted in tests. */
  rateLimiter?: RequestHandler
}

/**
 * Every route the API serves, in one list.
 *
 * The OpenAPI document is built from this same array, so "documented" and
 * "mounted" are the same fact rather than two lists that have to be kept in
 * step.
 */
export function allRoutes(db: Db): RouteDef[] {
  return [...coreRoutes(db), ...repairRoutes(db), ...assetRoutes(db), ...inventoryRoutes(db), ...technicianRoutes(db)]
}

const MUTATING = new Set(['post', 'patch', 'put', 'delete'])

export function mountRoutes(routes: RouteDef[], deps: RouteDeps): Router {
  const router = Router()
  const auth = requireAuth({ db: deps.db, config: deps.config })

  for (const def of routes) {
    const chain: RequestHandler[] = []

    if (deps.rateLimiter && MUTATING.has(def.method)) chain.push(deps.rateLimiter)
    if (def.auth) chain.push(auth)
    if (def.roles && def.roles.length > 0) chain.push(requireRole(...def.roles))
    chain.push(def.handler)

    router[def.method](def.path, ...chain)
  }

  return router
}
