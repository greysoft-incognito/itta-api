import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { randomUUID } from 'node:crypto'

const emails: string[] = []

afterEach(async () => {
  for (const email of emails.splice(0)) {
    const user = await User.query().where({ email }).first()

    if (!user) continue
    await ClientProfile.query().where({ userId: user.id }).delete()
    await User.query().where({ id: user.id }).delete()
  }
})

describe('POST /auth/register', () => {
  it('registers a client when no role is given', async () => {
    const email = `reg-${randomUUID()}@example.com`

    emails.push(email)

    const res = await apiRequest(app).post('/api/auth/register').send({
      firstname: 'Ada',
      lastname: 'Obi',
      email,
      password: 'password123',
      password_confirmation: 'password123',
    })

    expect(res.status, res.text).toBe(201)
    expect(res.body.role).toBe('client')
    expect((await User.query().where({ email }).firstOrFail()).role).toBe('client')
  })
})
