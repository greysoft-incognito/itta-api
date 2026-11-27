import { afterEach, describe, expect, it } from 'vitest'

import { MeasurementGrant } from 'src/app/models/MeasurementGrant'
import { MeasurementLinkCode } from 'src/app/models/MeasurementLinkCode'
import { MeasurementLinking } from 'src/app/support/partners/MeasurementLinking'
import { PartnerAccessLog } from 'src/app/models/PartnerAccessLog'
import { PartnerFixtures } from './helpers/partners'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

const fixtures = new PartnerFixtures()

afterEach(() => fixtures.cleanup())

async function issue(token: string, scopes: string[] = ['sizes']) {
  return apiRequest(app).post('/api/measurements/link-codes').auth(token).send({ scopes })
}

async function link(basic: string, code: string) {
  return apiRequest(app)
    .post('/api/partner/v1/links')
    .set('Authorization', basic)
    .send({ code, externalRef: 'shop-user-1' })
}

describe('partner linking', () => {
  it('links a partner with a one-time code', async () => {
    const client = await fixtures.client()
    const shop = await fixtures.partner()

    const issued = await issue(client.token)

    expect(issued.status).toBe(201)
    expect(issued.body.data.code).toMatch(/^ITM-[A-Z2-9]{4}-[A-Z2-9]{4}$/)

    const linked = await link(shop.basic, issued.body.data.code.toLowerCase())

    expect(linked.status).toBe(201)
    expect(linked.body.data.scopes).toEqual(['sizes'])
    expect(linked.body.data.accessToken).toMatch(/^itmg_/)

    const reused = await link(shop.basic, issued.body.data.code)

    expect(reused.status).toBe(422)

    const logs = await PartnerAccessLog.query()
      .where({ grantId: linked.body.data.grantId, action: 'link' })
      .count()

    expect(Number(logs)).toBe(1)
  })

  it('refuses a code once it has expired', async () => {
    const client = await fixtures.client()
    const shop = await fixtures.partner()
    const issued = await issue(client.token)

    await MeasurementLinkCode.query()
      .where({ userId: client.model.id })
      .update({ expiresAt: new Date(Date.now() - 1000) })

    expect((await link(shop.basic, issued.body.data.code)).status).toBe(422)
  })

  it('caps scopes at what the partner is allowed', async () => {
    const client = await fixtures.client()
    const retailer = await fixtures.partner(['sizes'])

    const both = await issue(client.token, ['sizes', 'measurements'])
    const linked = await link(retailer.basic, both.body.data.code)

    expect(linked.body.data.scopes).toEqual(['sizes'])

    const rawOnly = await issue(client.token, ['measurements'])

    expect((await link(retailer.basic, rawOnly.body.data.code)).status).toBe(403)
  })

  it('needs a saved profile and a known scope', async () => {
    const client = await fixtures.client()

    expect((await issue(client.token, ['everything'])).status).toBe(422)

    await MeasurementGrant.query().where({ userId: client.model.id }).delete()
    await client.measurement.delete()

    expect((await issue(client.token)).status).toBe(422)
  })

  it('rejects bad or suspended partner credentials', async () => {
    const client = await fixtures.client()
    const shop = await fixtures.partner()
    const issued = await issue(client.token)
    const wrong = `Basic ${Buffer.from(`${shop.partner.clientId}:nope`).toString('base64')}`

    expect((await link(wrong, issued.body.data.code)).status).toBe(401)

    await shop.partner.fill({ status: 'suspended' }).save()

    expect((await link(shop.basic, issued.body.data.code)).status).toBe(403)
  })

  it('keeps one live grant per partner and lists it for the user', async () => {
    const client = await fixtures.client()
    const shop = await fixtures.partner()

    const first = await link(shop.basic, (await issue(client.token)).body.data.code)
    const second = await link(shop.basic, (await issue(client.token)).body.data.code)

    const old = await MeasurementGrant.query().findOrFail(first.body.data.grantId)

    expect(old.revokedAt).toBeTruthy()

    const access = await apiRequest(app).get('/api/me/measurements/access').auth(client.token)

    expect(access.status).toBe(200)
    expect(access.body.data.partners).toHaveLength(1)
    expect(access.body.data.partners[0]).toMatchObject({
      grantId: second.body.data.grantId,
      partnerName: 'Test Shop',
      scopes: ['sizes'],
    })
  })

  it('stops a grant the user revokes, and a grant used by another partner', async () => {
    const client = await fixtures.client()
    const shop = await fixtures.partner()
    const other = await fixtures.partner()
    const linked = await link(shop.basic, (await issue(client.token)).body.data.code)
    const token = linked.body.data.accessToken

    const foreign = await apiRequest(app)
      .delete('/api/partner/v1/links/current')
      .set('Authorization', other.basic)
      .set('X-Itta-Grant', token)

    expect(foreign.status).toBe(401)

    const revoked = await apiRequest(app)
      .delete(`/api/me/measurement-grants/${linked.body.data.grantId}`)
      .auth(client.token)

    expect(revoked.status).toBe(204)

    const after = await apiRequest(app)
      .delete('/api/partner/v1/links/current')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)

    expect(after.status).toBe(401)
  })

  it('lets the partner unlink and refuses another user revoking', async () => {
    const client = await fixtures.client()
    const stranger = await fixtures.client()
    const shop = await fixtures.partner()
    const linked = await link(shop.basic, (await issue(client.token)).body.data.code)

    const foreign = await apiRequest(app)
      .delete(`/api/me/measurement-grants/${linked.body.data.grantId}`)
      .auth(stranger.token)

    expect(foreign.status).toBe(403)

    const unlinked = await apiRequest(app)
      .delete('/api/partner/v1/links/current')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', linked.body.data.accessToken)

    expect(unlinked.status).toBe(204)
    expect(
      (await MeasurementGrant.query().findOrFail(linked.body.data.grantId)).revokedAt,
    ).toBeTruthy()
  })

  it('prunes expired codes', async () => {
    const client = await fixtures.client()

    await issue(client.token)
    await MeasurementLinkCode.query()
      .where({ userId: client.model.id })
      .update({ expiresAt: new Date(Date.now() - 1000) })

    const result = await MeasurementLinking.prune()

    expect(result.codes).toBeGreaterThanOrEqual(1)
    expect(
      Number(await MeasurementLinkCode.query().where({ userId: client.model.id }).count()),
    ).toBe(0)
  })
})
