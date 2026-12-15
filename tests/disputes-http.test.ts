import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Dispute } from 'src/app/models/Dispute'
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

async function participant(role: 'client' | 'tailor' | 'admin') {
  const user = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Dami' : role === 'admin' ? 'Admin' : 'Chidi',
      lastName: 'Dis',
      email: `dis-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  let profileId: string | null = null

  if (role === 'tailor')
    profileId = (
      await new TailorProfile().fill({ userId: user.id, specialisms: [], rating: 0 }).save()
    ).id

  if (role === 'client') profileId = (await new ClientProfile().fill({ userId: user.id }).save()).id

  return { user, profileId, token: (await auth.create(user)).token }
}

describe('Disputes + cancellation HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) {
      await Dispute.query().where({ orderId: id }).delete()
      await Job.query().where({ id }).delete()
    }
    for (const id of userIds) {
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    orderIds.length = userIds.length = 0
  })

  async function order(clientProfileId: string, tailorProfileId: string) {
    const created = await markPaid(
      await createOrder({
        title: 'Disputed agbada',
        price: 60000,
        clientProfileId,
        tailorProfileId,
        clientName: 'Chidi Dis',
        providerName: 'Dami Dis',
        promisedDays: 10,
      }),
    )

    orderIds.push(created.id)

    return created
  }

  it('opens, threads, and resolves a dispute', async () => {
    const client = await participant('client')
    const tailor = await participant('tailor')
    const admin = await participant('admin')
    const job = await order(client.profileId!, tailor.profileId!)

    // a non-participant cannot open a dispute
    const outsider = await participant('client')
    const forbidden = await apiRequest(app)
      .post(`/api/orders/${job.id}/dispute`)
      .auth(outsider.token)
      .send({ category: 'quality-issue', body: 'Not my order.' })

    expect(forbidden.status).toBe(403)

    // client opens a dispute → order moves to disputed
    const opened = await apiRequest(app)
      .post(`/api/orders/${job.id}/dispute`)
      .auth(client.token)
      .send({ category: 'late-delivery', body: 'This is three weeks late now.' })

    expect(opened.status, opened.text).toBe(201)
    expect(opened.body.data.status).toBe('open')
    expect(opened.body.data.openedBy).toBe('client')
    expect(opened.body.data.messages).toHaveLength(1)
    const disputeId = opened.body.data.id

    expect((await Job.query().find(job.id))?.status).toBe('disputed')

    // one dispute per order
    const again = await apiRequest(app)
      .post(`/api/orders/${job.id}/dispute`)
      .auth(client.token)
      .send({ category: 'other', body: 'Another one.' })

    expect(again.status).toBe(409)

    // the tailor posts a reply into the thread
    const replied = await apiRequest(app)
      .post(`/api/disputes/${disputeId}/messages`)
      .auth(tailor.token)
      .send({ body: 'Fabric supplier failed me; finishing this week.' })

    expect(replied.status, replied.text).toBe(201)
    expect(replied.body.data.messages).toHaveLength(2)
    expect(replied.body.data.messages[1].party).toBe('provider')

    // participants can read the dispute; a non-admin cannot resolve
    const view = await apiRequest(app).get(`/api/orders/${job.id}/dispute`).auth(tailor.token)

    expect(view.body.data.id).toBe(disputeId)

    // the same thread loads by dispute id for its parties and admins only
    const byId = await apiRequest(app).get(`/api/disputes/${disputeId}`).auth(client.token)

    expect(byId.status, byId.text).toBe(200)
    expect(byId.body.data).toMatchObject({ id: disputeId, orderId: job.id, rentalId: null })
    expect(byId.body.data.messages).toHaveLength(2)
    expect((await apiRequest(app).get(`/api/disputes/${disputeId}`).auth(admin.token)).status).toBe(
      200,
    )
    expect(
      (await apiRequest(app).get(`/api/disputes/${disputeId}`).auth(outsider.token)).status,
    ).toBe(403)

    const nonAdmin = await apiRequest(app)
      .post(`/api/disputes/${disputeId}/resolve`)
      .auth(client.token)
      .send({ outcome: 'refund', notes: 'Refund me.' })

    expect(nonAdmin.status).toBe(403)

    // admin resolves with a refund
    const resolved = await apiRequest(app)
      .post(`/api/disputes/${disputeId}/resolve`)
      .auth(admin.token)
      .send({ outcome: 'refund', notes: 'Partial refund agreed.', refundAmount: 20000 })

    expect(resolved.status, resolved.text).toBe(200)
    expect(resolved.body.data.status).toBe('resolved-refund')
    expect(resolved.body.data.refundAmount).toBe(20000)
    expect(
      resolved.body.data.messages.some(
        (m: { party: string; statusChange?: string }) =>
          m.party === 'admin' && m.statusChange === 'resolved-refund',
      ),
    ).toBe(true)

    // a resolved dispute rejects further messages
    const late = await apiRequest(app)
      .post(`/api/disputes/${disputeId}/messages`)
      .auth(client.token)
      .send({ body: 'Thanks.' })

    expect(late.status).toBe(422)
  })

  it('cancels an active order', async () => {
    const client = await participant('client')
    const tailor = await participant('tailor')
    const job = await order(client.profileId!, tailor.profileId!)

    const cancelled = await apiRequest(app).patch(`/api/orders/${job.id}/cancel`).auth(client.token)

    expect(cancelled.status, cancelled.text).toBe(200)
    expect(cancelled.body.data.status).toBe('cancelled')

    // cannot cancel again (no longer active)
    const twice = await apiRequest(app).patch(`/api/orders/${job.id}/cancel`).auth(client.token)

    expect(twice.status).toBe(422)
  })

  it('lists disputes for an admin and gates the queue', async () => {
    const client = await participant('client')
    const tailor = await participant('tailor')
    const admin = await participant('admin')
    const job = await order(client.profileId!, tailor.profileId!)
    const opened = await apiRequest(app)
      .post(`/api/orders/${job.id}/dispute`)
      .auth(client.token)
      .send({ category: 'quality-issue', body: 'Stitching came apart.' })
    const disputeId = opened.body.data.id

    // admin sees it in the queue
    const queue = await apiRequest(app).get('/api/admin/disputes?status=open').auth(admin.token)

    expect(queue.status, queue.text).toBe(200)
    expect(queue.body.data.some((d: { id: string }) => d.id === disputeId)).toBe(true)

    // a participant (non-admin) can't reach the admin queue
    expect((await apiRequest(app).get('/api/admin/disputes').auth(client.token)).status).toBe(403)
  })
})
