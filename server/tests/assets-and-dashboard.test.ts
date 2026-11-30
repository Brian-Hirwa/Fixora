import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  ADMIN,
  ASSET_FAN,
  ASSET_GENERATOR,
  ASSET_PROJECTOR,
  MISSING_ID,
  REPAIR_PROJECTOR,
  STAFF_SARAH,
  TECH_ALEX,
  TECH_KIM,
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

beforeEach(async () => {
  await h.reset()
})

describe('the asset register', () => {
  it('lists assets with their outstanding repair count', async () => {
    const response = await h.request.get('/api/assets').set(...authHeader(STAFF_SARAH))

    expect(response.status).toBe(200)
    expect(response.body.meta.total).toBe(8)

    const projector = response.body.data.find(
      (a: { id: string }) => a.id === ASSET_PROJECTOR,
    )
    expect(projector).toMatchObject({
      assetTag: 'AST-AV-2024-001',
      status: 'Needs Repair',
      openRepairCount: 1,
      location: 'Block B · Room 204',
    })

    const generator = response.body.data.find((a: { id: string }) => a.id === ASSET_GENERATOR)
    expect(generator.openRepairCount).toBe(0)
  })

  it('filters and searches', async () => {
    const byStatus = await h.request
      .get('/api/assets?status=Operational')
      .set(...authHeader(ADMIN))
    expect(byStatus.body.meta.total).toBe(3)

    const byCategory = await h.request
      .get('/api/assets?category=HVAC')
      .set(...authHeader(ADMIN))
    expect(byCategory.body.meta.total).toBe(2)

    const bySearch = await h.request
      .get('/api/assets?q=cummins')
      .set(...authHeader(ADMIN))
    expect(bySearch.body.meta.total).toBe(1)

    const bySerial = await h.request
      .get('/api/assets?q=TF-FH30')
      .set(...authHeader(ADMIN))
    expect(bySerial.body.meta.total).toBe(1)
  })

  it('generates an asset tag in the house style when none is supplied', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(ADMIN))
      .send({
        name: 'Interactive whiteboard',
        category: 'IT / AV',
        building: 'Block D',
        room: 'Room 12',
      })

    expect(response.status).toBe(201)
    expect(response.body.assetTag).toMatch(/^AST-IT-\d{4}-\d{3}$/)
    expect(response.body.status).toBe('Operational')
    expect(response.body.openRepairCount).toBe(0)
  })

  it('refuses a duplicate asset tag with a conflict', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(ADMIN))
      .send({
        assetTag: 'AST-AV-2024-001',
        name: 'Another projector',
        category: 'IT / AV',
        building: 'Block B',
        room: 'Room 205',
      })

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('asset tag already exists')
  })

  it('validates the dates it is given', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(ADMIN))
      .send({
        name: 'Bench grinder',
        category: 'Structural',
        building: 'Workshop',
        room: 'Bay 2',
        purchaseDate: '15/03/2024',
      })

    expect(response.status).toBe(422)
    expect(response.body.error.details.fieldErrors.purchaseDate).toBeDefined()
  })

  it('does not let a patch reset the status it did not mention', async () => {
    const response = await h.request
      .patch(`/api/assets/${ASSET_PROJECTOR}`)
      .set(...authHeader(ADMIN))
      .send({ room: 'Room 206' })

    expect(response.status).toBe(200)
    expect(response.body.room).toBe('Room 206')
    // The create schema defaults status to Operational; a patch must not
    // silently declare a broken projector fixed.
    expect(response.body.status).toBe('Needs Repair')
  })

  it('keeps dates as calendar dates, with no timezone drift', async () => {
    const response = await h.request.get(`/api/assets/${ASSET_PROJECTOR}`).set(...authHeader(ADMIN))

    expect(response.body.purchaseDate).toBe('2024-03-15')
    expect(response.body.warrantyExpiry).toBe('2027-03-15')
  })
})

describe('changing an asset condition directly', () => {
  it('notes the change on every repair still open against the asset', async () => {
    const response = await h.request
      .post(`/api/assets/${ASSET_PROJECTOR}/status`)
      .set(...authHeader(ADMIN))
      .send({ status: 'Decommissioned', note: 'Beyond economical repair; replacement ordered.' })

    expect(response.status).toBe(200)
    expect(response.body.status).toBe('Decommissioned')

    // The technician holding that ticket needs to know the asset went away
    // underneath them.
    const repair = await h.request
      .get(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
    expect(repair.body.activities[0]).toMatchObject({
      action: 'Linked asset marked Decommissioned',
      note: 'Beyond economical repair; replacement ordered.',
    })
  })

  it('lets a technician flag something they noticed', async () => {
    const response = await h.request
      .post(`/api/assets/${ASSET_GENERATOR}/status`)
      .set(...authHeader(TECH_KIM))
      .send({ status: 'Needs Repair' })

    expect(response.status).toBe(200)
  })

  it('is closed to staff', async () => {
    const response = await h.request
      .post(`/api/assets/${ASSET_GENERATOR}/status`)
      .set(...authHeader(STAFF_SARAH))
      .send({ status: 'Needs Repair' })

    expect(response.status).toBe(403)
  })

  it('refuses a change to the condition it is already in', async () => {
    const response = await h.request
      .post(`/api/assets/${ASSET_FAN}/status`)
      .set(...authHeader(ADMIN))
      .send({ status: 'Operational' })

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('already marked Operational')
  })

  it('leaves a decommissioned asset alone when a new fault is reported against it', async () => {
    await h.request
      .post(`/api/assets/${ASSET_GENERATOR}/status`)
      .set(...authHeader(ADMIN))
      .send({ status: 'Decommissioned' })

    const repair = await h.request
      .post('/api/repairs')
      .set(...authHeader(STAFF_SARAH))
      .send({
        title: 'Generator will not start on test',
        description: 'Monthly load test failed; no crank, no alarm on the panel.',
        assetId: ASSET_GENERATOR,
        building: 'Utility Shed',
        room: 'Generator Bay',
        category: 'Electrical',
      })
    expect(repair.status).toBe(201)

    // Quietly reviving it to "Needs Repair" would misrepresent the register.
    const asset = await h.request.get(`/api/assets/${ASSET_GENERATOR}`).set(...authHeader(ADMIN))
    expect(asset.body.status).toBe('Decommissioned')
  })

  it('404s on an asset that does not exist', async () => {
    const response = await h.request
      .post(`/api/assets/${MISSING_ID}/status`)
      .set(...authHeader(ADMIN))
      .send({ status: 'Needs Repair' })

    expect(response.status).toBe(404)
  })
})

describe('deleting an asset', () => {
  it('keeps the history of repairs that referenced it', async () => {
    const response = await h.request
      .delete(`/api/assets/${ASSET_PROJECTOR}`)
      .set(...authHeader(ADMIN))
    expect(response.status).toBe(204)

    const repair = await h.request
      .get(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))

    expect(repair.status).toBe(200)
    expect(repair.body.assetId).toBeNull()
    expect(repair.body.activities.length).toBeGreaterThan(0)
  })
})

describe('technicians', () => {
  it('counts workload from the repairs table rather than a stored figure', async () => {
    const response = await h.request.get('/api/technicians').set(...authHeader(ADMIN))

    expect(response.body.meta.total).toBe(4)

    const alex = response.body.data.find((t: { id: string }) => t.id === TECH_ALEX)
    expect(alex).toMatchObject({
      name: 'Alex Rivera',
      specialty: 'Electrical & AV Systems',
      dutyStatus: 'On Duty',
      activeJobsCount: 2,
      completedJobsTotal: 1,
    })
  })

  it('moves a repair between the two counts as its status changes', async () => {
    await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/status`)
      .set(...authHeader(TECH_ALEX))
      .send({ status: 'Completed' })

    const response = await h.request.get(`/api/technicians/${TECH_ALEX}`).set(...authHeader(ADMIN))

    expect(response.body.activeJobsCount).toBe(1)
    expect(response.body.completedJobsTotal).toBe(2)
  })

  it('lets a technician set their own duty status', async () => {
    const response = await h.request
      .patch(`/api/technicians/${TECH_ALEX}`)
      .set(...authHeader(TECH_ALEX))
      .send({ dutyStatus: 'Off Duty' })

    expect(response.status).toBe(200)
    expect(response.body.dutyStatus).toBe('Off Duty')
  })

  it('stops one technician editing another record', async () => {
    const response = await h.request
      .patch(`/api/technicians/${TECH_ALEX}`)
      .set(...authHeader(TECH_KIM))
      .send({ dutyStatus: 'Off Duty' })

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('only update your own')
  })

  it('lets an administrator edit anyone', async () => {
    const response = await h.request
      .patch(`/api/technicians/${TECH_ALEX}`)
      .set(...authHeader(ADMIN))
      .send({ specialty: 'Electrical, AV & Network Cabling', phone: '+1 (555) 234-0000' })

    expect(response.status).toBe(200)
    expect(response.body.specialty).toBe('Electrical, AV & Network Cabling')
  })

  it('404s on a profile that is not a technician', async () => {
    const response = await h.request.get(`/api/technicians/${ADMIN}`).set(...authHeader(ADMIN))
    expect(response.status).toBe(404)
  })

  it('filters by duty status', async () => {
    const response = await h.request
      .get('/api/technicians?dutyStatus=On Duty')
      .set(...authHeader(ADMIN))
    expect(response.body.meta.total).toBe(2)
  })
})

describe('GET /api/dashboard/stats', () => {
  it('answers every dashboard figure in one request', async () => {
    const response = await h.request.get('/api/dashboard/stats').set(...authHeader(ADMIN))

    expect(response.status).toBe(200)
    expect(response.body.repairs).toMatchObject({
      total: 7,
      open: 5,
      byStatus: {
        Submitted: 0,
        Assigned: 1,
        'In Progress': 3,
        'Awaiting Parts': 1,
        Completed: 1,
        Verified: 1,
      },
      byPriority: { Urgent: 2, High: 2, Medium: 2, Low: 1 },
    })

    expect(response.body.assets).toMatchObject({
      total: 8,
      needingAttention: 5,
      byStatus: {
        Operational: 3,
        'Needs Repair': 3,
        'In Maintenance': 2,
        Decommissioned: 0,
      },
    })

    expect(response.body.inventory).toMatchObject({
      totalItems: 7,
      lowStockCount: 5,
      outOfStockCount: 0,
    })

    expect(response.body.technicians).toMatchObject({
      total: 4,
      onDuty: 2,
      unassignedOpenRepairs: 0,
    })
  })

  it('includes every member of each enumeration, zeros and all', async () => {
    // A missing key would leave a client guessing whether it means none or
    // means the server does not know.
    const response = await h.request.get('/api/dashboard/stats').set(...authHeader(ADMIN))

    expect(Object.keys(response.body.repairs.byStatus).sort()).toEqual(
      ['Assigned', 'Awaiting Parts', 'Completed', 'In Progress', 'Submitted', 'Verified'].sort(),
    )
    expect(Object.keys(response.body.repairs.openByCategory)).toHaveLength(6)
    expect(response.body.repairs.openByCategory.Structural).toBe(0)
  })

  it('values the stock on hand', async () => {
    const response = await h.request.get('/api/dashboard/stats').set(...authHeader(ADMIN))

    // 14x6.50 + 3x14.20 + 2x18.00 + 4x38.50 + 16x12.00 + 45x8.75 + 1x22.50
    //  =  91.00 +  42.60 + 36.00 + 154.00 + 192.00 + 393.75 + 22.50
    expect(response.body.inventory.stockValue).toBeCloseTo(931.85, 2)
  })

  it('reports no average completion time when nothing has been completed', async () => {
    await h.db.query("delete from repairs where status in ('Completed', 'Verified')")

    const response = await h.request.get('/api/dashboard/stats').set(...authHeader(ADMIN))
    expect(response.body.repairs.averageHoursToComplete).toBeNull()
  })

  it('counts urgent work that has been open more than a day', async () => {
    const response = await h.request.get('/api/dashboard/stats').set(...authHeader(ADMIN))

    // Both seeded urgent repairs were reported well over 24 hours ago.
    expect(response.body.repairs.overdueUrgent).toBe(2)
  })

  it('is readable by every signed-in role', async () => {
    for (const actor of [ADMIN, TECH_ALEX, STAFF_SARAH]) {
      const response = await h.request.get('/api/dashboard/stats').set(...authHeader(actor))
      expect(response.status).toBe(200)
    }
  })
})

describe('GET /api/me and PATCH /api/me', () => {
  it('lets a user update their own display details but not their role', async () => {
    const response = await h.request
      .patch('/api/me')
      .set(...authHeader(STAFF_SARAH))
      .send({ roleTitle: 'Acting Head of Science', department: 'Science Faculty', role: 'admin' })

    expect(response.status).toBe(200)
    expect(response.body.roleTitle).toBe('Acting Head of Science')
    // `role` is not part of the schema, so it is stripped rather than applied.
    expect(response.body.role).toBe('staff')
  })
})
