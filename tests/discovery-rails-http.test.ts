import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Catalog } from 'src/app/models/Catalog'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Design } from 'src/app/models/Design'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { randomUUID } from 'node:crypto'

const cleanup: Array<() => Promise<unknown>> = []

async function tailor() {
  const user = await new User()
    .fill({
      firstName: 'Rail',
      lastName: 'Maker',
      email: `rail-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  cleanup.push(() => User.query().where({ id: user.id }).delete())

  return user
}

async function design(attrs: Record<string, unknown>) {
  const model = await new Design().fill(attrs).save()

  await model.makeFashionId()
  cleanup.push(() => Design.query().where({ id: model.id }).delete())

  return model
}

async function listing(userId: string, kind: 'ready-made' | 'accessory', category: string) {
  const Detail = kind === 'ready-made' ? ReadyMadeProduct : Accessory
  const detail = await new Detail()
    .fill({ name: `${kind}-${randomUUID()}`, category, price: 50000 })
    .save()

  await detail.makeFashionId()
  const model = await new MarketListing()
    .fill({
      userId,
      kind,
      listableType: kind === 'ready-made' ? 'ReadyMadeProduct' : 'Accessory',
      listableId: detail.id,
      name: detail.getAttribute('name'),
      category,
      price: 50000,
      soldCount: 0,
    })
    .save()

  cleanup.push(async () => {
    await MarketListing.query().where({ id: model.id }).delete()
    await Detail.query().where({ id: detail.id }).delete()
  })

  return model
}

describe('Discovery rails HTTP', () => {
  afterEach(async () => {
    while (cleanup.length) await cleanup.pop()!()
  })

  it('returns a bounded, well-formed trending designs rail', async () => {
    const response = await apiRequest(app).get('/api/designs/trending?limit=8')

    expect(response.status, response.text).toBe(200)
    expect(Array.isArray(response.body.data)).toBe(true)
    expect(response.body.data.length).toBeLessThanOrEqual(8)
    for (const item of response.body.data) {
      expect(item.id).toBeTruthy()
      expect(item).toHaveProperty('fashionId')
    }
  })

  it('ranks designs sharing a catalog or tailor first, excluding the design itself', async () => {
    const owner = await tailor()
    const other = await tailor()
    const catalog = await new Catalog()
      .fill({ userId: owner.id, name: 'Rail Catalog', visibility: 'public' })
      .save()

    await catalog.makeFashionId()
    cleanup.push(() => Catalog.query().where({ id: catalog.id }).delete())

    const subject = await design({
      userId: owner.id,
      catalogId: catalog.id,
      title: 'Subject',
      price: 90000,
    })
    const sibling = await design({
      userId: owner.id,
      catalogId: catalog.id,
      title: 'Sibling',
      price: 90000,
    })
    const sameTailor = await design({ userId: owner.id, title: 'Same Tailor', price: 90000 })

    await design({ userId: other.id, title: 'Unrelated', price: 90000 })

    const response = await apiRequest(app).get(`/api/designs/${subject.id}/related?limit=6`)

    expect(response.status, response.text).toBe(200)

    const ids = response.body.data.map((d: { id: string }) => d.id)

    expect(ids).not.toContain(subject.id)
    // the two affinity matches lead the rail
    expect(ids.slice(0, 2).sort()).toEqual([sibling.id, sameTailor.id].sort())
  })

  it('ranks tailors best-first for filter=top, without erroring on the order-by', async () => {
    const a = await tailor()
    const b = await tailor()
    const hi = await new TailorProfile()
      .fill({
        userId: a.id,
        specialisms: [],
        rating: 5,
        reviewCount: 9,
        reliabilityScore: 100,
      })
      .save()
    const lo = await new TailorProfile()
      .fill({
        userId: b.id,
        specialisms: [],
        rating: 2,
        reviewCount: 2,
        reliabilityScore: 80,
      })
      .save()

    cleanup.push(() => TailorProfile.query().where({ id: hi.id }).delete())
    cleanup.push(() => TailorProfile.query().where({ id: lo.id }).delete())

    const response = await apiRequest(app).get('/api/tailors?filter=top&perPage=100')

    // Regression guard: ordering once referenced the `completedJobsCount`
    // withCount alias, which isn't a real column and 500'd at the SQL layer.
    expect(response.status, response.text).toBe(200)

    const data = response.body.data as Array<{
      id: string
      rating: number
      plan: { code: string } | null
    }>

    // Best-first within a plan: upgraded plans' placement ranks above rating, so
    // compare ratings among tailors on the same plan.
    for (let i = 1; i < data.length; i++) {
      if ((data[i].plan?.code ?? null) !== (data[i - 1].plan?.code ?? null)) continue
      expect(data[i].rating ?? 0).toBeLessThanOrEqual(data[i - 1].rating ?? 0)
    }
    // Our higher-rated tailor outranks our lower-rated one.
    const idx = (id: string) => data.findIndex((c) => c.id === id)

    expect(idx(hi.id)).toBeGreaterThanOrEqual(0)
    expect(idx(hi.id)).toBeLessThan(idx(lo.id))
  })

  it('ranks marketplace products of the same kind and category first', async () => {
    const owner = await tailor()
    // A category unique to this test isolates the affinity-0 bucket from
    // seeded listings, so the same-kind+category match is the sole leader.
    const category = `rail-${randomUUID()}`
    const subject = await listing(owner.id, 'ready-made', category)
    const sameKindCategory = await listing(owner.id, 'ready-made', category)

    const response = await apiRequest(app).get(`/api/marketplace/${subject.id}/related?limit=6`)

    expect(response.status, response.text).toBe(200)

    const ids = response.body.data.map((p: { id: string }) => p.id)

    expect(ids).not.toContain(subject.id)
    expect(ids[0]).toBe(sameKindCategory.id) // same kind + category wins
  })
})
