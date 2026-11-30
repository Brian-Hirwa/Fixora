import { z } from 'zod'
import {
  AssetStatusSchema,
  PaginationQuerySchema,
  paginatedSchema,
  SearchQuerySchema,
  SortDirectionSchema,
} from './common.js'
import { register } from './registry.js'

/** An ISO calendar date (no time component), as stored in a Postgres `date`. */
const dateOnly = z.iso.date()

export const AssetSchema = register(
  'Asset',
  z.object({
    id: z.uuid(),
    assetTag: z.string().describe('Human-facing identifier, e.g. AST-AV-2024-001.'),
    name: z.string(),
    category: z.string(),
    building: z.string(),
    room: z.string(),
    location: z.string().describe('Derived: "{building} · {room}". Not stored.'),
    status: AssetStatusSchema,
    serialNumber: z.string().nullable(),
    purchaseDate: dateOnly.nullable(),
    warrantyExpiry: dateOnly.nullable(),
    lastServiced: dateOnly.nullable(),
    openRepairCount: z
      .number()
      .int()
      .describe('Repairs against this asset that are not yet Completed or Verified.'),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
)

export type Asset = z.infer<typeof AssetSchema>

export const CreateAssetBodySchema = register(
  'CreateAssetBody',
  z.object({
    // Optional: the API generates a tag in the AST-XX-YYYY-NNN house style when
    // one is not supplied, which is what the frontend's "add asset" form does.
    assetTag: z.string().trim().min(3).max(40).optional(),
    name: z.string().trim().min(2).max(160),
    category: z.string().trim().min(2).max(60),
    building: z.string().trim().min(1).max(80),
    room: z.string().trim().min(1).max(80),
    status: AssetStatusSchema.default('Operational'),
    serialNumber: z.string().trim().max(80).nullable().optional(),
    purchaseDate: dateOnly.nullable().optional(),
    warrantyExpiry: dateOnly.nullable().optional(),
    lastServiced: dateOnly.nullable().optional(),
  }),
)

export type CreateAssetBody = z.infer<typeof CreateAssetBodySchema>

export const UpdateAssetBodySchema = register(
  'UpdateAssetBody',
  CreateAssetBodySchema.partial()
    // `.partial()` keeps the create schema's default for `status`, which on a
    // PATCH would reset an asset to Operational whenever the caller edited
    // something else. An omitted field must mean "leave it alone".
    .extend({ status: AssetStatusSchema.optional() })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update.',
    }),
)

export type UpdateAssetBody = z.infer<typeof UpdateAssetBodySchema>

export const UpdateAssetStatusBodySchema = register(
  'UpdateAssetStatusBody',
  z.object({
    status: AssetStatusSchema,
    note: z.string().trim().max(500).optional().describe('Recorded on any repair linked to this asset.'),
  }),
)

export type UpdateAssetStatusBody = z.infer<typeof UpdateAssetStatusBodySchema>

export const ASSET_SORT_FIELDS = ['createdAt', 'name', 'assetTag', 'status', 'lastServiced'] as const

export const ListAssetsQuerySchema = PaginationQuerySchema.extend(SearchQuerySchema.shape).extend({
  status: AssetStatusSchema.optional(),
  category: z.string().trim().min(1).max(60).optional(),
  building: z.string().trim().min(1).max(80).optional(),
  sort: z.enum(ASSET_SORT_FIELDS).default('createdAt'),
  direction: SortDirectionSchema.default('desc'),
})

export type ListAssetsQuery = z.infer<typeof ListAssetsQuerySchema>

export const AssetPageSchema = register('AssetPage', paginatedSchema(AssetSchema))
