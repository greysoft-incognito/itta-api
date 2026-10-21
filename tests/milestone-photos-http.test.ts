import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Media } from 'src/app/models/Media'
import { OrderMilestone } from 'src/app/models/OrderMilestone'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

async function makeMedia(ownerId: string): Promise<Media> {
  const objectKey = `uploads/${ownerId}/${randomUUID()}.png`

  await Storage.disk('public').put(objectKey, Buffer.from('x'))

  return new Media()
    .fill({
      ownerId,
      disk: 'public',
      objectKey,
      url: `http://localhost:3000/${objectKey}`,
      mimeType: 'image/png',
      byteSize: 1,
      checksum: randomUUID(),
      purpose: 'attachment',
      status: 'pending',
      variants: {},
    })
    .save()
}

describe('milestone progress photos via attachments', () => {
  afterEach(async () => {
    for (const id of userIds) {
      for (const media of (await Media.query().where({ ownerId: id }).get()).all()) {
        await media.delete()
      }
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('attaches milestone photos on advance and serves resolved URLs on the order', async () => {
    const clientUser = await new User()
      .fill({
        firstName: 'Cli',
        lastName: `Ent ${randomUUID().slice(0, 8)}`,
        email: `ms-c-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(clientUser.id)
    const clientProfile = await new ClientProfile().fill({ userId: clientUser.id }).save()

    const tailorUser = await new User()
      .fill({
        firstName: 'Mak',
        lastName: `Er ${randomUUID().slice(0, 8)}`,
        email: `ms-m-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'tailor',
      })
      .save()

    userIds.push(tailorUser.id)
    const tailorProfile = await new TailorProfile()
      .fill({
        userId: tailorUser.id,
        specialisms: [],
        rating: 0,
        reviewCount: 0,
      })
      .save()
    const token = (await auth.create(tailorUser)).token

    const order = await new Job()
      .fill({
        clientId: clientProfile.id,
        providerId: tailorProfile.id,
        providerName: 'Maker',
        title: 'Kaftan',
        price: 40000,
        status: 'active',
        currentStage: 'request-accepted',
      })
      .save()

    await order.makeFashionId()
    await new OrderMilestone()
      .fill({
        orderId: order.id,
        stage: 'fabric-received',
        label: 'Fabric received',
        position: 1,
      })
      .save()

    const m1 = await makeMedia(tailorUser.id)

    const res = await apiRequest(app)
      .patch(`/api/orders/${order.id}/milestones`)
      .auth(token)
      .send({
        stage: 'fabric-received',
        note: 'Got the ankara',
        photos: [m1.id],
      })

    expect(res.status, res.text).toBe(200)

    const milestone = (res.body.data.milestones as { stage: string; photos: string[] }[]).find(
      (m) => m.stage === 'fabric-received',
    )

    expect(milestone?.photos, 'milestone photos served as resolved URLs').toHaveLength(1)
    expect(String(milestone?.photos[0])).toContain(m1.objectKey)

    expect((await Media.query().where({ id: m1.id }).first())?.getAttribute('status')).toBe(
      'attached',
    )
  })
})
