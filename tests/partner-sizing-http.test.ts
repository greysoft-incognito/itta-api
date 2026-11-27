import { afterEach, describe, expect, it } from 'vitest'

import { MeasurementGrant } from 'src/app/models/MeasurementGrant'
import { MeasurementLinking } from 'src/app/support/partners/MeasurementLinking'
import { PartnerAccessLog } from 'src/app/models/PartnerAccessLog'
import { PartnerFixtures } from './helpers/partners'
import type { PartnerScope } from 'src/app/support/partners/scopes'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

const fixtures = new PartnerFixtures()

afterEach(() => fixtures.cleanup())

async function linked(scopes: PartnerScope[] = ['sizes']) {
  const client = await fixtures.client({ bust: 90, waist: 72, hip: 97, 'foot-length': 24 })
  const shop = await fixtures.partner()
  const { code } = await MeasurementLinking.issueCode(client.model.id, { scopes })
  const { grant, token } = await MeasurementLinking.redeem(shop.partner, code)

  return { client, shop, grant, token }
}

describe('partner sizing', () => {
  it('returns standard sizes for the linked user and logs the read', async () => {
    const { shop, grant, token } = await linked()

    const res = await apiRequest(app)
      .get('/api/partner/v1/user/sizes?categories=top,shoe&fit=womens')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)

    expect(res.status).toBe(200)
    expect(res.body.data.sizes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ category: 'top', system: 'INT', size: 'M', fit: 'womens' }),
        expect.objectContaining({ category: 'shoe', system: 'EU', size: '38' }),
      ]),
    )
    expect(res.body.data.sizes.every((row: { fit: string }) => row.fit === 'womens')).toBe(true)
    expect(JSON.stringify(res.body)).not.toContain('"values"')

    const logs = await PartnerAccessLog.query()
      .where({ grantId: grant.id, action: 'sizes' })
      .count()

    expect(Number(logs)).toBe(1)
    expect((await MeasurementGrant.query().findOrFail(grant.id)).lastUsedAt).toBeTruthy()
  })

  it("fits a partner's own chart", async () => {
    const { shop, token } = await linked()

    const res = await apiRequest(app)
      .post('/api/partner/v1/user/fit')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)
      .send({
        category: 'dress',
        system: 'UK',
        rows: [
          { label: '10', ranges: { bust: [84, 88], waist: [66, 70], hip: [92, 96] } },
          { label: '12', ranges: { bust: [88, 92], waist: [70, 74], hip: [96, 100] } },
          { label: '14', ranges: { bust: [92, 96], waist: [74, 78], hip: [100, 104] } },
        ],
      })

    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({ category: 'dress', system: 'UK', size: '12' })
  })

  it('validates the request', async () => {
    const { shop, token } = await linked()
    const call = (path: string) =>
      apiRequest(app).get(path).set('Authorization', shop.basic).set('X-Itta-Grant', token)

    expect((await call('/api/partner/v1/user/sizes?categories=cape')).status).toBe(422)
    expect((await call('/api/partner/v1/user/sizes?fit=kids')).status).toBe(422)

    const badChart = await apiRequest(app)
      .post('/api/partner/v1/user/fit')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)
      .send({ category: 'dress', rows: [{ label: 'M', ranges: { elbow: [1, 2] } }] })

    expect(badChart.status).toBe(422)
  })

  it('refuses a grant without the sizes scope or without a token', async () => {
    const { shop, token } = await linked(['measurements'])

    const res = await apiRequest(app)
      .get('/api/partner/v1/user/sizes')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)

    expect(res.status).toBe(403)

    const anonymous = await apiRequest(app)
      .get('/api/partner/v1/user/sizes')
      .set('Authorization', shop.basic)

    expect(anonymous.status).toBe(401)
  })

  it('releases raw measurements only under the measurements scope', async () => {
    const { shop, token } = await linked(['sizes', 'measurements'])

    const res = await apiRequest(app)
      .get('/api/partner/v1/user/measurements')
      .set('Authorization', shop.basic)
      .set('X-Itta-Grant', token)

    expect(res.status).toBe(200)
    expect(res.body.data.profileLabel).toBeUndefined()
    expect(res.body.data.zones).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ category: 'torso', values: { bust: 90, waist: 72, hip: 97 } }),
      ]),
    )

    const sizesOnly = await linked(['sizes'])
    const refused = await apiRequest(app)
      .get('/api/partner/v1/user/measurements')
      .set('Authorization', sizesOnly.shop.basic)
      .set('X-Itta-Grant', sizesOnly.token)

    expect(refused.status).toBe(403)
  })
})
