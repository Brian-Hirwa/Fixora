import { z } from 'zod'
// Imported for its side effect as well as its export: loading this module is
// what registers ErrorResponse, PageMeta and the shared enumerations.
import './register-all.js'
import { schemaRegistry } from '../schemas/registry.js'
import { documentedErrors, toOpenApiPath, type RouteDef } from '../routes/types.js'

/**
 * Builds the OpenAPI 3.1 document from the route table and the Zod schemas.
 *
 * Two properties make this worth doing rather than writing YAML by hand:
 *
 *  - The schemas here are the ones that validate real requests, so the
 *    published contract cannot describe a body the API would reject.
 *  - The paths come from the same array that mounts the routes, so an
 *    endpoint cannot exist without appearing in the documentation.
 *
 * OpenAPI 3.1 is a superset of JSON Schema draft 2020-12, which is exactly
 * what `z.toJSONSchema` emits - no translation layer in between.
 */

export interface OpenApiOptions {
  version?: string
  servers?: { url: string; description?: string }[]
}

type JsonSchema = Record<string, unknown>

const TAG_DESCRIPTIONS: Record<string, string> = {
  Health: 'Liveness, and whether the database is reachable. No authentication.',
  Me: 'The signed-in user: who the token resolves to, and what they may do.',
  Dashboard: 'Aggregated counts for the dashboard, in a single request.',
  Repairs: 'Work orders: reporting a fault, moving it through the workflow, and its audit trail.',
  Assets: 'The register of school equipment and fixtures.',
  Inventory: 'Spare-part stock, and the movements in and out of it.',
  Technicians: 'The maintenance team and their current workload.',
}

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Malformed request - for example a body that is not valid JSON.',
  401: 'No access token, or one that is expired, wrongly signed, or belongs to a user with no CampusFix profile.',
  403: 'Authenticated, but this role (or this user, for a record-specific rule) may not do that.',
  404: 'No such record.',
  409: 'The request conflicts with the current state - an illegal workflow transition, or a duplicate value.',
  422: 'The request did not validate, or it would break a domain rule such as taking stock below zero.',
  429: 'Too many requests. Mutating endpoints are rate limited.',
  500: 'Unexpected server error. The response carries the request id it was logged against.',
}

/**
 * Converts every registered schema into a named component.
 *
 * `io: 'input'` is the right choice for a single pass over both request and
 * response schemas: it makes a field with a default optional, which is true of
 * a request body, and the response schemas in this API declare no defaults, so
 * their input and output shapes are identical.
 */
function buildComponentSchemas(): Record<string, JsonSchema> {
  const converted = z.toJSONSchema(schemaRegistry, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'any',
    uri: (id) => `#/components/schemas/${id}`,
  })

  const schemas: Record<string, JsonSchema> = {}
  for (const [id, schema] of Object.entries(converted.schemas)) {
    // $schema and $id are JSON Schema document keywords; inside an OpenAPI
    // components block they are noise at best.
    const { $schema: _schema, $id: _id, ...rest } = schema as JsonSchema
    schemas[id] = rest
  }
  return schemas
}

/**
 * A registered schema becomes a $ref; anything else is inlined.
 *
 * Inlining is a fallback that in practice is not used: every request and
 * response schema in the route table is registered, which is what keeps the
 * document readable rather than one long expansion of nested objects.
 */
function schemaRefOrInline(schema: z.ZodType): JsonSchema {
  const meta = schemaRegistry.get(schema)
  if (meta) return { $ref: `#/components/schemas/${meta.id}` }

  const converted = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'any',
  }) as JsonSchema
  const { $schema: _schema, $id: _id, ...rest } = converted
  return rest
}

interface Parameter {
  name: string
  in: 'path' | 'query'
  required: boolean
  description?: string
  schema: JsonSchema
}

/**
 * Turns an object schema into a parameter list.
 *
 * The per-property schemas are read out of the generated JSON Schema rather
 * than from the Zod shape, so `required` reflects what Zod actually enforces -
 * including the subtlety that a field with a default is not required.
 */
function toParameters(schema: z.ZodType, location: 'path' | 'query'): Parameter[] {
  const converted = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'any',
  }) as JsonSchema

  const properties = (converted.properties ?? {}) as Record<string, JsonSchema>
  const required = new Set((converted.required ?? []) as string[])

  return Object.entries(properties).map(([name, property]) => {
    const { description, ...rest } = property
    const parameter: Parameter = {
      name,
      in: location,
      // A path parameter is always required, whatever the schema says.
      required: location === 'path' ? true : required.has(name),
      schema: rest,
    }
    if (typeof description === 'string') parameter.description = description
    return parameter
  })
}

function errorResponse(status: number): JsonSchema {
  return {
    description: ERROR_DESCRIPTIONS[status] ?? 'Error.',
    content: {
      'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
    },
  }
}

function roleNote(def: RouteDef): string {
  if (!def.roles || def.roles.length === 0) return ''
  const roles = def.roles.join(' or ')
  return `\n\n**Required role:** ${roles}.`
}

export function buildOpenApiDocument(routes: RouteDef[], options: OpenApiOptions = {}): JsonSchema {
  const paths: Record<string, Record<string, JsonSchema>> = {}
  const usedTags = new Set<string>()

  for (const def of routes) {
    const path = `/api${toOpenApiPath(def.path)}`
    usedTags.add(def.tag)

    const parameters: Parameter[] = [
      ...(def.params ? toParameters(def.params, 'path') : []),
      ...(def.query ? toParameters(def.query, 'query') : []),
    ]

    const responses: Record<string, JsonSchema> = {
      [String(def.response.status)]: def.response.schema
        ? {
            description: def.response.description,
            content: { 'application/json': { schema: schemaRefOrInline(def.response.schema) } },
          }
        : { description: def.response.description },
    }

    for (const status of documentedErrors(def)) {
      responses[String(status)] = errorResponse(status)
    }

    const operation: JsonSchema = {
      tags: [def.tag],
      summary: def.summary,
      description: `${def.description ?? def.summary}${roleNote(def)}`,
      operationId: operationId(def),
      responses,
    }

    if (parameters.length > 0) operation.parameters = parameters
    if (def.body) {
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: schemaRefOrInline(def.body) } },
      }
    }
    // An empty array means "no security", which is how /health is marked.
    operation.security = def.auth ? [{ bearerAuth: [] }] : []

    paths[path] ??= {}
    paths[path][def.method] = operation
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'CampusFix API',
      version: options.version ?? '1.0.0',
      description: DESCRIPTION,
      license: { name: 'For coursework and internal school use' },
    },
    // A relative server URL means "wherever this document was served from", so
    // Try it out in the Swagger UI calls the running API rather than a host
    // and port baked in at build time.
    servers: options.servers ?? [{ url: '/', description: 'This server' }],
    tags: [...usedTags].map((name) => ({
      name,
      ...(TAG_DESCRIPTIONS[name] ? { description: TAG_DESCRIPTIONS[name] } : {}),
    })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description:
            'A Supabase Auth access token. The API verifies its HS256 signature against the project JWT secret ' +
            'locally. For local development, mint one with `npm run token -- --role admin` and paste it here.',
        },
      },
      schemas: buildComponentSchemas(),
    },
    security: [{ bearerAuth: [] }],
  }
}

/** `post /repairs/:id/status` -> `postRepairsByIdStatus` */
function operationId(def: RouteDef): string {
  const segments = def.path
    .split('/')
    .filter(Boolean)
    .map((segment) =>
      segment.startsWith(':')
        ? `By${capitalise(segment.slice(1))}`
        : capitalise(segment.replace(/[^A-Za-z0-9]/g, '')),
    )
  return def.method + segments.join('')
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const DESCRIPTION = `
The CampusFix maintenance API: report a fault, keep a register of assets and spare-part
stock, assign technicians, and track every repair through to verified completion.

## Authenticating

Every endpoint except \`/api/health\` needs a bearer token:

\`\`\`
Authorization: Bearer <supabase access token>
\`\`\`

Tokens come from Supabase Auth. The API verifies the HS256 signature against the project's
JWT secret locally - there is no call out to Supabase on the request path - and then loads
the caller's row from the \`profiles\` table. **The role that decides what you may do comes
from that row, never from a claim in the token.**

For local development, \`npm run token -- --role admin\` mints a valid token signed with the
same secret, so the API and its test suite run with no Supabase project at all.

## Conventions

- **Lists** return \`{ data, meta }\`, where \`meta\` carries \`page\`, \`limit\`, \`total\` and
  \`totalPages\`. \`limit\` defaults to 20 and is capped at 100.
- **Single resources** return the object itself, unwrapped.
- **Errors** always have the same shape:
  \`{ "error": { "code", "message", "details?" } }\`. The \`code\` is stable and
  machine-readable; the \`message\` is safe to show a user.
- **Timestamps** are ISO 8601 UTC. Plain dates (purchase, warranty, service) are \`YYYY-MM-DD\`.

## The repair workflow

\`\`\`
Submitted -> Assigned -> In Progress -> Completed -> Verified
                              ^   |
                              |   v
                        Awaiting Parts
\`\`\`

Only those transitions are legal; anything else returns \`409 INVALID_TRANSITION\` and tells
you what is allowed from the current status. Technicians may only move repairs assigned to
them, and only an administrator can mark one \`Verified\` - signing off your own work is not
a check.

Every mutation appends an entry to the repair's activity trail, in the same transaction as
the change, so the history cannot disagree with the record.
`.trim()
