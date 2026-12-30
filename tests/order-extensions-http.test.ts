import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { markPaid } from './helpers/sew-order-payment'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []

async function participant(role: 'client' | 'tailor') {
  const user = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Ext' : 'Cli',
      lastName: 'Party',
      email: `ext-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile().fill({ userId: user.id, specialisms: [], rating: 0 }).save()
      : await new ClientProfile().fill({ userId: user.id }).save()

  return { user, profileId: profile.id, token: (await auth.create(user)).token }
}

function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

describe('Order extensions HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) await Job.query().where({ id }).delete()
    for (const id of userIds) {
      await UserNotification.query().where({ userId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    orderIds.length = userIds.length = 0
  })

  async function order(clientProfileId: string, tailorProfileId: string) {
    const created = await markPaid(
      await createOrder({
        title: 'Extension order',
        price: 50000,
        clientProfileId,
        tailorProfileId,
        clientName: 'Cli Party',
        providerName: 'Ext Party',
        promisedDays: 10,
      }),
    )

    orderIds.push(created.id)

    return created
  }

  it('runs the request → approve flow and shifts the promised date', async () => {
    const client = await participant('client')
    const tailor = await participant('tailor')
    const job = await order(client.profileId, tailor.profileId)

    // tailor requests an extension
    const toPromisedDate = inDays(25)
    const requested = await apiRequest(app)
      .post(`/api/orders/${job.id}/extensions`)
      .auth(tailor.token)
      .send({ toPromisedDate, reason: 'Sourcing delay on the aso-oke.' })

    expect([200, 201]).toContain(requested.status)
    expect(requested.body.data.extensions).toHaveLength(1)
    expect(requested.body.data.extensions[0].status).toBe('pending')
    const extensionId = requested.body.data.extensions[0].id

    // the client is notified of the request
    const reqNotes = (
      await UserNotification.query()
        .where({ userId: client.user.id, type: 'EXTENSION_REQUESTED' })
        .get()
    ).all()

    expect(reqNotes).toHaveLength(1)

    // only one pending extension at a time
    const second = await apiRequest(app)
      .post(`/api/orders/${job.id}/extensions`)
      .auth(tailor.token)
      .send({ toPromisedDate: inDays(30) })

    expect(second.status).toBe(409)

    // a tailor cannot approve their own request
    const tailorApprove = await apiRequest(app)
      .patch(`/api/orders/${job.id}/extensions/${extensionId}/approve`)
      .auth(tailor.token)
      .send({})

    expect(tailorApprove.status).toBe(403)

    // client approves, shifting the promised date and hard stop
    const approved = await apiRequest(app)
      .patch(`/api/orders/${job.id}/extensions/${extensionId}/approve`)
      .auth(client.token)
      .send({ newHardStopDate: inDays(32), sewerNote: 'Okay, take the time.' })

    expect(approved.status, approved.text).toBe(200)
    expect(approved.body.data.extensions[0].status).toBe('approved')
    expect(approved.body.data.promisedDate).toBe(toPromisedDate) // shifted to the requested date
    // original promise stays immutable
    expect(approved.body.data.originalPromisedDate).not.toBe(approved.body.data.promisedDate)

    // the tailor is notified of the decision
    const decNotes = (
      await UserNotification.query()
        .where({ userId: tailor.user.id, type: 'EXTENSION_DECIDED' })
        .get()
    ).all()

    expect(decNotes).toHaveLength(1)
    expect(decNotes[0].getAttribute('title')).toBe('Extension approved')

    // approving again is rejected (already decided)
    const again = await apiRequest(app)
      .patch(`/api/orders/${job.id}/extensions/${extensionId}/approve`)
      .auth(client.token)
      .send({})

    expect(again.status).toBe(422)
  })

  it('supports deny and withdraw', async () => {
    const client = await participant('client')
    const tailor = await participant('tailor')
    const job = await order(client.profileId, tailor.profileId)
    const originalPromised = job.promisedDate

    // request then client denies — promised date unchanged
    const req1 = await apiRequest(app)
      .post(`/api/orders/${job.id}/extensions`)
      .auth(tailor.token)
      .send({ toPromisedDate: inDays(20) })
    const denied = await apiRequest(app)
      .patch(`/api/orders/${job.id}/extensions/${req1.body.data.extensions[0].id}/deny`)
      .auth(client.token)
      .send({ sewerNote: 'Need it on time.' })

    expect(denied.status, denied.text).toBe(200)
    expect(denied.body.data.extensions[0].status).toBe('denied')
    expect(denied.body.data.promisedDate).toBe(originalPromised)

    // a new request can be made after the prior was resolved; tailor withdraws it
    const req2 = await apiRequest(app)
      .post(`/api/orders/${job.id}/extensions`)
      .auth(tailor.token)
      .send({ toPromisedDate: inDays(22) })

    expect([200, 201]).toContain(req2.status)
    const withdrawn = await apiRequest(app)
      .patch(
        `/api/orders/${job.id}/extensions/${req2.body.data.extensions.find((e: { status: string }) => e.status === 'pending').id}/withdraw`,
      )
      .auth(tailor.token)

    expect(withdrawn.status, withdrawn.text).toBe(200)
    expect(
      withdrawn.body.data.extensions.some((e: { status: string }) => e.status === 'withdrawn'),
    ).toBe(true)
  })
})
