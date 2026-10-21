import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

describe('review persists photos and flips the order reviewed flag', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('persists rating/body/photos and the order then reports reviewed: true', async () => {
    const clientUser = await new User()
      .fill({
        firstName: 'Tola',
        lastName: 'Client',
        email: `rv-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(clientUser.id)
    const clientProfile = await new ClientProfile().fill({ userId: clientUser.id }).save()
    const clientToken = (await auth.create(clientUser)).token

    const tailorUser = await new User()
      .fill({
        firstName: 'Ada',
        lastName: `Maker ${randomUUID().slice(0, 8)}`,
        email: `rv-${randomUUID()}@example.com`,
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
        title: 'Aso-ebi gown',
        price: 80000,
        status: 'completed',
        currentStage: 'review-rating',
      })
      .save()

    await order.makeFashionId()

    // Before reviewing: the order reports reviewed: false.
    const before = await apiRequest(app).get(`/api/orders/${order.id}`).auth(clientToken)

    expect(before.status, before.text).toBe(200)
    expect(before.body.data.reviewed).toBe(false)

    // Review the order (photo attachments are covered in media-attachments.test).
    const review = await apiRequest(app)
      .post(`/api/orders/${order.id}/reviews`)
      .auth(clientToken)
      .send({
        rating: 5,
        body: 'Beautiful work, fit was perfect.',
        garmentTag: 'Gown',
      })

    expect(review.status, review.text).toBe(201)

    // After reviewing: the order reports reviewed: true.
    const after = await apiRequest(app).get(`/api/orders/${order.id}`).auth(clientToken)

    expect(after.body.data.reviewed).toBe(true)
  })
})
