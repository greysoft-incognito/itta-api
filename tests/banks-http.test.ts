import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function authed() {
  const model = await new User()
    .fill({
      firstName: 'Bank',
      lastName: 'User',
      email: `bank-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(model.id)

  return (await auth.create(model)).token
}

describe('Banks HTTP', () => {
  beforeAll(() => {
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_banks'
  })

  afterEach(async () => {
    clearPaystack()
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
  })

  it('returns the Paystack bank list, de-duped and sorted by name', async () => {
    stubPaystack()
    const token = await authed()

    const res = await apiRequest(app).get('/api/banks').auth(token)

    expect(res.status, res.text).toBe(200)
    expect(res.body.data).toEqual([
      { name: 'Access Bank', code: '044' },
      { name: 'Guaranty Trust Bank', code: '058' },
      { name: 'Zenith Bank', code: '057' },
    ])
  })

  it('fails loudly (502) when Paystack returns no banks, instead of an empty list', async () => {
    const stub = stubPaystack()

    stub.misc.banks.mockResolvedValue({ status: true, message: 'Banks retrieved', data: [] })
    const token = await authed()

    const res = await apiRequest(app).get('/api/banks').auth(token)

    expect(res.status, res.text).toBe(502)
  })

  it('requires authentication', async () => {
    const res = await apiRequest(app).get('/api/banks')

    expect(res.status).toBe(401)
  })
})
