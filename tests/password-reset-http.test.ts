import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { PasswordReset } from 'src/app/models/PasswordReset'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { randomUUID } from 'node:crypto'

const emails: string[] = []

afterEach(async () => {
  for (const email of emails.splice(0)) {
    await PasswordReset.query().where({ email }).delete()
    await User.query().where({ email }).delete()
  }
})

describe('Password reset HTTP', () => {
  it('emails a code, then sets a new password of at least 8 characters', async () => {
    const email = `reset-${randomUUID()}@example.com`

    emails.push(email)
    await new User()
      .fill({
        firstName: 'Reset',
        lastName: 'Me',
        email,
        password: await Hash.make('old-password'),
        role: 'client',
      })
      .save()

    const requested = await apiRequest(app).post('/api/auth/forgot').send({ email })

    expect(requested.status, requested.text).toBe(201)

    const { token } = await PasswordReset.query().where({ email }).firstOrFail()

    expect((await apiRequest(app).get(`/api/auth/forgot/${token}`)).status).toBe(422)
    expect((await apiRequest(app).get(`/api/auth/forgot/${token}`).query({ email })).status).toBe(
      202,
    )

    const short = await apiRequest(app)
      .put(`/api/auth/forgot/${token}`)
      .send({ email, password: 'short', password_confirmation: 'short' })

    expect(short.status).toBe(422)

    const reset = await apiRequest(app)
      .put(`/api/auth/forgot/${token}`)
      .send({ email, password: 'new-password-1', password_confirmation: 'new-password-1' })

    expect([200, 202]).toContain(reset.status)

    const login = await apiRequest(app)
      .post('/api/auth/login')
      .send({ email, password: 'new-password-1' })

    expect(login.status, login.text).toBe(201)
  })
})
