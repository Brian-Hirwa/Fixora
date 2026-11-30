import { z } from 'zod'

/**
 * Schemas registered here become named components in the OpenAPI document,
 * and references to them become $refs rather than inlined copies.
 *
 * Registering a schema is therefore a documentation decision: do it for shapes
 * worth naming in the published contract (Repair, Asset, Priority...), and
 * leave one-off request bodies inline.
 */
export interface SchemaMeta {
  id: string
}

export const schemaRegistry = z.registry<SchemaMeta>()

export function register<T extends z.ZodType>(id: string, schema: T): T {
  schemaRegistry.add(schema, { id })
  return schema
}
