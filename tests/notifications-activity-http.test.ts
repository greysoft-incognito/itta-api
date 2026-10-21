import { afterEach, describe, expect, it } from 'vitest'

import { Activity } from 'src/app/models/Activity'
import { Hash } from '@arkstack/common'
import { NotificationPreference } from 'src/app/models/NotificationPreference'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

let userId = ''
let token = ''

describe('Notifications + activity HTTP', () => {
  afterEach(async () => {
    await UserNotification.query().where({ userId }).delete()
    await Activity.query().where({ userId }).delete()
    await NotificationPreference.query().where({ userId }).delete()
    await User.query().where({ id: userId }).delete()
    userId = token = ''
  })

  async function setup() {
    const user = await new User()
      .fill({
        firstName: 'Noti',
        lastName: 'User',
        email: `noti-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userId = user.id
    token = (await auth.create(user)).token

    await new UserNotification()
      .fill({
        userId,
        type: 'BID_ACCEPTED',
        title: 'Bid accepted',
        description: 'Your bid was accepted',
        meta: { orderId: 'ord-1' },
      })
      .save()
    await new UserNotification()
      .fill({ userId, type: 'message', title: 'New message', description: 'Hi there' })
      .save()
    await new Activity()
      .fill({
        userId,
        type: 'REVIEW_LEFT',
        title: 'Review left',
        description: 'You left a review',
        meta: { orderId: 'ord-1' },
      })
      .save()
  }

  it('serves a read-only notification inbox with mapped fields, read state, and counts', async () => {
    await setup()

    // mapped to the Notification contract
    const list = await apiRequest(app).get('/api/notifications').auth(token)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data).toHaveLength(2)
    const bidNote = list.body.data.find((n: { kind: string }) => n.kind === 'bid')

    expect(bidNote).toBeTruthy()
    expect(bidNote.body).toBe('Your bid was accepted')
    expect(bidNote.href).toBe('/orders/ord-1')
    expect(bidNote.read).toBe(false)
    expect(bidNote.iconTone).toBeTruthy()

    // unread count badge
    expect(
      (await apiRequest(app).get('/api/notifications/unread-count').auth(token)).body.data.unread,
    ).toBe(2)

    // mark one read
    const read = await apiRequest(app).patch(`/api/notifications/${bidNote.id}/read`).auth(token)

    expect(read.status, read.text).toBe(200)
    expect(read.body.data.read).toBe(true)
    expect(
      (await apiRequest(app).get('/api/notifications/unread-count').auth(token)).body.data.unread,
    ).toBe(1)

    // mark all read
    const all = await apiRequest(app).post('/api/notifications/read-all').auth(token)

    expect([200, 201]).toContain(all.status)
    expect(
      (await apiRequest(app).get('/api/notifications/unread-count').auth(token)).body.data.unread,
    ).toBe(0)

    // dismiss one
    const removed = await apiRequest(app).delete(`/api/notifications/${bidNote.id}`).auth(token)

    expect(removed.status).toBe(204)
    expect((await apiRequest(app).get('/api/notifications').auth(token)).body.data).toHaveLength(1)
  })

  it('manages notification preferences', async () => {
    await setup()

    // defaults when unset
    const defaults = await apiRequest(app).get('/api/notifications/preferences').auth(token)

    expect(defaults.status, defaults.text).toBe(200)
    expect(defaults.body.data.message.in_app).toBe(true)

    // update, then read back
    const updated = await apiRequest(app)
      .put('/api/notifications/preferences')
      .auth(token)
      .send({
        preferences: {
          message: { in_app: false, push: true, email: true },
          bogusCategory: { in_app: true },
        },
      })

    expect([200, 201]).toContain(updated.status)
    expect(updated.body.data.message.in_app).toBe(false)
    expect(updated.body.data).not.toHaveProperty('bogusCategory') // unknown categories ignored

    const reread = await apiRequest(app).get('/api/notifications/preferences').auth(token)

    expect(reread.body.data.message.in_app).toBe(false)
  })

  it('serves a read-only activity feed and allows dismissing own entries', async () => {
    await setup()

    const list = await apiRequest(app).get('/api/activities').auth(token)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data).toHaveLength(1)
    expect(list.body.data[0].kind).toBe('review-published')
    expect(list.body.data[0].iconTone).toBeTruthy()
    expect(list.body.data[0]).not.toHaveProperty('userId') // internal field not leaked

    const removed = await apiRequest(app)
      .delete(`/api/activities/${list.body.data[0].id}`)
      .auth(token)

    expect(removed.status).toBe(204)
    expect((await apiRequest(app).get('/api/activities').auth(token)).body.data).toHaveLength(0)
  })
})
