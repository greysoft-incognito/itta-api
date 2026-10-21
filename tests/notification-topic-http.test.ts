import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { notify } from 'src/app/support/events'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function freshUser() {
  const user = await new User()
    .fill({
      firstName: 'Note',
      lastName: `Topic ${randomUUID().slice(0, 8)}`,
      email: `nt-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

describe('Notification topic HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await UserNotification.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('filters by topic and marks a whole topic read in one call', async () => {
    const { user, token } = await freshUser()

    const desc = 'A new sign-in was detected on your account.'

    await notify({
      userId: user.id,
      type: 'SIGNIN',
      topic: 'auth.signin.detected',
      title: 'New sign-in',
      description: desc,
      dedupeKey: `s1-${user.id}`,
    })
    await notify({
      userId: user.id,
      type: 'SIGNIN',
      topic: 'auth.signin.detected',
      title: 'New sign-in',
      description: desc,
      dedupeKey: `s2-${user.id}`,
    })
    // No explicit topic → defaults to `type`.
    const other = await notify({
      userId: user.id,
      type: 'BID_RECEIVED',
      title: 'New bid',
      description: 'You have a new bid.',
      dedupeKey: `b1-${user.id}`,
    })

    expect(other.getAttribute('topic')).toBe('BID_RECEIVED')

    const filtered = await apiRequest(app)
      .get('/api/notifications?topic=auth.signin.detected')
      .auth(token)

    expect(filtered.status, filtered.text).toBe(200)
    expect(filtered.body.data).toHaveLength(2)
    expect(
      filtered.body.data.every((n: { topic: string }) => n.topic === 'auth.signin.detected'),
    ).toBe(true)

    const marked = await apiRequest(app)
      .post('/api/notifications/topic/auth.signin.detected/mark-read')
      .auth(token)

    expect([200, 201], marked.text).toContain(marked.status)
    expect(marked.body.data.updated).toBe(2)

    // Only the other-topic notification remains unread.
    const unread = await apiRequest(app).get('/api/notifications/unread-count').auth(token)

    expect(unread.body.data.unread).toBe(1)
  })
})
