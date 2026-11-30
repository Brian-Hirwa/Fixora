import type { Db } from '../db/types.js'
import { parseBody, parseParams, parseQuery } from '../lib/validate.js'
import { currentUser } from '../middleware/requireAuth.js'
import { IdParamSchema } from '../schemas/common.js'
import {
  AssetPageSchema,
  AssetSchema,
  CreateAssetBodySchema,
  ListAssetsQuerySchema,
  UpdateAssetBodySchema,
  UpdateAssetStatusBodySchema,
} from '../schemas/asset.schema.js'
import * as assets from '../services/assets.service.js'
import { route, type RouteDef } from './types.js'

const TAG = 'Assets'

export function assetRoutes(db: Db): RouteDef[] {
  return [
    route({
      method: 'get',
      path: '/assets',
      tag: TAG,
      summary: 'List registered assets',
      description:
        'Each asset carries `openRepairCount`, the number of faults still outstanding against it - which is how ' +
        'you spot an asset marked Operational that still has work pending.',
      auth: true,
      query: ListAssetsQuerySchema,
      response: {
        status: 200,
        description: 'A page of assets.',
        schema: AssetPageSchema,
      },
      handler: async (req, res) => {
        const query = parseQuery(ListAssetsQuerySchema, req)
        res.json(await assets.listAssets(db, query))
      },
    }),

    route({
      method: 'post',
      path: '/assets',
      tag: TAG,
      summary: 'Register an asset',
      description:
        'Administrators only. Omit `assetTag` and one is generated in the AST-XX-YYYY-NNN house style from the category.',
      auth: true,
      roles: ['admin'],
      body: CreateAssetBodySchema,
      response: { status: 201, description: 'The registered asset.', schema: AssetSchema },
      errors: [409],
      handler: async (req, res) => {
        const body = parseBody(CreateAssetBodySchema, req)
        const created = await assets.createAsset(db, body)
        res.status(201).location(`/api/assets/${created.id}`).json(created)
      },
    }),

    route({
      method: 'get',
      path: '/assets/:id',
      tag: TAG,
      summary: 'Get one asset',
      auth: true,
      params: IdParamSchema,
      response: { status: 200, description: 'The asset.', schema: AssetSchema },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await assets.getAsset(db, id))
      },
    }),

    route({
      method: 'patch',
      path: '/assets/:id',
      tag: TAG,
      summary: 'Edit an asset',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      body: UpdateAssetBodySchema,
      response: { status: 200, description: 'The updated asset.', schema: AssetSchema },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateAssetBodySchema, req)
        res.json(await assets.updateAsset(db, id, body))
      },
    }),

    route({
      method: 'delete',
      path: '/assets/:id',
      tag: TAG,
      summary: 'Delete an asset',
      description:
        'Administrators only. Repairs that referenced it keep their history with the link cleared. Decommissioning ' +
        'is usually the better choice for equipment that existed.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      response: { status: 204, description: 'Deleted.' },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        await assets.removeAsset(db, id)
        res.status(204).end()
      },
    }),

    route({
      method: 'post',
      path: '/assets/:id/status',
      tag: TAG,
      summary: 'Change an asset condition',
      description:
        'Administrators and technicians. The change is noted on the activity trail of every repair still open ' +
        'against the asset, so whoever holds that ticket finds out.',
      auth: true,
      roles: ['admin', 'technician'],
      params: IdParamSchema,
      body: UpdateAssetStatusBodySchema,
      response: { status: 200, description: 'The asset at its new condition.', schema: AssetSchema },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateAssetStatusBodySchema, req)
        res.json(await assets.setAssetStatus(db, currentUser(req), id, body))
      },
    }),
  ]
}
