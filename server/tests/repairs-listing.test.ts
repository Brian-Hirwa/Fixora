import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  ADMIN,
  ASSET_PROJECTOR,
  STAFF_SARAH,
  TECH_ALEX,
  authHeader,
  createHarness,
  type Harness,
} from './helpers/harness.js'

let h: Harness

beforeAll(async () => {
  h = await createHarness()
}, 120_000)

afterAll(async () => {
  await h?.close()
})

/** These tests only read, so the seeded dataset is not reset between them. */
function list(query = '') {
  return h.request.get(`/api/repairs${query}`).set(...authHeader(ADMIN))
}

describe('the list envelope', () => {
  it('returns data alongside pagination metadata', async () => {
    const response = await list()

    expect(response.status).toBe(200)
    expect(response.body.meta).toEqual({ page: 1, limit: 20, total: 7, totalPages: 1 })
    expect(response.body.data).toHaveLength(7)
  })

  it('paginates', async () => {
    const first = await list('?limit=3&page=1')
    const second = await list('?limit=3&page=2')
    const third = await list('?limit=3&page=3')

    expect(first.body.data).toHaveLength(3)
    expect(second.body.data).toHaveLength(3)
    expect(third.body.data).toHaveLength(1)
    expect(first.body.meta).toMatchObject({ page: 1, limit: 3, total: 7, totalPages: 3 })

    // No overlap between pages.
    const ids = new Set([
      ...first.body.data.map((r: { id: string }) => r.id),
      ...second.body.data.map((r: { id: string }) => r.id),
      ...third.body.data.map((r: { id: string }) => r.id),
    ])
    expect(ids.size).toBe(7)
  })

  it('caps limit at 100 rather than honouring an unbounded page size', async () => {
    const response = await list('?limit=5000')

    expect(response.status).toBe(422)
    expect(response.body.error.details.fieldErrors.limit).toBeDefined()
  })

  it('reports zero pages for a filter that matches nothing', async () => {
    const response = await list('?q=nothing-here-matches-this')

    expect(response.body.data).toEqual([])
    expect(response.body.meta).toMatchObject({ total: 0, totalPages: 0 })
  })

  it('rejects a page number below one', async () => {
    const response = await list('?page=0')
    expect(response.status).toBe(422)
  })
})

describe('filtering', () => {
  it('filters by status', async () => {
    const response = await list('?status=In Progress')

    expect(response.body.meta.total).toBe(3)
    for (const repair of response.body.data) expect(repair.status).toBe('In Progress')
  })

  it('filters by priority', async () => {
    const response = await list('?priority=Urgent')
    expect(response.body.meta.total).toBe(2)
  })

  it('filters by category', async () => {
    const response = await list('?category=Plumbing')
    expect(response.body.meta.total).toBe(1)
    expect(response.body.data[0].category).toBe('Plumbing')
  })

  it('filters to a technician workload', async () => {
    const response = await list(`?assignedTo=${TECH_ALEX}`)

    expect(response.body.meta.total).toBe(3)
    for (const repair of response.body.data) {
      expect(repair.assignedTechnicianId).toBe(TECH_ALEX)
    }
  })

  it('filters to the unassigned queue', async () => {
    // Everything in the seed is assigned, so this is empty until something is
    // released back to the queue.
    expect((await list('?assignedTo=unassigned')).body.meta.total).toBe(0)

    await h.request.delete(`/api/repairs/${'f0000000-0000-4000-8000-000000000002'}/assign`).set(...authHeader(ADMIN))

    const response = await list('?assignedTo=unassigned')
    expect(response.body.meta.total).toBe(1)
    expect(response.body.data[0].assignedTechnicianId).toBeNull()

    // Put it back, since this file shares one seeded dataset.
    await h.request
      .post(`/api/repairs/${'f0000000-0000-4000-8000-000000000002'}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_ALEX })
  })

  it('filters by reporter', async () => {
    const response = await list(`?reportedBy=${STAFF_SARAH}`)
    expect(response.body.meta.total).toBe(3)
  })

  it('filters by asset', async () => {
    const response = await list(`?assetId=${ASSET_PROJECTOR}`)
    expect(response.body.meta.total).toBe(1)
  })

  it('filters by building', async () => {
    const response = await list('?building=Science Complex')
    expect(response.body.meta.total).toBe(2)
  })

  it('filters to open work with the open shortcut', async () => {
    const open = await list('?open=true')
    const closed = await list('?open=false')

    expect(open.body.meta.total).toBe(5)
    expect(closed.body.meta.total).toBe(2)
    for (const repair of closed.body.data) {
      expect(['Completed', 'Verified']).toContain(repair.status)
    }
  })

  it('searches title, description, ticket number and location together', async () => {
    expect((await list('?q=projector')).body.meta.total).toBe(1)
    expect((await list('?q=REP-000140')).body.meta.total).toBe(1)
    expect((await list('?q=Lab 2')).body.meta.total).toBe(1)
    // Case-insensitive, and matches mid-word.
    expect((await list('?q=FUME')).body.meta.total).toBe(1)
  })

  it('combines filters', async () => {
    const response = await list(`?status=In Progress&assignedTo=${TECH_ALEX}`)
    expect(response.body.meta.total).toBe(1)
  })

  it('rejects a filter value outside the enumeration', async () => {
    const response = await list('?status=Nearly Done')

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_FAILED')
  })
})

describe('sorting', () => {
  it('returns newest first by default', async () => {
    const response = await list()
    const dates = response.body.data.map((r: { createdAt: string }) => r.createdAt)
    const sorted = [...dates].sort().reverse()
    expect(dates).toEqual(sorted)
  })

  it('sorts by priority in severity order, not alphabetically', async () => {
    const response = await list('?sort=priority&direction=desc')
    const priorities = response.body.data.map((r: { priority: string }) => r.priority)

    // Alphabetical order would start with High; severity order starts Urgent.
    expect(priorities[0]).toBe('Urgent')
    expect(priorities.at(-1)).toBe('Low')

    const rank = { Urgent: 4, High: 3, Medium: 2, Low: 1 } as Record<string, number>
    const ranks = priorities.map((p: string) => rank[p])
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a))
  })

  it('sorts by status in workflow order', async () => {
    const response = await list('?sort=status&direction=asc')
    const statuses = response.body.data.map((r: { status: string }) => r.status)

    expect(statuses[0]).toBe('Assigned')
    expect(statuses.at(-1)).toBe('Verified')
  })

  it('sorts by ticket number', async () => {
    const response = await list('?sort=ticketNumber&direction=asc')
    const tickets = response.body.data.map((r: { ticketNumber: string }) => r.ticketNumber)
    expect(tickets[0]).toBe('REP-000136')
  })

  it('rejects a sort field that is not offered', async () => {
    const response = await list('?sort=whatever')
    expect(response.status).toBe(422)
  })
})

describe('the repair payload', () => {
  it('carries the joined names a client needs to render a row', async () => {
    const response = await list('?q=REP-000142')
    const repair = response.body.data[0]

    expect(repair).toMatchObject({
      ticketNumber: 'REP-000142',
      assetName: 'Epson Pro Ceiling Projector 5000L',
      assetTag: 'AST-AV-2024-001',
      reportedBy: 'Sarah Jenkins',
      reporterEmail: 's.jenkins@campus.edu',
      assignedTechnicianName: 'Alex Rivera',
      location: 'Block B · Room 204',
    })
  })

  it('returns a repair with no asset as nulls rather than omitting the fields', async () => {
    const response = await list('?q=REP-000136')
    const repair = response.body.data[0]

    expect(repair.assetId).toBeNull()
    expect(repair.assetName).toBeNull()
    expect(repair.assetTag).toBeNull()
  })

  it('includes the activity trail and parts on the detail endpoint', async () => {
    const response = await h.request
      .get(`/api/repairs/${'f0000000-0000-4000-8000-000000000001'}`)
      .set(...authHeader(ADMIN))

    expect(response.body.activities).toHaveLength(3)
    expect(response.body.parts).toHaveLength(1)
    expect(response.body.parts[0]).toMatchObject({
      sku: 'SP-AV-012',
      quantity: 1,
      unit: 'pieces',
    })
  })

  it('400s on an id that is not a uuid, rather than looking it up', async () => {
    const response = await h.request.get('/api/repairs/not-a-uuid').set(...authHeader(ADMIN))

    expect(response.status).toBe(422)
    expect(response.body.error.details.source).toBe('path')
  })
})

describe('visibility', () => {
  it('shows the whole board to every signed-in role', async () => {
    // Shared visibility is deliberate: a teacher should be able to see that
    // the fault they reported is queued behind two urgent ones.
    for (const actor of [ADMIN, TECH_ALEX, STAFF_SARAH]) {
      const response = await h.request.get('/api/repairs').set(...authHeader(actor))
      expect(response.status).toBe(200)
      expect(response.body.meta.total).toBe(7)
    }
  })
})
