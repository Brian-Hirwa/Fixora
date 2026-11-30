import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildOpenApiDocument } from '../src/docs/openapi.js'
import { allRoutes } from '../src/routes/index.js'
import { toOpenApiPath } from '../src/routes/types.js'
import { ADMIN, authHeader, createHarness, type Harness } from './helpers/harness.js'

let h: Harness

beforeAll(async () => {
  h = await createHarness()
}, 120_000)

afterAll(async () => {
  await h?.close()
})

// Building the route table and the document never calls a handler, so no real
// database is involved in any of the assertions below.
const routes = allRoutes({} as never)

/**
 * The documentation is generated from the route table, which is also what
 * mounts the handlers - so these tests are what stops that generation from
 * quietly producing something a tool cannot read, and what proves the two
 * really are the same list.
 */
describe('the generated OpenAPI document', () => {
  const document = buildOpenApiDocument(allRoutes({} as never)) as Record<string, any>

  it('declares OpenAPI 3.1, whose schema dialect is the one Zod emits', () => {
    expect(document.openapi).toBe('3.1.0')
    expect(document.info.title).toBe('CampusFix API')
    expect(document.info.version).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('documents every mounted route, under its OpenAPI-style path', () => {
    for (const route of allRoutes({} as never)) {
      const path = `/api${toOpenApiPath(route.path)}`
      expect(document.paths[path], `${route.method.toUpperCase()} ${path} is not documented`).toBeDefined()
      expect(document.paths[path][route.method]).toBeDefined()
    }
  })

  it('documents no path that is not mounted', () => {
    const mounted = new Set(
      allRoutes({} as never).map((route) => `${route.method} /api${toOpenApiPath(route.path)}`),
    )

    for (const [path, methods] of Object.entries(document.paths)) {
      for (const method of Object.keys(methods as object)) {
        expect(mounted.has(`${method} ${path}`), `${method} ${path} is documented but not mounted`).toBe(true)
      }
    }
  })

  it('gives every operation a summary, a tag and a unique operationId', () => {
    const ids = new Set<string>()

    for (const methods of Object.values(document.paths)) {
      for (const operation of Object.values(methods as Record<string, any>)) {
        expect(operation.summary).toBeTruthy()
        expect(operation.tags).toHaveLength(1)
        expect(operation.description).toBeTruthy()

        expect(ids.has(operation.operationId), `duplicate operationId ${operation.operationId}`).toBe(false)
        ids.add(operation.operationId)
      }
    }

    expect(ids.size).toBe(routes.length)
  })

  it('declares bearer security on everything except health', () => {
    for (const [path, methods] of Object.entries(document.paths)) {
      for (const [method, operation] of Object.entries(methods as Record<string, any>)) {
        if (path === '/api/health') {
          expect(operation.security).toEqual([])
          continue
        }
        expect(operation.security, `${method} ${path}`).toEqual([{ bearerAuth: [] }])
      }
    }
  })

  it('documents the error shape on every operation', () => {
    for (const [path, methods] of Object.entries(document.paths)) {
      for (const [method, operation] of Object.entries(methods as Record<string, any>)) {
        expect(operation.responses['500'], `${method} ${path} should document a 500`).toBeDefined()

        if (path !== '/api/health') {
          expect(operation.responses['401'], `${method} ${path} should document a 401`).toBeDefined()
        }

        for (const [status, response] of Object.entries(operation.responses as Record<string, any>)) {
          if (Number(status) < 400) continue
          expect(response.content['application/json'].schema).toEqual({
            $ref: '#/components/schemas/ErrorResponse',
          })
        }
      }
    }
  })

  it('resolves every $ref it contains', () => {
    const schemas = document.components.schemas as Record<string, unknown>
    const refs: string[] = []

    const walk = (node: unknown): void => {
      if (Array.isArray(node)) {
        node.forEach(walk)
        return
      }
      if (node === null || typeof node !== 'object') return

      for (const [key, value] of Object.entries(node)) {
        if (key === '$ref' && typeof value === 'string') refs.push(value)
        else walk(value)
      }
    }
    walk(document)

    expect(refs.length).toBeGreaterThan(20)
    for (const ref of new Set(refs)) {
      expect(ref.startsWith('#/components/schemas/'), `unexpected ref form: ${ref}`).toBe(true)
      const name = ref.slice('#/components/schemas/'.length)
      expect(schemas[name], `${ref} points at a component that does not exist`).toBeDefined()
    }
  })

  it('leaves no JSON Schema document keywords inside the components block', () => {
    // $schema and $id are meaningful in a standalone JSON Schema document and
    // noise inside an OpenAPI components block; some generators choke on them.
    for (const [name, schema] of Object.entries(document.components.schemas as Record<string, any>)) {
      expect(schema.$schema, `${name} still carries $schema`).toBeUndefined()
      expect(schema.$id, `${name} still carries $id`).toBeUndefined()
    }
  })

  it('describes the documented request bodies by reference, not by inlining', () => {
    const withBody = allRoutes({} as never).filter((route) => route.body)
    expect(withBody.length).toBeGreaterThan(8)

    for (const route of withBody) {
      const operation = document.paths[`/api${toOpenApiPath(route.path)}`][route.method]
      expect(operation.requestBody.required).toBe(true)
      expect(operation.requestBody.content['application/json'].schema.$ref).toMatch(
        /^#\/components\/schemas\//,
      )
    }
  })

  it('marks path parameters required and query parameters optional', () => {
    const operation = document.paths['/api/repairs/{id}'].get
    const id = operation.parameters.find((p: { name: string }) => p.name === 'id')
    expect(id).toMatchObject({ in: 'path', required: true })

    const list = document.paths['/api/repairs'].get
    const page = list.parameters.find((p: { name: string }) => p.name === 'page')
    // `page` has a default, so a client need not send it.
    expect(page).toMatchObject({ in: 'query', required: false })
    expect(page.schema.default).toBe(1)
  })

  it('exposes the workflow enumerations as shared components', () => {
    const schemas = document.components.schemas
    expect(schemas.RepairStatus.enum).toEqual([
      'Submitted',
      'Assigned',
      'In Progress',
      'Awaiting Parts',
      'Completed',
      'Verified',
    ])
    expect(schemas.Priority.enum).toEqual(['Urgent', 'High', 'Medium', 'Low'])
    expect(schemas.Role.enum).toEqual(['admin', 'technician', 'staff'])
  })

  it('notes the required role in the description of a restricted operation', () => {
    const deleteRepair = document.paths['/api/repairs/{id}'].delete
    expect(deleteRepair.description).toContain('**Required role:** admin')
  })

  it('serialises to JSON, as a client generator would need', () => {
    const json = JSON.stringify(document)
    expect(json.length).toBeGreaterThan(5000)
    expect(() => JSON.parse(json)).not.toThrow()
  })
})

describe('the documentation endpoints', () => {
  it('serves the document at /api/docs/openapi.json without a token', async () => {
    const response = await h.request.get('/api/docs/openapi.json')

    expect(response.status).toBe(200)
    expect(response.body.openapi).toBe('3.1.0')
    expect(Object.keys(response.body.paths).length).toBeGreaterThan(15)
  })

  it('serves the Swagger UI at /api/docs', async () => {
    const response = await h.request.get('/api/docs/')

    expect(response.status).toBe(200)
    expect(response.text).toContain('swagger-ui')
  })

  it('sends a Content Security Policy that allows the UI its inline scripts', async () => {
    const response = await h.request.get('/api/docs/')

    expect(response.headers['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'")
  })

  it('still sends a strict script policy for the API itself', async () => {
    const response = await h.request.get('/api/health')

    const policy = response.headers['content-security-policy']
    expect(policy).toBeDefined()
    // The relaxation granted to the docs page is scripts; helmet's default
    // policy allows inline *styles* everywhere, which is not what matters here.
    expect(policy).toContain("script-src 'self'")
    expect(policy).not.toContain("script-src 'self' 'unsafe-inline'")
  })

  it('describes the live document identically to the generated one', async () => {
    const served = await h.request.get('/api/docs/openapi.json')
    const built = buildOpenApiDocument(allRoutes({} as never))

    expect(served.body).toEqual(JSON.parse(JSON.stringify(built)))
  })
})

describe('the root endpoint', () => {
  it('points a curious visitor at the documentation', async () => {
    const response = await h.request.get('/')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      name: 'CampusFix API',
      documentation: '/api/docs',
    })
  })
})

describe('the error contract', () => {
  it('uses one shape for every failure', async () => {
    const cases = [
      h.request.get('/api/repairs'), // 401
      h.request.get('/api/nope').set(...authHeader(ADMIN)), // 404
      h.request.get('/api/repairs?limit=9999').set(...authHeader(ADMIN)), // 422
    ]

    for (const pending of cases) {
      const response = await pending
      expect(response.body).toHaveProperty('error.code')
      expect(response.body).toHaveProperty('error.message')
      expect(typeof response.body.error.code).toBe('string')
      expect(Object.keys(response.body)).toEqual(['error'])
    }
  })

  it('reports malformed JSON as a bad request rather than a server error', async () => {
    const response = await h.request
      .post('/api/repairs')
      .set(...authHeader(ADMIN))
      .set('Content-Type', 'application/json')
      .send('{"title": "unterminated')

    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('BAD_REQUEST')
    expect(response.body.error.message).toContain('valid JSON')
  })
})
