import type { Db } from '../db/types.js'
import { parseBody } from '../lib/validate.js'
import { currentUser } from '../middleware/requireAuth.js'
import { ApiError } from '../lib/ApiError.js'
import { getDashboardStats, pingDatabase } from '../repositories/dashboard.repo.js'
import { findProfileById, updateProfile } from '../repositories/profiles.repo.js'
import { DashboardStatsSchema, HealthSchema } from '../schemas/dashboard.schema.js'
import { ProfileSchema, UpdateMeBodySchema } from '../schemas/profile.schema.js'
import { route, type RouteDef } from './types.js'

/**
 * Health, the caller's own profile, and the dashboard roll-up: the three
 * endpoints that do not belong to a resource.
 */
export function coreRoutes(db: Db): RouteDef[] {
  return [
    route({
      method: 'get',
      path: '/health',
      tag: 'Health',
      summary: 'Liveness and database reachability',
      description:
        'The only endpoint that needs no token. Reports `degraded` rather than failing when the database is ' +
        'unreachable, so a monitor can tell "the process is up but cannot serve" apart from "the process is down".',
      auth: false,
      response: { status: 200, description: 'Current health.', schema: HealthSchema },
      handler: async (_req, res) => {
        const database = await pingDatabase(db)
        res.json({
          status: database.reachable ? 'ok' : 'degraded',
          uptimeSeconds: Math.round(process.uptime()),
          database,
        })
      },
    }),

    route({
      method: 'get',
      path: '/me',
      tag: 'Me',
      summary: 'Get the signed-in user profile',
      description:
        'Resolves the bearer token to a CampusFix profile. The `role` here is the one the API enforces - it comes ' +
        'from the profiles table, not from a token claim.',
      auth: true,
      response: { status: 200, description: 'The caller\'s profile.', schema: ProfileSchema },
      handler: async (req, res) => {
        const user = currentUser(req)
        const profile = await findProfileById(db, user.id)
        if (!profile) throw ApiError.notFound('Profile', user.id)
        res.json(profile)
      },
    }),

    route({
      method: 'patch',
      path: '/me',
      tag: 'Me',
      summary: 'Update your own display details',
      description: 'Role is not editable here: nobody promotes themselves.',
      auth: true,
      body: UpdateMeBodySchema,
      response: { status: 200, description: 'The updated profile.', schema: ProfileSchema },
      handler: async (req, res) => {
        const user = currentUser(req)
        const body = parseBody(UpdateMeBodySchema, req)
        const profile = await updateProfile(db, user.id, body)
        if (!profile) throw ApiError.notFound('Profile', user.id)
        res.json(profile)
      },
    }),

    route({
      method: 'get',
      path: '/dashboard/stats',
      tag: 'Dashboard',
      summary: 'Every figure the dashboard shows',
      description:
        'One request rather than six, so the page renders its header in a single round trip. Grouped counts ' +
        'include every member of their enumeration, with zeros where nothing matches, so a client never has to ' +
        'guess whether a missing key means none or means unknown.',
      auth: true,
      response: { status: 200, description: 'Aggregated counts across all four resources.', schema: DashboardStatsSchema },
      handler: async (_req, res) => {
        res.json(await getDashboardStats(db))
      },
    }),
  ]
}
