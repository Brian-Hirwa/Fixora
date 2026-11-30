import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildOpenApiDocument } from '../src/docs/openapi.js'
import { allRoutes } from '../src/routes/index.js'
import type { Db } from '../src/db/types.js'

/**
 * Writes the OpenAPI document to docs/openapi.json.  `npm run openapi`
 *
 * The API serves the same document live at /api/docs/openapi.json; this exists
 * so the contract can be committed, diffed in review, and handed to client
 * generators or Postman without the server running.
 *
 * Building the document only needs the route table, not a database - the
 * handlers are never called - so a stub satisfies the type.
 */
const here = dirname(fileURLToPath(import.meta.url))
const outputPath = resolve(here, '..', '..', 'docs', 'openapi.json')

const unusedDb: Db = {
  query: () => {
    throw new Error('The OpenAPI builder must not query the database.')
  },
  transaction: () => {
    throw new Error('The OpenAPI builder must not open a transaction.')
  },
  close: async () => {},
}

const document = buildOpenApiDocument(allRoutes(unusedDb))

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')

const paths = Object.keys(document.paths as Record<string, unknown>)
const operations = Object.values(document.paths as Record<string, Record<string, unknown>>).reduce(
  (total, methods) => total + Object.keys(methods).length,
  0,
)
const schemas = Object.keys(
  (document.components as { schemas: Record<string, unknown> }).schemas,
).length

console.log(`Wrote ${outputPath}`)
console.log(`  ${paths.length} paths, ${operations} operations, ${schemas} schemas`)
