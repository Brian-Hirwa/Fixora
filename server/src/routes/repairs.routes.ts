import type { Db } from '../db/types.js'
import { parseBody, parseParams, parseQuery } from '../lib/validate.js'
import { currentUser } from '../middleware/requireAuth.js'
import { IdParamSchema } from '../schemas/common.js'
import {
  AddRepairPartBodySchema,
  AssignTechnicianBodySchema,
  CreateActivityBodySchema,
  CreateRepairBodySchema,
  ListRepairsQuerySchema,
  RepairActivityListSchema,
  RepairActivitySchema,
  RepairDetailSchema,
  RepairPageSchema,
  RepairPartParamsSchema,
  RepairSchema,
  UpdateRepairBodySchema,
  UpdateRepairStatusBodySchema,
} from '../schemas/repair.schema.js'
import * as repairs from '../services/repairs.service.js'
import { route, type RouteDef } from './types.js'

const TAG = 'Repairs'

export function repairRoutes(db: Db): RouteDef[] {
  return [
    route({
      method: 'get',
      path: '/repairs',
      tag: TAG,
      summary: 'List repair tickets',
      description:
        'The maintenance board. Every signed-in role sees all repairs; filter and sort to get the view you want. ' +
        'Sorting by priority or status follows the real severity and workflow order rather than the alphabet, so ' +
        '`sort=priority&direction=desc` puts Urgent first.',
      auth: true,
      query: ListRepairsQuerySchema,
      response: {
        status: 200,
        description: 'A page of repairs, newest first by default.',
        schema: RepairPageSchema,
      },
      handler: async (req, res) => {
        const query = parseQuery(ListRepairsQuerySchema, req)
        res.json(await repairs.listRepairs(db, query))
      },
    }),

    route({
      method: 'post',
      path: '/repairs',
      tag: TAG,
      summary: 'Report a fault',
      description:
        'Creates a work order in status Submitted and opens its activity trail. If the fault is linked to a ' +
        'registered asset, that asset is flagged Needs Repair in the same transaction.',
      auth: true,
      body: CreateRepairBodySchema,
      response: {
        status: 201,
        description: 'The new repair, with its generated ticket number.',
        schema: RepairDetailSchema,
      },
      errors: [403, 404],
      handler: async (req, res) => {
        const body = parseBody(CreateRepairBodySchema, req)
        const created = await repairs.createRepair(db, currentUser(req), body)
        res.status(201).location(`/api/repairs/${created.id}`).json(created)
      },
    }),

    route({
      method: 'get',
      path: '/repairs/:id',
      tag: TAG,
      summary: 'Get one repair, with its history',
      auth: true,
      params: IdParamSchema,
      response: {
        status: 200,
        description: 'The repair, its activity trail (newest first) and the parts used.',
        schema: RepairDetailSchema,
      },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await repairs.getRepair(db, id))
      },
    }),

    route({
      method: 'patch',
      path: '/repairs/:id',
      tag: TAG,
      summary: 'Edit a repair',
      description:
        'Administrators may edit at any time. The reporter may correct their own ticket while it is still ' +
        'Submitted; once a technician has been dispatched against it, the details are frozen and a note on the ' +
        'activity trail is the right way to add information.',
      auth: true,
      params: IdParamSchema,
      body: UpdateRepairBodySchema,
      response: { status: 200, description: 'The updated repair.', schema: RepairDetailSchema },
      errors: [403],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateRepairBodySchema, req)
        res.json(await repairs.updateRepair(db, currentUser(req), id, body))
      },
    }),

    route({
      method: 'delete',
      path: '/repairs/:id',
      tag: TAG,
      summary: 'Delete a repair',
      description:
        'Administrators only, and it discards the activity trail with it. For work that was actually done, ' +
        'Verified is the correct ending; this is for tickets that should never have existed.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      response: { status: 204, description: 'Deleted.' },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        await repairs.removeRepair(db, id)
        res.status(204).end()
      },
    }),

    route({
      method: 'post',
      path: '/repairs/:id/status',
      tag: TAG,
      summary: 'Move a repair through the workflow',
      description:
        'Legal transitions: Submitted->Assigned, Assigned->In Progress, In Progress->Awaiting Parts or Completed, ' +
        'Awaiting Parts->In Progress, Completed->Verified. Anything else returns 409 INVALID_TRANSITION listing ' +
        'what is allowed from the current status. Technicians may only move repairs assigned to them, and only an ' +
        'administrator can mark one Verified. Closing a repair returns its asset to Operational, provided nothing ' +
        'else is still outstanding against that asset.',
      auth: true,
      params: IdParamSchema,
      body: UpdateRepairStatusBodySchema,
      response: { status: 200, description: 'The repair at its new status.', schema: RepairDetailSchema },
      errors: [403, 409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateRepairStatusBodySchema, req)
        res.json(await repairs.changeStatus(db, currentUser(req), id, body))
      },
    }),

    route({
      method: 'post',
      path: '/repairs/:id/assign',
      tag: TAG,
      summary: 'Assign a technician',
      description:
        'Administrators only. Assigning a Submitted repair also moves it to Assigned, so the board never shows a ' +
        'repair that has a technician but still reads as unassigned.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      body: AssignTechnicianBodySchema,
      response: { status: 200, description: 'The repair with its new assignee.', schema: RepairDetailSchema },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(AssignTechnicianBodySchema, req)
        res.json(await repairs.assignTechnician(db, currentUser(req), id, body))
      },
    }),

    route({
      method: 'delete',
      path: '/repairs/:id/assign',
      tag: TAG,
      summary: 'Return a repair to the unassigned queue',
      description: 'Administrators only. The repair goes back to Submitted, since Assigned with nobody on it would be untrue.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      response: { status: 200, description: 'The repair, now unassigned.', schema: RepairDetailSchema },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await repairs.unassignTechnician(db, currentUser(req), id))
      },
    }),

    route({
      method: 'get',
      path: '/repairs/:id/activities',
      tag: TAG,
      summary: 'Get a repair activity trail',
      auth: true,
      params: IdParamSchema,
      response: {
        status: 200,
        description: 'Every recorded action against this repair, newest first.',
        schema: RepairActivityListSchema,
      },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await repairs.getActivities(db, id))
      },
    }),

    route({
      method: 'post',
      path: '/repairs/:id/activities',
      tag: TAG,
      summary: 'Add a note to the activity trail',
      description:
        'For recording something that is not a status change - what was found, what was tried. The trail is ' +
        'append-only: entries cannot be edited or removed through the API.',
      auth: true,
      params: IdParamSchema,
      body: CreateActivityBodySchema,
      response: { status: 201, description: 'The entry that was recorded.', schema: RepairActivitySchema },
      errors: [403, 409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(CreateActivityBodySchema, req)
        res.status(201).json(await repairs.addActivity(db, currentUser(req), id, body))
      },
    }),

    route({
      method: 'post',
      path: '/repairs/:id/parts',
      tag: TAG,
      summary: 'Record a part used',
      description:
        'Deducts the quantity from stock and records it against the repair, in one transaction. Returns 422 ' +
        'INSUFFICIENT_STOCK with the available figure when there is not enough. Recording the same part twice ' +
        'adds to the quantity already recorded.',
      auth: true,
      params: IdParamSchema,
      body: AddRepairPartBodySchema,
      response: { status: 200, description: 'The repair, including its updated parts list.', schema: RepairDetailSchema },
      errors: [403, 409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(AddRepairPartBodySchema, req)
        res.json(await repairs.addPart(db, currentUser(req), id, body))
      },
    }),

    route({
      method: 'delete',
      path: '/repairs/:id/parts/:itemId',
      tag: TAG,
      summary: 'Un-record a part and return it to stock',
      auth: true,
      params: RepairPartParamsSchema,
      response: { status: 200, description: 'The repair, with the part removed.', schema: RepairDetailSchema },
      errors: [403, 409],
      handler: async (req, res) => {
        const { id, itemId } = parseParams(RepairPartParamsSchema, req)
        res.json(await repairs.removePart(db, currentUser(req), id, itemId))
      },
    }),
  ]
}
