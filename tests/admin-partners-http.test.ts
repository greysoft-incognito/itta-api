import { afterEach, describe, expect, it } from 'vitest'

import { AdminAuditLog } from 'src/app/models/AdminAuditLog'
import { Hash } from '@arkstack/common'
import { MeasurementLinking } from 'src/app/support/partners/MeasurementLinking'
import { PartnerClient } from 'src/app/models/PartnerClient'
import { PartnerFixtures } from './helpers/partners'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const partnerIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Partner',
      lastName: role,
      email: `partners-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

const fixtures = new PartnerFixtures()

afterEach(async () => {
  await fixtures.cleanup()
  for (const id of partnerIds.splice(0)) {
    await AdminAuditLog.query().where({ targetId: id }).delete()
    await PartnerClient.query().where({ id }).delete()
  }
  for (const id of userIds.splice(0)) await User.query().where({ id }).delete()
})

describe('admin partner registry', () => {
  it('provisions a partner and shows the secret once', async () => {
    const admin = await makeUser('admin')
    const slug = `shop-${randomUUID().slice(0, 8)}`

    const created = await apiRequest(app)
      .post('/api/admin/partners')
      .auth(admin.token)
      .send({ name: 'Shop', slug, allowedScopes: ['sizes'] })

    expect(created.body.message).toBe('Partner created')
    expect(created.status).toBe(201)
    partnerIds.push(created.body.data.id)
    expect(created.body.data.allowedScopes).toEqual(['sizes'])
    expect(created.body.data.secretHash).toBeUndefined()
    expect(created.body.credentials.clientSecret).toMatch(/^itps_/)

    const partner = await PartnerClient.query().findOrFail(created.body.data.id)

    expect(
      await PartnerClient.authenticate(partner.clientId, created.body.credentials.clientSecret),
    ).not.toBeNull()

    const shown = await apiRequest(app).get(`/api/admin/partners/${partner.id}`).auth(admin.token)

    expect(shown.status).toBe(200)
    expect(shown.body.credentials).toBeUndefined()

    const audit = await AdminAuditLog.query().where({ targetId: partner.id }).first()

    expect(audit?.action).toBe('partner.create')
  })

  it('rejects unknown scopes', async () => {
    const admin = await makeUser('admin')
    const res = await apiRequest(app)
      .post('/api/admin/partners')
      .auth(admin.token)
      .send({
        name: 'Shop',
        slug: `shop-${randomUUID().slice(0, 8)}`,
        allowedScopes: ['everything'],
      })

    expect(res.status).toBe(422)
  })

  it('rotates the secret and retires the old one', async () => {
    const admin = await makeUser('admin')
    const { partner, secret } = await PartnerClient.provision({
      name: 'Shop',
      slug: `shop-${randomUUID().slice(0, 8)}`,
      allowedScopes: ['sizes'],
    })

    partnerIds.push(partner.id)

    const res = await apiRequest(app)
      .post(`/api/admin/partners/${partner.id}/secret`)
      .auth(admin.token)

    expect(res.status).toBe(200)
    expect(await PartnerClient.authenticate(partner.clientId, secret)).toBeNull()
    expect(
      await PartnerClient.authenticate(partner.clientId, res.body.credentials.clientSecret),
    ).not.toBeNull()
  })

  it('suspends a partner and lists it', async () => {
    const admin = await makeUser('admin')
    const { partner } = await PartnerClient.provision({
      name: 'Shop',
      slug: `shop-${randomUUID().slice(0, 8)}`,
      allowedScopes: ['sizes', 'measurements'],
    })

    partnerIds.push(partner.id)

    const res = await apiRequest(app)
      .patch(`/api/admin/partners/${partner.id}`)
      .auth(admin.token)
      .send({ status: 'suspended' })

    expect(res.status).toBe(200)
    expect(res.body.data.status).toBe('suspended')

    const list = await apiRequest(app).get('/api/admin/partners?status=suspended').auth(admin.token)

    expect(list.status).toBe(200)
    expect(list.body.data.map((row: { id: string }) => row.id)).toContain(partner.id)
  })

  it('refuses non-admins', async () => {
    const client = await makeUser('client')
    const res = await apiRequest(app).get('/api/admin/partners').auth(client.token)

    expect(res.status).toBe(403)
  })

  it('pages through a partner access log', async () => {
    const admin = await makeUser('admin')
    const client = await fixtures.client()
    const shop = await fixtures.partner()
    const { code } = await MeasurementLinking.issueCode(client.model.id, { scopes: ['sizes'] })

    await MeasurementLinking.redeem(shop.partner, code)

    const res = await apiRequest(app)
      .get(`/api/admin/partners/${shop.partner.id}/access-log?per_page=10`)
      .auth(admin.token)

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.data[0]).toMatchObject({ action: 'link', userId: client.model.id })
    expect(res.body.meta).toBeTruthy()
  })
})
