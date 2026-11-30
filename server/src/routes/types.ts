import type { RequestHandler } from 'express'
import type { z } from 'zod'
import type { Role } from '../schemas/common.js'

export type HttpMethod = 'get' | 'post' | 'patch' | 'put' | 'delete'

/**
 * A route, declared once.
 *
 * The same declaration mounts the Express handler and produces the OpenAPI
 * entry, which is the point: documentation generated from a separate list of
 * endpoints drifts the moment someone adds a route and forgets the list.
 * Here there is nothing to forget - a route that is not in the table is not
 * mounted at all.
 */
export interface RouteDef {
  method: HttpMethod
  /** Express-style path, relative to /api - e.g. '/repairs/:id'. */
  path: string
  tag: string
  summary: string
  description?: string

  /** Requires a bearer token. Only /health does not. */
  auth: boolean
  /** Roles permitted, when narrower than "any authenticated user". */
  roles?: readonly Role[]

  params?: z.ZodObject
  query?: z.ZodType
  body?: z.ZodType

  response: {
    status: number
    description: string
    /** Omitted for 204 responses. */
    schema?: z.ZodType
  }

  /** Error statuses beyond the ones implied by auth, roles, params and body. */
  errors?: readonly number[]

  handler: RequestHandler
}

/** Identity helper that keeps literal types while checking the shape. */
export function route(def: RouteDef): RouteDef {
  return def
}

/**
 * Error statuses a route can return: the ones its shape implies, plus any it
 * declares. Documenting a 404 on every /:id route and a 422 on every route
 * with a body is mechanical, so it is derived rather than repeated by hand.
 */
export function documentedErrors(def: RouteDef): number[] {
  const statuses = new Set<number>(def.errors ?? [])

  if (def.auth) statuses.add(401)
  if (def.roles && def.roles.length > 0) statuses.add(403)
  if (def.params) statuses.add(404)
  if (def.body || def.query) statuses.add(422)
  statuses.add(500)

  return [...statuses].sort((a, b) => a - b)
}

/** '/repairs/:id/parts/:itemId' -> '/repairs/{id}/parts/{itemId}' */
export function toOpenApiPath(expressPath: string): string {
  return expressPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}')
}
