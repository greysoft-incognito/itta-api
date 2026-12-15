import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { markPaid } from './helpers/sew-order-payment'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []

async function user(role: 'client' | 'tailor' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Sweep',
      lastName: role,
      email: `sweep-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  let profileId: string | null = null

  if (role === 'tailor')
    profileId = (
      await new TailorProfile()
        .fill({ userId: model.id, specialisms: [], rating: 0, reliabilityScore: 0 })
        .save()
    ).id

  if (role === 'client')
    profileId = (await new ClientProfile().fill({ userId: model.id }).save()).id

  return { model, profileId, token: (await auth.create(model)).token }
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

describe('Order sweep HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) await Job.query().where({ id }).delete()
    for (const id of userIds) {
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    orderIds.length = userIds.length = 0
  })

  it('recomputes reliability and reports overdue orders (admin only)', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const admin = await user('admin')

    // a completed order delivered early → positive reliability
    const done = await markPaid(
      await createOrder({
        title: 'Done',
        price: 40000,
        clientProfileId: client.profileId,
        tailorProfileId: tailor.profileId!,
        clientName: 'C',
        providerName: 'Cr',
        promisedDays: 10,
      }),
    )

    await done.fill({ status: 'completed', deliveredDate: new Date().toISOString() }).save()
    orderIds.push(done.id)

    // an active order already past its hard stop → overdue
    const late = await markPaid(
      await createOrder({
        title: 'Late',
        price: 30000,
        clientProfileId: client.profileId,
        tailorProfileId: tailor.profileId!,
        clientName: 'C',
        providerName: 'Cr',
        promisedDays: 5,
      }),
    )

    await late.fill({ hardStopDate: daysAgo(3) }).save()
    orderIds.push(late.id)

    // non-admin cannot run the sweep
    const forbidden = await apiRequest(app).post('/api/admin/orders/sweep').auth(tailor.token)

    expect(forbidden.status).toBe(403)

    // admin runs the sweep
    const swept = await apiRequest(app).post('/api/admin/orders/sweep').auth(admin.token)

    expect([200, 201]).toContain(swept.status)
    expect(swept.body.data.providersRecomputed).toBeGreaterThanOrEqual(1)
    expect(swept.body.data.overdueOrders).toBeGreaterThanOrEqual(1)

    // our tailor's reliability was recomputed from the early delivery
    const profile = await TailorProfile.query().find(tailor.profileId!)

    expect(Number(profile?.reliabilityScore)).toBe(100)
  })
})
