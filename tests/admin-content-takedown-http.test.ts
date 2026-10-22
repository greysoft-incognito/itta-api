import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { OrderReview } from 'src/app/models/OrderReview'
import { Report } from 'src/app/models/Report'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { randomUUID } from 'node:crypto'
import { recomputeProviderRating } from 'src/app/support/reliability'

const userIds: string[] = []
const orderIds: string[] = []

async function makeUser(role: 'client' | 'tailor' | 'admin') {
  const user = await new User()
    .fill({
      firstName: 'Ct',
      lastName: role,
      email: `ct-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  let profileId: string | null = null

  if (role === 'tailor')
    profileId = (
      await new TailorProfile()
        .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
        .save()
    ).id

  if (role === 'client') profileId = (await new ClientProfile().fill({ userId: user.id }).save()).id

  return { user, profileId, token: (await auth.create(user)).token }
}

describe('Admin content takedown HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) {
      await OrderReview.query().where({ orderId: id }).delete()
      await Job.query().where({ id }).delete()
    }
    for (const id of userIds) {
      await Report.query().where({ reporterId: id }).delete()
      await SewRequest.query().where({ userId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    orderIds.length = userIds.length = 0
  })

  it('takes down a reported sew-post (hides it + actions the report), then restores it', async () => {
    const client = await makeUser('client')
    const reporter = await makeUser('client')
    const admin = await makeUser('admin')

    const post = await apiRequest(app)
      .post('/api/sew-posts')
      .auth(client.token)
      .send({
        body: 'Ankara gown needed for a gala.',
        tags: ['Ankara'],
        budget: { kind: 'fixed', amount: 40000 },
      })
    const postId = post.body.data.id

    // visible publicly
    expect(
      (await apiRequest(app).get('/api/sew-posts')).body.data.some(
        (p: { id: string }) => p.id === postId,
      ),
    ).toBe(true)
    expect((await apiRequest(app).get(`/api/sew-posts/${postId}`)).status).toBe(200)

    // reported
    const report = await apiRequest(app)
      .post('/api/reports')
      .auth(reporter.token)
      .send({ targetType: 'sew-post', targetId: postId, reason: 'scam' })
    const reportId = report.body.data.id

    // taken down → gone from public list + detail 404, and the report is actioned
    const down = await apiRequest(app)
      .post(`/api/admin/content/sew-post/${postId}/takedown`)
      .auth(admin.token)
      .send({ reason: 'Scam post' })

    expect([200, 201]).toContain(down.status)
    expect(
      (await apiRequest(app).get('/api/sew-posts')).body.data.some(
        (p: { id: string }) => p.id === postId,
      ),
    ).toBe(false)
    expect((await apiRequest(app).get(`/api/sew-posts/${postId}`)).status).toBe(404)
    const actioned = await Report.query().findOrFail(reportId)

    expect(actioned.status).toBe('actioned')

    // restored → visible again
    const up = await apiRequest(app)
      .post(`/api/admin/content/sew-post/${postId}/restore`)
      .auth(admin.token)

    expect([200, 201]).toContain(up.status)
    expect((await apiRequest(app).get(`/api/sew-posts/${postId}`)).status).toBe(200)
  })

  it('takes down a review and recomputes the tailor rating', async () => {
    const client = await makeUser('client')
    const tailor = await makeUser('tailor')
    const admin = await makeUser('admin')

    const order = await createOrder({
      title: 'Order',
      price: 30000,
      clientProfileId: client.profileId,
      tailorProfileId: tailor.profileId!,
      clientName: 'Ct client',
      providerName: 'Ct tailor',
      promisedDays: 10,
    })

    orderIds.push(order.id)
    const review = await new OrderReview()
      .fill({
        orderId: order.id,
        providerId: tailor.profileId!,
        rating: 5,
        body: 'Great',
        clientName: 'Ct client',
        clientInitials: 'CC',
      })
      .save()

    await recomputeProviderRating(tailor.profileId!)
    expect(Number((await TailorProfile.query().findOrFail(tailor.profileId!)).rating)).toBe(5)

    const down = await apiRequest(app)
      .post(`/api/admin/content/review/${review.id}/takedown`)
      .auth(admin.token)
      .send({})

    expect([200, 201]).toContain(down.status)
    // the rating drops (only review removed) and it's hidden from the tailor's list
    expect(Number((await TailorProfile.query().findOrFail(tailor.profileId!)).rating)).toBe(0)
    const list = await apiRequest(app).get(`/api/tailors/${tailor.profileId}/reviews`)

    expect(list.body.data.some((r: { id: string }) => r.id === review.id)).toBe(false)
  })

  it('validates the content type and gates on content.takedown', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    expect(
      (
        await apiRequest(app)
          .post('/api/admin/content/widget/x/takedown')
          .auth(admin.token)
          .send({})
      ).status,
    ).toBe(422)
    expect(
      (
        await apiRequest(app)
          .post(`/api/admin/content/sew-post/${randomUUID()}/takedown`)
          .auth(member.token)
          .send({})
      ).status,
    ).toBe(403)
  })
})
