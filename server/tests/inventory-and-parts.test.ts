import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  ADMIN,
  ITEM_BALL_VALVE,
  ITEM_BRACKETS,
  ITEM_BREAKERS,
  ITEM_HDMI,
  ITEM_LED_TUBES,
  MISSING_ID,
  REPAIR_GATE,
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

function getItem(id: string) {
  return h.request.get(`/api/inventory/${id}`).set(...authHeader(ADMIN))
}

function adjust(id: string, actor: string, body: Record<string, unknown>) {
  return h.request
    .post(`/api/inventory/${id}/adjust`)
    .set(...authHeader(actor))
    .send(body)
}

describe('stock adjustments', () => {
  it('restocks on a positive delta', async () => {
    const response = await adjust(ITEM_LED_TUBES, ADMIN, { delta: 10, reason: 'Delivery received' })

    expect(response.status).toBe(200)
    expect(response.body.quantity).toBe(24)
    // 24 is above the threshold of 20, so it is no longer on the reorder list.
    expect(response.body.isLowStock).toBe(false)
  })

  it('consumes on a negative delta', async () => {
    const response = await adjust(ITEM_BREAKERS, TECH_ALEX, { delta: -4 })

    expect(response.status).toBe(200)
    expect(response.body.quantity).toBe(12)
  })

  it('refuses to take stock below zero, and reports what is available', async () => {
    const response = await adjust(ITEM_BALL_VALVE, TECH_ALEX, { delta: -5 })

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('INSUFFICIENT_STOCK')
    expect(response.body.error.details).toEqual({ available: 2, requested: 5 })
    expect(response.body.error.message).toContain('Only 2')
  })

  it('leaves the balance untouched when it refuses', async () => {
    await adjust(ITEM_BALL_VALVE, TECH_ALEX, { delta: -5 })

    expect((await getItem(ITEM_BALL_VALVE)).body.quantity).toBe(2)
  })

  it('allows an adjustment that lands exactly on zero', async () => {
    const response = await adjust(ITEM_BALL_VALVE, TECH_ALEX, { delta: -2 })

    expect(response.status).toBe(200)
    expect(response.body.quantity).toBe(0)
  })

  it('rejects a zero delta as a request that does nothing', async () => {
    const response = await adjust(ITEM_BREAKERS, ADMIN, { delta: 0 })

    expect(response.status).toBe(422)
    expect(response.body.error.details.fieldErrors.delta).toBeDefined()
  })

  it('rejects a fractional delta', async () => {
    const response = await adjust(ITEM_BREAKERS, ADMIN, { delta: 1.5 })
    expect(response.status).toBe(422)
  })

  it('is closed to staff', async () => {
    const response = await adjust(ITEM_BREAKERS, STAFF_SARAH, { delta: -1 })
    expect(response.status).toBe(403)
  })

  it('404s on an item that does not exist', async () => {
    const response = await adjust(MISSING_ID, ADMIN, { delta: 1 })
    expect(response.status).toBe(404)
  })

  it('adds up successive movements rather than overwriting them', async () => {
    // Deltas rather than absolute values are what make this safe: each request
    // says what changed, so two of them compose.
    await adjust(ITEM_BREAKERS, ADMIN, { delta: +5 })
    await adjust(ITEM_BREAKERS, TECH_ALEX, { delta: -3 })
    await adjust(ITEM_BREAKERS, TECH_KIM, { delta: -2 })

    expect((await getItem(ITEM_BREAKERS)).body.quantity).toBe(16)
  })
})

describe('low stock', () => {
  it('flags items at or below their reorder threshold', async () => {
    const response = await h.request
      .get('/api/inventory?lowStock=true')
      .set(...authHeader(ADMIN))

    expect(response.status).toBe(200)
    expect(response.body.meta.total).toBe(5)
    for (const item of response.body.data) {
      expect(item.isLowStock).toBe(true)
      expect(item.quantity).toBeLessThanOrEqual(item.minThreshold)
    }
  })

  it('can return the inverse', async () => {
    const response = await h.request
      .get('/api/inventory?lowStock=false')
      .set(...authHeader(ADMIN))

    expect(response.body.meta.total).toBe(2)
    for (const item of response.body.data) expect(item.isLowStock).toBe(false)
  })

  it('treats quantity equal to the threshold as low', async () => {
    // Threshold is the reorder point, so reaching it is the signal to reorder.
    await adjust(ITEM_BALL_VALVE, ADMIN, { delta: +3 }) // 2 -> 5, threshold 5

    const item = await getItem(ITEM_BALL_VALVE)
    expect(item.body.quantity).toBe(5)
    expect(item.body.isLowStock).toBe(true)
  })
})

describe('the inventory catalogue', () => {
  it('generates a SKU in the house style when none is given', async () => {
    const response = await h.request
      .post('/api/inventory')
      .set(...authHeader(ADMIN))
      .send({ name: 'Replacement door closer', category: 'Structural', quantity: 6, unit: 'units' })

    expect(response.status).toBe(201)
    expect(response.body.sku).toMatch(/^SP-STR-\d{3}$/)
  })

  it('refuses a duplicate SKU with a conflict, not a 500', async () => {
    const response = await h.request
      .post('/api/inventory')
      .set(...authHeader(ADMIN))
      .send({ sku: 'SP-ELE-001', name: 'Duplicate tube', category: 'Electrical' })

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('CONFLICT')
    expect(response.body.error.message).toContain('SKU already exists')
  })

  it('does not let a patch reset the fields it did not mention', async () => {
    const before = await getItem(ITEM_LED_TUBES)
    expect(before.body.minThreshold).toBe(20)
    expect(before.body.unitCost).toBe(6.5)

    const response = await h.request
      .patch(`/api/inventory/${ITEM_LED_TUBES}`)
      .set(...authHeader(ADMIN))
      .send({ shelfLocation: 'Shelf E-03' })

    expect(response.status).toBe(200)
    expect(response.body.shelfLocation).toBe('Shelf E-03')
    expect(response.body.minThreshold).toBe(20)
    expect(response.body.unitCost).toBe(6.5)
    expect(response.body.unit).toBe('tubes')
  })

  it('does not accept quantity through PATCH', async () => {
    // Stock moves by delta through /adjust. A patch that set an absolute
    // quantity would let two concurrent edits discard one another's movement,
    // so the field is simply not part of this schema.
    const response = await h.request
      .patch(`/api/inventory/${ITEM_LED_TUBES}`)
      .set(...authHeader(ADMIN))
      .send({ quantity: 999 })

    // The unknown key is stripped, leaving an empty patch.
    expect(response.status).toBe(422)
    expect((await getItem(ITEM_LED_TUBES)).body.quantity).toBe(14)
  })

  it('refuses to delete a part that a repair records having used', async () => {
    const response = await h.request
      .delete(`/api/inventory/${ITEM_HDMI}`)
      .set(...authHeader(ADMIN))

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('recorded against 1 repair')
    expect(response.body.error.details.repairsUsingItem).toBe(1)
  })

  it('deletes an unused part', async () => {
    const response = await h.request
      .delete(`/api/inventory/${ITEM_BRACKETS}`)
      .set(...authHeader(ADMIN))

    expect(response.status).toBe(204)
    expect((await getItem(ITEM_BRACKETS)).status).toBe(404)
  })

  it('searches by name, SKU and shelf', async () => {
    expect((await h.request.get('/api/inventory?q=HDMI').set(...authHeader(ADMIN))).body.meta.total).toBe(1)
    expect((await h.request.get('/api/inventory?q=SP-PLU').set(...authHeader(ADMIN))).body.meta.total).toBe(2)
    expect((await h.request.get('/api/inventory?q=Shelf E').set(...authHeader(ADMIN))).body.meta.total).toBe(1)
  })
})

describe('parts used on a repair', () => {
  it('deducts from stock and records the part, in one step', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_ALEX))
      .send({ inventoryItemId: ITEM_BREAKERS, quantity: 2 })

    expect(response.status).toBe(200)
    expect(response.body.parts).toHaveLength(2)
    expect((await getItem(ITEM_BREAKERS)).body.quantity).toBe(14)

    expect(response.body.activities[0].action).toContain('Used 2 units of Square-D')
    expect(response.body.activities[0].note).toContain('Stock remaining: 14')
  })

  it('refuses when there is not enough stock, and writes nothing', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_ALEX))
      .send({ inventoryItemId: ITEM_BALL_VALVE, quantity: 10 })

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('INSUFFICIENT_STOCK')

    // Neither the stock level nor the repair's record moved.
    expect((await getItem(ITEM_BALL_VALVE)).body.quantity).toBe(2)

    const repair = await h.request
      .get(`/api/repairs/${REPAIR_PROJECTOR}`)
      .set(...authHeader(ADMIN))
    expect(repair.body.parts).toHaveLength(1)
    expect(repair.body.activities).toHaveLength(3)
  })

  it('adds to the quantity when the same part is recorded twice', async () => {
    const first = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_ALEX))
      .send({ inventoryItemId: ITEM_HDMI, quantity: 1 })
    expect(first.status).toBe(200)

    const second = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_ALEX))
      .send({ inventoryItemId: ITEM_HDMI, quantity: 1 })

    expect(second.status).toBe(200)
    const hdmi = second.body.parts.find(
      (p: { inventoryItemId: string }) => p.inventoryItemId === ITEM_HDMI,
    )
    // One in the seed, plus the two recorded here.
    expect(hdmi.quantity).toBe(3)
    expect((await getItem(ITEM_HDMI)).body.quantity).toBe(1)
  })

  it('returns the part to stock when the record is removed', async () => {
    expect((await getItem(ITEM_HDMI)).body.quantity).toBe(3)

    const response = await h.request
      .delete(`/api/repairs/${REPAIR_PROJECTOR}/parts/${ITEM_HDMI}`)
      .set(...authHeader(TECH_ALEX))

    expect(response.status).toBe(200)
    expect(response.body.parts).toHaveLength(0)
    expect((await getItem(ITEM_HDMI)).body.quantity).toBe(4)
    expect(response.body.activities[0].action).toContain('Returned 1 pieces')
  })

  it('404s when removing a part that was never recorded', async () => {
    const response = await h.request
      .delete(`/api/repairs/${REPAIR_PROJECTOR}/parts/${ITEM_BRACKETS}`)
      .set(...authHeader(TECH_ALEX))

    expect(response.status).toBe(404)
  })

  it('stops a technician recording parts on a job that is not theirs', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_KIM))
      .send({ inventoryItemId: ITEM_BREAKERS, quantity: 1 })

    expect(response.status).toBe(403)
    expect((await getItem(ITEM_BREAKERS)).body.quantity).toBe(16)
  })

  it('refuses to alter the parts record of a verified repair', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_GATE}/parts`)
      .set(...authHeader(ADMIN))
      .send({ inventoryItemId: ITEM_BREAKERS, quantity: 1 })

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('record is final')
  })

  it('404s on a part that is not in the catalogue', async () => {
    const response = await h.request
      .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
      .set(...authHeader(TECH_ALEX))
      .send({ inventoryItemId: MISSING_ID, quantity: 1 })

    expect(response.status).toBe(404)
  })

  it('rejects a quantity of zero or less', async () => {
    for (const quantity of [0, -3]) {
      const response = await h.request
        .post(`/api/repairs/${REPAIR_PROJECTOR}/parts`)
        .set(...authHeader(TECH_ALEX))
        .send({ inventoryItemId: ITEM_BREAKERS, quantity })

      expect(response.status).toBe(422)
    }
  })
})
