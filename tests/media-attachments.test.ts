import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Media } from 'src/app/models/Media'
import { MediaAttachment } from 'src/app/models/MediaAttachment'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { sweepMedia, syncMedia } from 'src/app/support/media'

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

describe('media attachments lifecycle', () => {
  afterEach(async () => {
    for (const id of userIds) {
      for (const media of (await Media.query().where({ ownerId: id }).get()).all()) {
        await media.delete()
      }
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  async function reviewableOrder() {
    const clientUser = await new User()
      .fill({
        firstName: 'Mia',
        lastName: 'Client',
        email: `m-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(clientUser.id)
    const clientProfile = await new ClientProfile().fill({ userId: clientUser.id }).save()
    const token = (await auth.create(clientUser)).token

    const tailorUser = await new User()
      .fill({
        firstName: 'Ada',
        lastName: `Maker ${randomUUID().slice(0, 8)}`,
        email: `c-${randomUUID()}@example.com`,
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

    const order = await new Job()
      .fill({
        clientId: clientProfile.id,
        providerId: tailorProfile.id,
        providerName: 'Ada Maker',
        title: 'Gown',
        price: 50000,
        status: 'completed',
        currentStage: 'review-rating',
      })
      .save()

    await order.makeFashionId()

    return { clientUser, token, order, tailorProfile }
  }

  it('attaches uploaded media by id and serializes resolved URLs', async () => {
    const { clientUser, token, order } = await reviewableOrder()
    const m1 = await makeMedia(clientUser.id)
    const m2 = await makeMedia(clientUser.id)

    const res = await apiRequest(app)
      .post(`/api/orders/${order.id}/reviews`)
      .auth(token)
      .send({
        rating: 5,
        body: 'Gorgeous, perfect fit.',
        photos: [m1.id, m2.id],
      })

    expect(res.status, res.text).toBe(201)
    expect(res.body.data.photos).toHaveLength(2)
    expect(String(res.body.data.photos[0])).toContain(m1.objectKey)

    // Media flipped to attached, and a pivot row exists for the review.
    expect((await Media.query().where({ id: m1.id }).first())?.getAttribute('status')).toBe(
      'attached',
    )
    const reviewId = String(res.body.data.id)

    expect(
      Number(
        await MediaAttachment.query()
          .where({ attachableType: 'OrderReview', attachableId: reviewId, collection: 'photos' })
          .count(),
      ),
    ).toBe(2)
  })

  it('drops a photo from the resource when its media is deleted (cascade)', async () => {
    const { clientUser, token, order, tailorProfile } = await reviewableOrder()
    const m1 = await makeMedia(clientUser.id)
    const m2 = await makeMedia(clientUser.id)

    await apiRequest(app)
      .post(`/api/orders/${order.id}/reviews`)
      .auth(token)
      .send({
        rating: 4,
        body: 'Lovely work overall.',
        photos: [m1.id, m2.id],
      })

    // Deleting a media cascades its attachment away.
    await m1.delete()
    expect(Number(await MediaAttachment.query().where({ mediaId: m1.id }).count())).toBe(0)

    const list = await apiRequest(app).get(`/api/tailors/${tailorProfile.id}/reviews`)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data[0].photos).toHaveLength(1)
  })

  it('GCs media that loses its last attachment on detach', async () => {
    const owner = await new User()
      .fill({
        firstName: 'Sole',
        lastName: 'Owner',
        email: `o-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(owner.id)
    const media = await makeMedia(owner.id)
    const attachableId = randomUUID()

    // Attach, then detach by re-syncing the same owner to an empty set.
    await syncMedia({
      attachableType: 'Widget',
      attachableId,
      collection: 'imgs',
      mediaIds: [media.id],
      ownerId: owner.id,
    })
    expect(await Media.query().where({ id: media.id }).first()).toBeTruthy()
    expect((await Media.query().where({ id: media.id }).first())?.getAttribute('status')).toBe(
      'attached',
    )

    await syncMedia({
      attachableType: 'Widget',
      attachableId,
      collection: 'imgs',
      mediaIds: [],
      ownerId: owner.id,
    })
    // Lost its last attachment → media (and file) GC'd.
    expect(await Media.query().where({ id: media.id }).first()).toBeNull()
    expect(Number(await MediaAttachment.query().where({ mediaId: media.id }).count())).toBe(0)
  })

  it('sweeps pending uploads past the TTL but keeps fresh ones', async () => {
    const owner = await new User()
      .fill({
        firstName: 'Pend',
        lastName: 'Owner',
        email: `p-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(owner.id)
    const fresh = await makeMedia(owner.id)
    const stale = await makeMedia(owner.id)

    // Backdate the stale upload beyond the TTL (avoids touching concurrent tests'
    // fresh media, which a future-dated sweep would wrongly collect).
    await Media.query()
      .where({ id: stale.id })
      .update({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })

    await sweepMedia(Date.now())

    expect(await Media.query().where({ id: fresh.id }).first(), 'fresh upload kept').toBeTruthy()
    expect(await Media.query().where({ id: stale.id }).first(), 'stale upload swept').toBeNull()
  })
})
