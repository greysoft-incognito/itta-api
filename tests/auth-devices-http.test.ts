import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

async function makeUser() {
  const user = await new User()
    .fill({
      firstName: 'Dev',
      lastName: `Ices ${randomUUID().slice(0, 8)}`,
      email: `devices-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  return user
}

describe('GET /auth/devices', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await PersonalAccessToken.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('pages the signed-in devices with the current one first', async () => {
    const user = await makeUser()

    for (let i = 0; i < 3; i++) await auth.create(user)
    const { token } = await auth.create(user)

    const first = await apiRequest(app).get('/api/auth/devices?per_page=2').auth(token)

    expect(first.status, first.text).toBe(200)
    expect(first.body.data).toHaveLength(2)
    expect(first.body.data[0].isCurrentDevice).toBe(true)
    expect(first.body.data[1].isCurrentDevice).toBe(false)
    expect(first.body.meta.total).toBe(4)

    const second = await apiRequest(app).get('/api/auth/devices?per_page=2&page=2').auth(token)

    expect(second.status, second.text).toBe(200)
    expect(second.body.data).toHaveLength(2)
    expect(second.body.data.every((d: { isCurrentDevice: boolean }) => !d.isCurrentDevice)).toBe(
      true,
    )

    const ids = [...first.body.data, ...second.body.data].map((d: { id: string }) => d.id)

    expect(new Set(ids).size).toBe(4)
  })
})
