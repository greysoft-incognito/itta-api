import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Job } from 'src/app/models/Job'
import { OrderReview } from 'src/app/models/OrderReview'
import { PortfolioItem } from 'src/app/models/PortfolioItem'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { payOrder } from './helpers/sew-order-payment'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

/**
 * End-to-end journey HTTP
 *
 * One client and one tailor, both created through the real registration
 * endpoint, flowing through the full custom-sew lifecycle in a single continuous
 * run: register → publish portfolio → direct request → accept → order →
 * milestones → delivery → confirmation → review. Per-feature tests cover each
 * step in isolation with hand-built fixtures; this exercises the seams between
 * them (and the registration + profile-creation path, which nothing else hits
 * over HTTP) and checks that notifications and gamification accrue for both roles
 * across the journey.
 */
describe('End-to-end journey HTTP', () => {
  const userIds: string[] = []
  const orderIds: string[] = []

  let clientToken = ''
  let tailorToken = ''
  let clientUserId = ''
  let providerUserId = ''
  let tailorProfileId = ''

  async function register(role: 'client' | 'tailor') {
    const email = `e2e-${role}-${randomUUID()}@example.com`
    const res = await apiRequest(app)
      .post('/api/auth/register')
      .send({
        firstname: role === 'tailor' ? 'Folake' : 'Tunde',
        lastname: role === 'tailor' ? 'Maker' : 'Buyer',
        email,
        password: 'password123',
        password_confirmation: 'password123',
        role,
      })

    expect(res.status, res.text).toBe(201)
    expect(res.body.token).toBeTruthy()
    expect(res.body.role).toBe(role)
    userIds.push(res.body.data.id)

    await verifyKyc(res.body.data.id as string)

    return { token: res.body.token as string, userId: res.body.data.id as string }
  }

  beforeAll(async () => {
    const client = await register('client')

    clientToken = client.token
    clientUserId = client.userId

    const tailor = await register('tailor')

    tailorToken = tailor.token
    providerUserId = tailor.userId

    // Registration creates the role profile in the same transaction; read its id.
    const profile = await apiRequest(app).get('/api/me/profile').auth(tailorToken)

    expect(profile.status, profile.text).toBe(200)
    tailorProfileId = profile.body.data.id
    expect(tailorProfileId).toBeTruthy()
  })

  afterAll(async () => {
    for (const id of orderIds) {
      await OrderReview.query().where({ orderId: id }).delete()
      await Job.query().where({ id }).delete()
    }
    for (const id of userIds) {
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await PortfolioItem.query().where({ providerId: tailorProfileId }).delete()
      await UserNotification.query().where({ userId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = orderIds.length = 0
  })

  it('runs a full two-role custom-sew lifecycle through the API', async () => {
    // 1. Tailor publishes a portfolio piece.
    const piece = await apiRequest(app).post('/api/me/portfolio').auth(tailorToken).send({
      swatch: 'linear-gradient(#222,#ddd)',
      garmentTag: 'Agbada',
      caption: 'Signature agbada',
    })

    expect(piece.status, piece.text).toBe(201)

    // 2. Client sends a direct sew request to the tailor.
    const requested = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(clientToken)
      .send({
        providerId: tailorProfileId,
        designReference: { kind: 'description', description: 'Three-piece agbada, royal blue' },
        fabricHandling: 'provider-sources',
        budget: { kind: 'fixed', amount: 75000 },
        desiredDeliveryDate: '2026-09-01',
      })

    expect(requested.status, requested.text).toBe(201)
    const requestId = requested.body.data.id

    // …and the tailor is notified it landed in their inbox.
    const inboxNote = (
      await UserNotification.query().where({ userId: providerUserId, type: 'REQUEST_NEW' }).get()
    ).all()

    expect(inboxNote).toHaveLength(1)

    // 3. Tailor sees it in the inbox and accepts, which spins up an order.
    const inbox = await apiRequest(app).get('/api/tailor/inbox').auth(tailorToken)

    expect(inbox.body.data.some((i: { id: string }) => i.id === requestId)).toBe(true)

    const accepted = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailorToken)

    expect(accepted.body.data.status).toBe('accepted')

    const orders = await apiRequest(app).get('/api/orders').auth(tailorToken)

    expect(orders.body.data.length).toBeGreaterThanOrEqual(1)
    const orderId = orders.body.data[0].id

    orderIds.push(orderId)

    // The client is notified their request was accepted.
    const acceptNote = (
      await UserNotification.query().where({ userId: clientUserId, type: 'REQUEST_ACCEPTED' }).get()
    ).all()

    expect(acceptNote).toHaveLength(1)

    // The client pays, which starts the order.
    await payOrder(clientToken, orderId)

    // 4. Tailor advances the order through delivery.
    for (const stage of ['fabric-received', 'cutting-started', 'sewing-in-progress', 'delivered']) {
      const res = await apiRequest(app)
        .patch(`/api/orders/${orderId}/milestones`)
        .auth(tailorToken)
        .send({ stage })

      expect(res.status, res.text).toBe(200)
      expect(res.body.data.currentStage).toBe(stage)
    }
    // The client saw progress notifications along the way.
    const progress = (
      await UserNotification.query()
        .where({ userId: clientUserId, type: 'MILESTONE_UPDATED' })
        .get()
    ).all()

    expect(progress.length).toBeGreaterThanOrEqual(1)

    // 5. Client confirms receipt → the order completes.
    const received = await apiRequest(app)
      .patch(`/api/orders/${orderId}/received`)
      .auth(clientToken)

    expect(received.status, received.text).toBe(200)
    expect(received.body.data.status).toBe('completed')

    // The tailor is notified of completion and the milestone quest is claimable.
    const completeNote = (
      await UserNotification.query()
        .where({ userId: providerUserId, type: 'ORDER_COMPLETED' })
        .get()
    ).all()

    expect(completeNote).toHaveLength(1)
    const tailorGam = await apiRequest(app).get('/api/me/gamification').auth(tailorToken)

    expect(tailorGam.body.data.claimable).toContain('fx-d-milestone')

    // 6. Client leaves a five-star review → it updates the tailor's public aggregates.
    const review = await apiRequest(app)
      .post(`/api/orders/${orderId}/reviews`)
      .auth(clientToken)
      .send({ rating: 5, body: 'Impeccable tailoring, delivered on time.', garmentTag: 'Agbada' })

    expect(review.status, review.text).toBe(201)
    expect(review.body.data.rating).toBe(5)

    const publicProfile = await apiRequest(app).get(`/api/tailors/${tailorProfileId}`)

    expect(publicProfile.status, publicProfile.text).toBe(200)
    expect(Number(publicProfile.body.data.rating)).toBe(5)
    expect(Number(publicProfile.body.data.reviewCount)).toBe(1)
  })
})
