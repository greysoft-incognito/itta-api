import { afterAll, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser() {
  const email = `concurrent-${randomUUID()}@example.com`
  const user = await new User()
    .fill({
      firstName: 'Con',
      lastName: 'Current',
      email,
      password: await Hash.make('x'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  return { email, token: (await auth.create(user)).token }
}

describe('Concurrent requests HTTP', () => {
  afterAll(async () => {
    for (const id of userIds) await User.query().where({ id }).delete()
  })

  it('answers each overlapping request with its own user and route', async () => {
    const users = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()])
    const calls = Array.from({ length: 10 }, () => users).flat()

    const responses = await Promise.all(
      calls.map((u) => apiRequest(app).get('/api/auth/me').auth(u.token)),
    )

    responses.forEach((res, i) => {
      expect(res.status, res.text).toBe(200)
      expect(res.body.data.email).toBe(calls[i].email)
    })

    const mixed = await Promise.all(
      calls.flatMap((u) => [
        apiRequest(app).get('/api/notifications/unread-count').auth(u.token),
        apiRequest(app).get('/api/me/addresses').auth(u.token),
      ]),
    )

    mixed.forEach((res, i) => {
      expect(res.status, res.text).toBe(200)
      if (i % 2 === 1) expect(Array.isArray(res.body.data)).toBe(true)
      else expect(Array.isArray(res.body.data)).toBe(false)
    })
  }, 30_000)
})
