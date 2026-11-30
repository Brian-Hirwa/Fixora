import type { Db } from '../db/types.js'
import { parseBody, parseParams, parseQuery } from '../lib/validate.js'
import { currentUser } from '../middleware/requireAuth.js'
import { IdParamSchema } from '../schemas/common.js'
import {
  ListTechniciansQuerySchema,
  TechnicianPageSchema,
  TechnicianSchema,
  UpdateTechnicianBodySchema,
} from '../schemas/technician.schema.js'
import * as technicians from '../services/technicians.service.js'
import { route, type RouteDef } from './types.js'

const TAG = 'Technicians'

export function technicianRoutes(db: Db): RouteDef[] {
  return [
    route({
      method: 'get',
      path: '/technicians',
      tag: TAG,
      summary: 'List technicians and their workload',
      description:
        '`activeJobsCount` and `completedJobsTotal` are counted from the repairs table on every read, not stored, ' +
        'so they cannot disagree with the board.',
      auth: true,
      query: ListTechniciansQuerySchema,
      response: {
        status: 200,
        description: 'A page of technicians, by name.',
        schema: TechnicianPageSchema,
      },
      handler: async (req, res) => {
        const query = parseQuery(ListTechniciansQuerySchema, req)
        res.json(await technicians.listTechnicians(db, query))
      },
    }),

    route({
      method: 'get',
      path: '/technicians/:id',
      tag: TAG,
      summary: 'Get one technician',
      auth: true,
      params: IdParamSchema,
      response: { status: 200, description: 'The technician.', schema: TechnicianSchema },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await technicians.getTechnician(db, id))
      },
    }),

    route({
      method: 'patch',
      path: '/technicians/:id',
      tag: TAG,
      summary: 'Update trade details or duty status',
      description:
        'A technician may update their own record - going off duty should not require an administrator - and an ' +
        'administrator may update anyone\'s.',
      auth: true,
      roles: ['admin', 'technician'],
      params: IdParamSchema,
      body: UpdateTechnicianBodySchema,
      response: { status: 200, description: 'The updated technician.', schema: TechnicianSchema },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateTechnicianBodySchema, req)
        res.json(await technicians.updateTechnician(db, currentUser(req), id, body))
      },
    }),
  ]
}
