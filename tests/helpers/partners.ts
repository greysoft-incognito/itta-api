import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { Measurement } from 'src/app/models/Measurement'
import { MeasurementGrant } from 'src/app/models/MeasurementGrant'
import { MeasurementLinkCode } from 'src/app/models/MeasurementLinkCode'
import { PartnerClient } from 'src/app/models/PartnerClient'
import type { PartnerScope } from 'src/app/support/partners/scopes'
import { User } from 'src/app/models/User'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

/** Tracks what a partner API test creates so `cleanup` can remove it. */
export class PartnerFixtures {
  private userIds: string[] = []
  private partnerIds: string[] = []

  async client(values: Record<string, number> = { bust: 92, waist: 76, hip: 100 }) {
    const model = await new User()
      .fill({
        firstName: 'Linked',
        lastName: 'Client',
        email: `partner-api-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    this.userIds.push(model.id)
    await new ClientProfile().fill({ userId: model.id }).save()

    const measurement = await new Measurement()
      .fill({
        userId: model.id,
        label: 'Everyday',
        isDefault: true,
        unitPreference: 'cm',
        values,
      })
      .save()

    return { model, measurement, token: (await auth.create(model)).token }
  }

  async partner(allowedScopes: PartnerScope[] = ['sizes', 'measurements']) {
    const { partner, secret } = await PartnerClient.provision({
      name: 'Test Shop',
      slug: `shop-${randomUUID().slice(0, 8)}`,
      allowedScopes,
    })

    this.partnerIds.push(partner.id)

    return {
      partner,
      secret,
      basic: `Basic ${Buffer.from(`${partner.clientId}:${secret}`).toString('base64')}`,
    }
  }

  async cleanup() {
    for (const id of this.userIds.splice(0)) {
      await MeasurementGrant.query().where({ userId: id }).delete()
      await MeasurementLinkCode.query().where({ userId: id }).delete()
      await Measurement.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    for (const id of this.partnerIds.splice(0)) await PartnerClient.query().where({ id }).delete()
  }
}
