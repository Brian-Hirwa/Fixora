import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  ADMIN,
  ASSET_CHILLER,
  ASSET_PROJECTOR,
  MISSING_ID,
  REPAIR_DESKS,
  REPAIR_FAN,
  REPAIR_FUME_HOOD,
  REPAIR_GATE,
  REPAIR_LIGHTING,
  REPAIR_PROJECTOR,
  STAFF_SARAH,
  TECH_ALEX,
  TECH_KIM,
  TECH_SANTOS,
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

/** Reports a fault as staff and returns the created repair, which starts Submitted. */
async function reportFault(overrides: Record<string, unknown> = {}) {
  const response = await h.request
    .post('/api/repairs')
    .set(...authHeader(STAFF_SARAH))
    .send({
      title: 'Projector in the lecture theatre will not power on',
      description: 'No lamp, no fan, no standby light. Checked the wall socket with another device.',
      building: 'Block C',
      room: 'Lecture Theatre 1',
      category: 'IT / AV',
      priority: 'High',
      ...overrides,
    })

  expect(response.status).toBe(201)
  return response.body
}

function setStatus(repairId: string, actor: string, status: string, note?: string) {
  return h.request
    .post(`/api/repairs/${repairId}/status`)
    .set(...authHeader(actor))
    .send(note === undefined ? { status } : { status, note })
}

describe('the status machine', () => {
  it('walks a repair all the way through its lifecycle', async () => {
    const repair = await reportFault()
    expect(repair.status).toBe('Submitted')

    const assigned = await h.request
      .post(`/api/repairs/${repair.id}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_ALEX })
    expect(assigned.status).toBe(200)
    expect(assigned.body.status).toBe('Assigned')

    expect((await setStatus(repair.id, TECH_ALEX, 'In Progress')).body.status).toBe('In Progress')
    expect((await setStatus(repair.id, TECH_ALEX, 'Awaiting Parts')).body.status).toBe('Awaiting Parts')
    expect((await setStatus(repair.id, TECH_ALEX, 'In Progress')).body.status).toBe('In Progress')
    expect((await setStatus(repair.id, TECH_ALEX, 'Completed')).body.status).toBe('Completed')

    const verified = await setStatus(repair.id, ADMIN, 'Verified')
    expect(verified.status).toBe(200)
    expect(verified.body.status).toBe('Verified')
  })

  it.each([
    ['Submitted', 'In Progress'],
    ['Submitted', 'Completed'],
    ['Submitted', 'Verified'],
  ])('refuses %s -> %s', async (_from, to) => {
    const repair = await reportFault()

    const response = await setStatus(repair.id, ADMIN, to)

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('INVALID_TRANSITION')
    expect(response.body.error.details.allowed).toEqual(['Assigned'])
  })

  it('refuses In Progress -> Verified, so work cannot skip completion', async () => {
    const response = await setStatus(REPAIR_PROJECTOR, ADMIN, 'Verified')

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('INVALID_TRANSITION')
    expect(response.body.error.details).toMatchObject({
      from: 'In Progress',
      to: 'Verified',
      allowed: ['Awaiting Parts', 'Completed'],
    })
  })

  it('refuses Completed -> In Progress, so finished work cannot quietly reopen', async () => {
    const response = await setStatus(REPAIR_FAN, ADMIN, 'In Progress')

    expect(response.status).toBe(409)
    expect(response.body.error.details.allowed).toEqual(['Verified'])
  })

  it('treats Verified as final', async () => {
    const response = await setStatus(REPAIR_GATE, ADMIN, 'In Progress')

    expect(response.status).toBe(409)
    expect(response.body.error.details.allowed).toEqual([])
    expect(response.body.error.message).toContain('this status is final')
  })

  it('refuses a move to the status it is already in', async () => {
    const response = await setStatus(REPAIR_PROJECTOR, ADMIN, 'In Progress')

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('already In Progress')
  })

  it('refuses to mark a repair Assigned while nobody is on it', async () => {
    const repair = await reportFault()

    const response = await setStatus(repair.id, ADMIN, 'Assigned')

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('CONFLICT')
    expect(response.body.error.message).toContain('Assign a technician instead')
  })

  it('rejects a status that is not part of the workflow at all', async () => {
    const response = await setStatus(REPAIR_PROJECTOR, ADMIN, 'Fixed Probably')

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_FAILED')
    expect(response.body.error.details.fieldErrors.status).toBeDefined()
  })
})

describe('who may move a repair', () => {
  it('lets the assigned technician advance their own job', async () => {
    const response = await setStatus(REPAIR_LIGHTING, TECH_ALEX, 'In Progress')
    expect(response.status).toBe(200)
  })

  it('stops a technician touching a job that is not theirs', async () => {
    // REPAIR_LIGHTING is Alex's.
    const response = await setStatus(REPAIR_LIGHTING, TECH_KIM, 'In Progress')

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('not assigned to you')
  })

  it('stops staff driving the workflow', async () => {
    const response = await setStatus(REPAIR_LIGHTING, STAFF_SARAH, 'In Progress')

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('Staff accounts report faults')
  })

  it('stops a technician signing off their own work', async () => {
    // REPAIR_FAN is Completed and assigned to Alex - the one case where the
    // transition is legal but the actor is not allowed to make it.
    const response = await setStatus(REPAIR_FAN, TECH_ALEX, 'Verified')

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('Only an administrator can verify')
  })

  it('lets an administrator verify completed work', async () => {
    const response = await setStatus(REPAIR_FAN, ADMIN, 'Verified')
    expect(response.status).toBe(200)
    expect(response.body.status).toBe('Verified')
  })
})

describe('side effects of a status change', () => {
  it('returns the asset to Operational and stamps the service date when work closes', async () => {
    const before = await h.request.get(`/api/assets/${ASSET_PROJECTOR}`).set(...authHeader(ADMIN))
    expect(before.body.status).toBe('Needs Repair')

    await setStatus(REPAIR_PROJECTOR, TECH_ALEX, 'Completed')

    const after = await h.request.get(`/api/assets/${ASSET_PROJECTOR}`).set(...authHeader(ADMIN))
    expect(after.body.status).toBe('Operational')
    expect(after.body.lastServiced).toBe(new Date().toISOString().slice(0, 10))
  })

  it('leaves the asset alone while another fault against it is still open', async () => {
    // A second fault on the same projector. Fixing one of two problems does not
    // make the equipment operational.
    await reportFault({ assetId: ASSET_PROJECTOR, title: 'Projector also makes a grinding noise' })

    await setStatus(REPAIR_PROJECTOR, TECH_ALEX, 'Completed')

    const asset = await h.request.get(`/api/assets/${ASSET_PROJECTOR}`).set(...authHeader(ADMIN))
    expect(asset.body.status).toBe('Needs Repair')
    expect(asset.body.openRepairCount).toBe(1)
  })

  it('records every status change on the activity trail, newest first', async () => {
    await setStatus(REPAIR_DESKS, TECH_SANTOS, 'In Progress', 'Brackets arrived this morning.')

    const trail = await h.request
      .get(`/api/repairs/${REPAIR_DESKS}/activities`)
      .set(...authHeader(ADMIN))

    expect(trail.status).toBe(200)
    expect(trail.body[0]).toMatchObject({
      action: 'Status updated to In Progress',
      note: 'Brackets arrived this morning.',
      actorId: TECH_SANTOS,
      actorName: 'Maria Santos',
    })
  })
})

describe('assignment', () => {
  it('moves a submitted repair to Assigned and records both facts', async () => {
    const repair = await reportFault()

    const response = await h.request
      .post(`/api/repairs/${repair.id}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_KIM, note: 'HVAC background is the closest fit.' })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      status: 'Assigned',
      assignedTechnicianId: TECH_KIM,
      assignedTechnicianName: 'David Kim',
    })

    const actions = response.body.activities.map((a: { action: string }) => a.action)
    expect(actions).toContain('Status updated to Assigned')
    expect(actions.some((action: string) => action.startsWith('Assigned to David Kim'))).toBe(true)
  })

  it('reassigns an in-flight repair without changing its status', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_KIM })

    expect(response.status).toBe(200)
    expect(response.body.status).toBe('In Progress')
    expect(response.body.assignedTechnicianId).toBe(TECH_KIM)
    expect(response.body.activities[0].action).toContain('Reassigned to David Kim')
  })

  it('refuses to assign a repair that is already finished', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_GATE}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_KIM })

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('no work left to assign')
  })

  it('404s on a technician who does not exist', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_LIGHTING}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: MISSING_ID })

    expect(response.status).toBe(404)
    expect(response.body.error.message).toContain('Technician')
  })

  it('refuses to assign a profile that is not a technician', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_LIGHTING}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: STAFF_SARAH })

    expect(response.status).toBe(404)
  })

  it('is closed to technicians and staff', async () => {
    for (const actor of [TECH_ALEX, STAFF_SARAH]) {
      const response = await h.request
        .post(`/api/repairs/${REPAIR_LIGHTING}/assign`)
        .set(...authHeader(actor))
        .send({ technicianId: TECH_KIM })

      expect(response.status).toBe(403)
    }
  })

  it('returns a repair to the unassigned queue as Submitted', async () => {
    const response = await h.request
      .delete(`/api/repairs/${REPAIR_LIGHTING}/assign`)
      .set(...authHeader(ADMIN))

    expect(response.status).toBe(200)
    expect(response.body.assignedTechnicianId).toBeNull()
    // "Assigned" with nobody on it would be a state the board shows as a lie.
    expect(response.body.status).toBe('Submitted')
  })

  it('refuses to unassign a repair nobody is on', async () => {
    const repair = await reportFault()

    const response = await h.request
      .delete(`/api/repairs/${repair.id}/assign`)
      .set(...authHeader(ADMIN))

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('nobody assigned')
  })
})

describe('reporting a fault', () => {
  it('flags a referenced asset as needing repair', async () => {
    const before = await h.request.get(`/api/assets/${ASSET_CHILLER}`).set(...authHeader(ADMIN))
    expect(before.body.status).toBe('Operational')

    await reportFault({ assetId: ASSET_CHILLER, category: 'HVAC' })

    const after = await h.request.get(`/api/assets/${ASSET_CHILLER}`).set(...authHeader(ADMIN))
    expect(after.body.status).toBe('Needs Repair')
  })

  it('opens the activity trail with the report itself', async () => {
    const repair = await reportFault({ priority: 'Urgent' })

    expect(repair.activities).toHaveLength(1)
    expect(repair.activities[0]).toMatchObject({
      action: 'Fault reported (Urgent priority)',
      actorId: STAFF_SARAH,
    })
  })

  it('issues sequential ticket numbers continuing from the seeded data', async () => {
    const first = await reportFault()
    const second = await reportFault()

    expect(first.ticketNumber).toBe('REP-000143')
    expect(second.ticketNumber).toBe('REP-000144')
  })

  it('404s on an asset that does not exist, and creates nothing', async () => {
    const before = await h.request.get('/api/repairs').set(...authHeader(ADMIN))

    const response = await h.request
      .post('/api/repairs')
      .set(...authHeader(STAFF_SARAH))
      .send({
        title: 'A fault against an asset that is not in the register',
        description: 'This request should be refused before anything is written.',
        assetId: MISSING_ID,
        building: 'Block A',
        room: 'Room 1',
        category: 'Electrical',
      })

    expect(response.status).toBe(404)

    const after = await h.request.get('/api/repairs').set(...authHeader(ADMIN))
    expect(after.body.meta.total).toBe(before.body.meta.total)
  })

  it('lets an administrator file a report on behalf of someone else', async () => {
    const response = await h.request
      .post('/api/repairs')
      .set(...authHeader(ADMIN))
      .send({
        title: 'Phoned in: radiator cold in the staff room',
        description: 'Reported by telephone to the front desk this morning.',
        building: 'Admin Building',
        room: 'Staff Room',
        category: 'HVAC',
        reportedById: STAFF_SARAH,
      })

    expect(response.status).toBe(201)
    expect(response.body.reportedById).toBe(STAFF_SARAH)
    expect(response.body.reportedBy).toBe('Sarah Jenkins')
    expect(response.body.activities[0].note).toContain('on behalf of')
  })

  it('stops staff filing a report in someone else name', async () => {
    const response = await h.request
      .post('/api/repairs')
      .set(...authHeader(STAFF_SARAH))
      .send({
        title: 'Attempting to report this as another person',
        description: 'The reportedById override is restricted to administrators.',
        building: 'Block A',
        room: 'Room 1',
        category: 'Electrical',
        reportedById: STAFF_MARK_ID,
      })

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('Only an administrator')
  })
})

const STAFF_MARK_ID = 'c0000000-0000-4000-8000-000000000002'

describe('editing a repair', () => {
  it('lets the reporter correct their own ticket while it is still Submitted', async () => {
    const repair = await reportFault()

    const response = await h.request
      .patch(`/api/repairs/${repair.id}`)
      .set(...authHeader(STAFF_SARAH))
      .send({ room: 'Lecture Theatre 2', priority: 'Urgent' })

    expect(response.status).toBe(200)
    expect(response.body.room).toBe('Lecture Theatre 2')
    expect(response.body.priority).toBe('Urgent')
    expect(response.body.location).toBe('Block C · Lecture Theatre 2')
    expect(response.body.activities[0].note).toContain('room')
  })

  it('freezes the details once a technician has been dispatched', async () => {
    const repair = await reportFault()
    await h.request
      .post(`/api/repairs/${repair.id}/assign`)
      .set(...authHeader(ADMIN))
      .send({ technicianId: TECH_ALEX })

    const response = await h.request
      .patch(`/api/repairs/${repair.id}`)
      .set(...authHeader(STAFF_SARAH))
      .send({ room: 'Somewhere else entirely' })

    expect(response.status).toBe(403)
    expect(response.body.error.message).toContain('already been picked up')
  })

  it('stops one member of staff editing another one ticket', async () => {
    const response = await h.request
      .patch(`/api/repairs/${REPAIR_DESKS}`)
      .set(...authHeader(STAFF_SARAH))
      .send({ title: 'Editing a ticket reported by the librarian' })

    expect(response.status).toBe(403)
  })

  it('lets an administrator edit at any point', async () => {
    const response = await h.request
      .patch(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
      .send({ estimatedHours: 6 })

    expect(response.status).toBe(200)
    expect(response.body.estimatedHours).toBe(6)
  })

  it('requires at least one field', async () => {
    const response = await h.request
      .patch(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
      .send({})

    expect(response.status).toBe(422)
    expect(response.body.error.message).toContain('not valid')
  })

  it('leaves fields the patch did not mention exactly as they were', async () => {
    // The create schema defaults priority to Medium. A patch body derived from
    // it with `.partial()` keeps that default, which would quietly downgrade
    // this Urgent repair on an edit that never mentioned priority.
    const before = await h.request
      .get(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
    expect(before.body.priority).toBe('Urgent')

    const response = await h.request
      .patch(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
      .send({ room: 'Room 205' })

    expect(response.status).toBe(200)
    expect(response.body.room).toBe('Room 205')
    expect(response.body.priority).toBe('Urgent')
    expect(response.body.category).toBe(before.body.category)
    expect(response.body.title).toBe(before.body.title)
  })
})

describe('deleting a repair', () => {
  it('is restricted to administrators', async () => {
    const response = await h.request
      .delete(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(TECH_ALEX))

    expect(response.status).toBe(403)
  })

  it('removes the repair and its activity trail', async () => {
    const response = await h.request
      .delete(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
    expect(response.status).toBe(204)

    const gone = await h.request.get(`/api/repairs/${REPAIR_PROJECTOR}`).set(...authHeader(ADMIN))
    expect(gone.status).toBe(404)

    const { rows } = await h.db.query<{ total: number }>(
      'select count(*)::int as total from repair_activities where repair_id = $1',
      [REPAIR_PROJECTOR],
    )
    expect(rows[0]?.total).toBe(0)
  })

  it('404s on a repair that is not there', async () => {
    const response = await h.request.delete(`/api/repairs/${MISSING_ID}`).set(...authHeader(ADMIN))
    expect(response.status).toBe(404)
  })
})

describe('notes on the activity trail', () => {
  it('lets the assigned technician add one', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/activities`)
      .set(...authHeader(TECH_ALEX))
      .send({ action: 'Replaced the lamp module', note: 'Old lamp had 4,100 hours on it.' })

    expect(response.status).toBe(201)
    expect(response.body).toMatchObject({
      action: 'Replaced the lamp module',
      actorId: TECH_ALEX,
      actorName: 'Alex Rivera',
    })
  })

  it('stops a technician writing on someone else job', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/activities`)
      .set(...authHeader(TECH_KIM))
      .send({ action: 'Had a look at this one' })

    expect(response.status).toBe(403)
  })

  it('refuses to amend the record of a verified repair', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_GATE}/activities`)
      .set(...authHeader(ADMIN))
      .send({ action: 'Adding a note after the fact' })

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('record is final')
  })
})
