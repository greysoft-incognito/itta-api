import { afterEach, describe, expect, it } from 'vitest'

import { Design } from 'src/app/models/Design'
import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Plan } from 'src/app/models/Plan'
import { PortfolioItem } from 'src/app/models/PortfolioItem'
import { Promotion } from 'src/app/models/Promotion'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { grantEntitlement } from 'src/app/support/entitlements'
import { randomUUID } from 'node:crypto'

/**
 * The 2026 pricing structure as default data: what each tailor plan allows and
 * charges, and that admins can change it.
 */

const userIds: string[] = []

async function makeUser(role: 'tailor' | 'admin', rating = 4) {
  const model = await new User()
    .fill({
      firstName: 'Plan',
      lastName: role,
      email: `plan-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile().fill({ userId: model.id, specialisms: [], rating }).save()
      : null

  return { model, profile, token: (await auth.create(model)).token }
}

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    const profile = await TailorProfile.query().where({ userId: id }).first()

    if (profile) await PortfolioItem.query().where({ providerId: profile.id }).delete()
    await Promotion.query().where({ userId: id }).delete()
    await Design.query().where({ userId: id }).delete()
    await Entitlement.query().where({ userId: id }).delete()
    await TailorProfile.query().where({ userId: id }).delete()
    await User.query().where({ id }).delete()
  }
})

describe('Plans and pricing', () => {
  it('resolves a tailor’s plan, limits and commission, and upgrades lift them', async () => {
    const { model, token } = await makeUser('tailor')

    const free = await apiRequest(app).get('/api/me/plan').auth(token)

    expect(free.status, free.text).toBe(200)
    expect(free.body.data.plan).toMatchObject({ code: 'tailor_free', name: 'Free' })
    expect(free.body.data.allowances.portfolio_items).toEqual({ included: true, quota: 10 })
    expect(free.body.data.allowances.analytics).toEqual({ included: false, quota: 0 })
    expect(free.body.data.commission).toMatchObject({ sew_job: 1500, marketplace: 1200 })

    await grantEntitlement(model.id, 'tailor_pro')

    const pro = await apiRequest(app).get('/api/me/plan').auth(token)

    expect(pro.body.data.plan).toMatchObject({ code: 'tailor_pro', name: 'Pro' })
    expect(pro.body.data.allowances.portfolio_items).toEqual({ included: true, quota: null })
    expect(pro.body.data.commission.sew_job).toBe(1000)
  })

  it('caps Free portfolios at 10 pieces', async () => {
    const { model, profile, token } = await makeUser('tailor')

    for (let position = 0; position < 10; position++) {
      await new PortfolioItem().fill({ providerId: profile!.id, swatch: '#000', position }).save()
    }

    const add = () =>
      apiRequest(app).post('/api/me/portfolio').auth(token).send({ imageUrl: 'https://x/p.jpg' })

    const blocked = await add()

    expect(blocked.status).toBe(403)
    expect(blocked.body).toMatchObject({ reason: 'plan_limit', feature: 'portfolio_items' })

    await grantEntitlement(model.id, 'tailor_plus')

    expect((await add()).status).toBe(201)
  })

  it('spends monthly promoted slots and lists promoted designs first', async () => {
    const { model, token } = await makeUser('tailor')
    const designs = []

    for (const title of ['One', 'Two', 'Three']) {
      designs.push(
        await new Design().fill({ userId: model.id, title, price: 1000, archived: false }).save(),
      )
    }

    const promote = (designId: string) =>
      apiRequest(app).post('/api/me/promotions').auth(token).send({ designId })

    // Free has no slots.
    expect((await promote(designs[0]!.id)).status).toBe(403)

    // Plus: two a month.
    await grantEntitlement(model.id, 'tailor_plus')
    expect((await promote(designs[0]!.id)).status).toBe(201)
    expect((await promote(designs[1]!.id)).status).toBe(201)

    const third = await promote(designs[2]!.id)

    expect(third.status).toBe(403)
    expect(third.body).toMatchObject({ reason: 'plan_limit', limit: 2 })

    const feed = await apiRequest(app).get(`/api/designs?userId=${model.id}`)
    const order = (feed.body.data as { title: string; promoted: boolean }[]).map((d) => [
      d.title,
      d.promoted,
    ])

    expect(order.slice(0, 2).every(([, promoted]) => promoted)).toBe(true)
    expect(order[2]).toEqual(['Three', false])
  })

  it('gates analytics by plan level', async () => {
    const { model, token } = await makeUser('tailor')
    const get = () => apiRequest(app).get('/api/me/tailor/analytics').auth(token)

    expect((await get()).status).toBe(403)

    await grantEntitlement(model.id, 'tailor_plus')
    const basic = await get()

    expect(basic.status, basic.text).toBe(200)
    expect(basic.body.data).toMatchObject({ level: 1, full: null })
    expect(basic.body.data.basic.monthlyEarnings).toHaveLength(6)

    await grantEntitlement(model.id, 'tailor_pro')
    const full = await get()

    expect(full.body.data.level).toBe(2)
    expect(full.body.data.full.revenueByMonth).toHaveLength(12)
  })

  it('ranks upgraded tailors above Free ones and shows their plan badge', async () => {
    const free = await makeUser('tailor', 5)
    const plus = await makeUser('tailor', 1)

    await grantEntitlement(plus.model.id, 'tailor_plus')

    const res = await apiRequest(app).get('/api/tailors?filter=top&perPage=500')
    const ids = (res.body.data as { id: string }[]).map((t) => t.id)
    const upgraded = (
      res.body.data as { id: string; plan: unknown; proSubscriber: boolean }[]
    ).find((t) => t.id === plus.profile!.id)

    expect(ids.indexOf(plus.profile!.id)).toBeLessThan(ids.indexOf(free.profile!.id))
    expect(upgraded).toMatchObject({
      plan: { code: 'tailor_plus', name: 'Plus', badge: true },
      proSubscriber: true,
    })
  })

  it('applies an admin’s edit to a plan straight away', async () => {
    const admin = await makeUser('admin')
    const tailor = await makeUser('tailor')
    const plan = await Plan.query().where({ code: 'tailor_free' }).with('features').firstOrFail()
    const original = await apiRequest(app).get(`/api/admin/plans/${plan.id}`).auth(admin.token)
    const features = original.body.data.features as { key: string; quota: number | null }[]

    try {
      const edited = await apiRequest(app)
        .patch(`/api/admin/plans/${plan.id}`)
        .auth(admin.token)
        .send({
          commissionBps: { sew_job: 1300 },
          features: features.map((f) => (f.key === 'portfolio_items' ? { ...f, quota: 20 } : f)),
        })

      expect(edited.status, edited.text).toBe(200)

      const mine = await apiRequest(app).get('/api/me/plan').auth(tailor.token)

      expect(mine.body.data.allowances.portfolio_items.quota).toBe(20)
      expect(mine.body.data.commission.sew_job).toBe(1300)
    } finally {
      await apiRequest(app)
        .patch(`/api/admin/plans/${plan.id}`)
        .auth(admin.token)
        .send({ commissionBps: original.body.data.commissionBps, features })
    }
  })
})
