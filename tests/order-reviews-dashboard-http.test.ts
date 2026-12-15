import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { OrderReview } from 'src/app/models/OrderReview'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { markPaid } from './helpers/sew-order-payment'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []

async function participant(role: 'client' | 'tailor', first: string) {
  const user = await new User()
    .fill({
      firstName: first,
      lastName: 'Rev',
      email: `rev-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile()
          .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
          .save()
      : await new ClientProfile().fill({ userId: user.id }).save()

  return { user, profileId: profile.id, token: (await auth.create(user)).token }
}

async function order(
  clientProfileId: string,
  tailorProfileId: string,
  status: 'active' | 'completed',
) {
  const created = await markPaid(
    await createOrder({
      title: 'Royal agbada',
      price: 50000,
      clientProfileId,
      tailorProfileId,
      clientName: 'Maya Rev',
      providerName: 'Tobi Rev',
      promisedDays: 10,
    }),
  )

  if (status === 'completed') {
    await created
      .fill({
        status: 'completed',
        currentStage: 'review-rating',
        deliveredDate: new Date().toISOString(),
      })
      .save()
  }
  orderIds.push(created.id)

  return created
}

describe('Order reviews + dashboard HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) {
      await OrderReview.query().where({ orderId: id }).delete()
      await Job.query().where({ id }).delete()
    }
    for (const id of userIds) {
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    orderIds.length = userIds.length = 0
  })

  it('lets a client review a completed order once, updates aggregates, and supports a reply', async () => {
    const client = await participant('client', 'Maya')
    const tailor = await participant('tailor', 'Tobi')
    const done = await order(client.profileId, tailor.profileId, 'completed')

    // reviewing before completion is rejected
    const active = await order(client.profileId, tailor.profileId, 'active')
    const early = await apiRequest(app)
      .post(`/api/orders/${active.id}/reviews`)
      .auth(client.token)
      .send({ rating: 5, body: 'Too early to review this one.' })

    expect(early.status).toBe(422)

    // client reviews the completed order
    const created = await apiRequest(app)
      .post(`/api/orders/${done.id}/reviews`)
      .auth(client.token)
      .send({ rating: 5, body: 'Beautiful finish, fitted perfectly.', garmentTag: 'Agbada' })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.rating).toBe(5)
    expect(created.body.data.clientInitials).toBe('MR')
    expect(created.body.data.garmentTag).toBe('Agbada')
    const reviewId = created.body.data.id

    // one review per order
    const duplicate = await apiRequest(app)
      .post(`/api/orders/${done.id}/reviews`)
      .auth(client.token)
      .send({ rating: 4, body: 'Trying to review again here.' })

    expect(duplicate.status).toBe(409)

    // aggregates recomputed on the tailor profile
    const profile = await TailorProfile.query().find(tailor.profileId)

    expect(Number(profile?.rating)).toBe(5)
    expect(Number(profile?.reviewCount)).toBe(1)

    // public tailor reviews list
    const list = await apiRequest(app).get(`/api/tailors/${tailor.profileId}/reviews`)

    expect(list.status).toBe(200)
    expect(list.body.data).toHaveLength(1)

    // a stranger tailor cannot reply; the reviewed tailor can
    const stranger = await participant('tailor', 'Zed')
    const wrongReply = await apiRequest(app)
      .patch(`/api/reviews/${reviewId}/reply`)
      .auth(stranger.token)
      .send({ reply: 'Hi' })

    expect(wrongReply.status).toBe(403)

    const reply = await apiRequest(app)
      .patch(`/api/reviews/${reviewId}/reply`)
      .auth(tailor.token)
      .send({ reply: 'Thank you so much!' })

    expect(reply.status, reply.text).toBe(200)
    expect(reply.body.data.providerReply).toBe('Thank you so much!')
  })

  it('serves role-appropriate dashboard summaries', async () => {
    const client = await participant('client', 'Maya')
    const tailor = await participant('tailor', 'Tobi')

    await order(client.profileId, tailor.profileId, 'completed')
    await order(client.profileId, tailor.profileId, 'active')

    const tailorDash = await apiRequest(app).get('/api/dashboard').auth(tailor.token)

    expect(tailorDash.status, tailorDash.text).toBe(200)
    expect(tailorDash.body.data.role).toBe('tailor')
    expect(tailorDash.body.data.jobs).toMatchObject({ active: 1, completed: 1, total: 2 })
    expect(tailorDash.body.data.earnings).toBe(50000)

    const clientDash = await apiRequest(app).get('/api/dashboard').auth(client.token)

    expect(clientDash.body.data.role).toBe('client')
    expect(clientDash.body.data.orders).toMatchObject({ active: 1, completed: 1, total: 2 })
  })
})
