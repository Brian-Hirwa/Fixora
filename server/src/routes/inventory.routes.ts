import type { Db } from '../db/types.js'
import { parseBody, parseParams, parseQuery } from '../lib/validate.js'
import { IdParamSchema } from '../schemas/common.js'
import {
  AdjustStockBodySchema,
  CreateInventoryItemBodySchema,
  InventoryItemSchema,
  InventoryPageSchema,
  ListInventoryQuerySchema,
  UpdateInventoryItemBodySchema,
} from '../schemas/inventory.schema.js'
import * as inventory from '../services/inventory.service.js'
import { route, type RouteDef } from './types.js'

const TAG = 'Inventory'

export function inventoryRoutes(db: Db): RouteDef[] {
  return [
    route({
      method: 'get',
      path: '/inventory',
      tag: TAG,
      summary: 'List spare-part stock',
      description: 'Pass `lowStock=true` for the reorder list: items at or below their threshold.',
      auth: true,
      query: ListInventoryQuerySchema,
      response: {
        status: 200,
        description: 'A page of inventory items.',
        schema: InventoryPageSchema,
      },
      handler: async (req, res) => {
        const query = parseQuery(ListInventoryQuerySchema, req)
        res.json(await inventory.listInventory(db, query))
      },
    }),

    route({
      method: 'post',
      path: '/inventory',
      tag: TAG,
      summary: 'Add an inventory item',
      description: 'Administrators only. Omit `sku` and one is generated in the SP-XXX-NNN house style.',
      auth: true,
      roles: ['admin'],
      body: CreateInventoryItemBodySchema,
      response: { status: 201, description: 'The new item.', schema: InventoryItemSchema },
      errors: [409],
      handler: async (req, res) => {
        const body = parseBody(CreateInventoryItemBodySchema, req)
        const created = await inventory.createInventoryItem(db, body)
        res.status(201).location(`/api/inventory/${created.id}`).json(created)
      },
    }),

    route({
      method: 'get',
      path: '/inventory/:id',
      tag: TAG,
      summary: 'Get one inventory item',
      auth: true,
      params: IdParamSchema,
      response: { status: 200, description: 'The item.', schema: InventoryItemSchema },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        res.json(await inventory.getInventoryItem(db, id))
      },
    }),

    route({
      method: 'patch',
      path: '/inventory/:id',
      tag: TAG,
      summary: 'Edit an inventory item',
      description:
        'Administrators only. `quantity` is deliberately not editable here - stock moves through ' +
        'POST /inventory/{id}/adjust so that every movement is a delta and two concurrent movements add up ' +
        'instead of overwriting each other.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      body: UpdateInventoryItemBodySchema,
      response: { status: 200, description: 'The updated item.', schema: InventoryItemSchema },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(UpdateInventoryItemBodySchema, req)
        res.json(await inventory.updateInventoryItem(db, id, body))
      },
    }),

    route({
      method: 'delete',
      path: '/inventory/:id',
      tag: TAG,
      summary: 'Delete an inventory item',
      description:
        'Administrators only, and refused with 409 while any repair records having used the part - that history ' +
        'is worth more than a tidy list. Set the quantity to zero instead.',
      auth: true,
      roles: ['admin'],
      params: IdParamSchema,
      response: { status: 204, description: 'Deleted.' },
      errors: [409],
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        await inventory.removeInventoryItem(db, id)
        res.status(204).end()
      },
    }),

    route({
      method: 'post',
      path: '/inventory/:id/adjust',
      tag: TAG,
      summary: 'Adjust stock by a signed delta',
      description:
        'Positive restocks, negative consumes. Returns 422 INSUFFICIENT_STOCK with the available figure rather ' +
        'than letting the balance go negative.',
      auth: true,
      roles: ['admin', 'technician'],
      params: IdParamSchema,
      body: AdjustStockBodySchema,
      response: { status: 200, description: 'The item at its new balance.', schema: InventoryItemSchema },
      handler: async (req, res) => {
        const { id } = parseParams(IdParamSchema, req)
        const body = parseBody(AdjustStockBodySchema, req)
        res.json(await inventory.adjustStock(db, id, body))
      },
    }),
  ]
}
