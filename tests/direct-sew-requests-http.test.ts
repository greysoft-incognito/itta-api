import { afterEach, describe, expect, it } from 'vitest'

import { TailorProfile } from 'src/app/models/TailorProfile'
import { Address } from 'src/app/models/Address'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Job } from 'src/app/models/Job'
import { OrderMilestone } from 'src/app/models/OrderMilestone'
import { Hash } from '@arkstack/common'
import { Measurement } from 'src/app/models/Measurement'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []

async function user(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Esther' : 'Olamide',
      lastName: role === 'tailor' ? 'Maker' : 'Adigun',
      email: `dsr-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  // Tailors always have a TailorProfile; the request references it by id.
  const tailorProfileId =
    role === 'tailor'
      ? (
          await new TailorProfile()
            .fill({ userId: model.id, specialisms: [], rating: 0, reviewCount: 0 })
            .save()
        ).id
      : undefined

  if (role === 'client') await new ClientProfile().fill({ userId: model.id }).save()

  await verifyKyc(model.id)

  return { model, token: (await auth.create(model)).token, tailorProfileId }
}

async function defaultProfile(clientId: string) {
  const profile = await new Measurement()
    .fill({
      userId: clientId,
      label: 'Current',
      isDefault: true,
      unitPreference: 'cm',
      values: { shoulder: 43, bust: 92, waist: 74, hip: 98 }, // 4/26 zones = 15%
    })
    .save()

  return profile
}

describe('Direct sew requests HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await Measurement.query().where({ userId: id }).delete()
      await UserNotification.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it.each(['market-purchase', 'own-fabric', 'tailor-sources'])(
    'accepts the %s fabric choice',
    async (fabricHandling) => {
      const client = await user('client')
      const tailor = await user('tailor')

      const created = await apiRequest(app)
        .post('/api/sew-requests')
        .auth(client.token)
        .send({
          providerId: tailor.tailorProfileId!,
          designReference: { kind: 'description', description: 'Kaftan' },
          fabricHandling,
          budget: { kind: 'fixed', amount: 40000 },
        })

      expect(created.status, created.text).toBe(201)
      expect(created.body.data.fabricHandling).toBe(fabricHandling)
    },
  )

  it('creates with a measurement snapshot, surfaces it in the tailor inbox, and runs the state machine', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const profile = await defaultProfile(client.model.id)

    // create
    const created = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.tailorProfileId!,
        designReference: {
          kind: 'description',
          description: 'Royal agbada, burgundy, gold embroidery',
        },
        measurementProfileId: profile.id,
        fabricHandling: 'tailor-sources',
        budget: { kind: 'fixed', amount: 65000 },
        desiredDeliveryDate: '2026-08-01',
        notes: "For my brother's wedding.",
      })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.status).toBe('pending')
    expect(created.body.data.fashionId).toMatch(/^ITT-P-/)
    expect(created.body.data.budget).toEqual({ kind: 'fixed', amount: 65000 })
    // measurement snapshot captured at creation
    expect(created.body.data.measurementSnapshot.completeness).toBe(15)
    expect(created.body.data.measurementSnapshot.values).toMatchObject({ shoulder: 43, bust: 92 })
    const requestId = created.body.data.id

    // editing the profile later must NOT change the snapshot
    await apiRequest(app)
      .patch(`/api/measurements/${profile.id}/zones`)
      .auth(client.token)
      .send({ values: { sleeve: 60, inseam: 78 } })
    const stillSnapshot = await apiRequest(app)
      .get(`/api/sew-requests/${requestId}`)
      .auth(client.token)

    expect(stillSnapshot.body.data.measurementSnapshot.completeness).toBe(15)

    // tailor inbox shows it as "new" with flattened fields
    const inbox = await apiRequest(app).get('/api/tailor/inbox').auth(tailor.token)

    expect(inbox.status, inbox.text).toBe(200)
    const item = inbox.body.data.find((i: { id: string }) => i.id === requestId)

    expect(item).toBeDefined()
    expect(item.status).toBe('new')
    expect(item.clientName).toBe('Olamide Adigun')
    expect(item.clientInitials).toBe('OA')
    expect(item.designSummary).toBe('Royal agbada, burgundy, gold embroidery')
    expect(item.budget).toBe(65000)
    expect(item.fabricHandling).toBe('tailor-sources')
    expect(item.measurementCompletion).toBe(15)

    // reply (with questions) keeps it pending but marks it "replied"
    const replied = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/reply`)
      .auth(tailor.token)
      .send({ message: 'Do you have the fabric or should I source it?' })

    expect(replied.status, replied.text).toBe(200)
    expect(replied.body.data.status).toBe('replied')
    expect(replied.body.data.replyMessage).toBe('Do you have the fabric or should I source it?')

    // accept transitions to accepted
    const accepted = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailor.token)

    expect(accepted.body.data.status).toBe('accepted')

    // a second accept is rejected by the state machine
    const again = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailor.token)

    expect(again.status).toBe(422)

    // client cannot cancel an accepted request
    const cancel = await apiRequest(app)
      .patch(`/api/sew-requests/${requestId}/cancel`)
      .auth(client.token)

    expect(cancel.status).toBe(422)
  })

  it('notifies the tailor on create and the client on response, crediting the tailor', async () => {
    const client = await user('client')
    const tailor = await user('tailor')

    const created = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.tailorProfileId!,
        designReference: { kind: 'description', description: 'Lace gown, ivory' },
        fabricHandling: 'tailor-sources',
        budget: { kind: 'open' },
      })

    expect(created.status, created.text).toBe(201)
    const requestId = created.body.data.id

    // the targeted tailor is notified a request arrived
    const inboxNotes = (
      await UserNotification.query().where({ userId: tailor.model.id, type: 'REQUEST_NEW' }).get()
    ).all()

    expect(inboxNotes).toHaveLength(1)

    // an open budget has no price yet, so the tailor must quote one to accept
    const unquoted = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailor.token)

    expect(unquoted.status).toBe(422)

    // tailor accepts → client is notified, and the tailor's "respond" quest is claimable
    const accepted = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailor.token)
      .send({ price: 52000 })

    expect(accepted.status, accepted.text).toBe(200)
    expect(accepted.body.data.status).toBe('accepted')

    const clientNotes = (
      await UserNotification.query()
        .where({ userId: client.model.id, type: 'REQUEST_ACCEPTED' })
        .get()
    ).all()

    expect(clientNotes).toHaveLength(1)

    const gam = await apiRequest(app).get('/api/me/gamification').auth(tailor.token)

    expect(gam.body.data.claimable).toContain('fx-d-respond')
  })

  it('validates references and ownership', async () => {
    const client = await user('client')
    const otherClient = await user('client')
    const tailor = await user('tailor')

    // providerId must be an actual tailor
    const badTailor = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: otherClient.model.id,
        designReference: { kind: 'description', description: 'x' },
        fabricHandling: 'own-fabric',
        budget: { kind: 'open' },
      })

    expect(badTailor.status).toBe(422)

    // measurement profile must belong to the requesting client
    const foreignProfile = await defaultProfile(otherClient.model.id)
    const badProfile = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.tailorProfileId!,
        designReference: { kind: 'description', description: 'x' },
        measurementProfileId: foreignProfile.id,
        fabricHandling: 'own-fabric',
        budget: { kind: 'open' },
      })

    expect(badProfile.status).toBe(422)

    // a fixed budget requires an amount
    const badBudget = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.tailorProfileId!,
        designReference: { kind: 'description', description: 'x' },
        fabricHandling: 'own-fabric',
        budget: { kind: 'fixed' },
      })

    expect(badBudget.status).toBe(422)

    // a valid request, then another client cannot view it
    const ok = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.tailorProfileId!,
        designReference: { kind: 'description', description: 'ok' },
        fabricHandling: 'own-fabric',
        budget: { kind: 'open' },
      })

    expect(ok.status, ok.text).toBe(201)
    const forbidden = await apiRequest(app)
      .get(`/api/sew-requests/${ok.body.data.id}`)
      .auth(otherClient.token)

    expect(forbidden.status).toBe(403)
  })

  it('stores the shipping destination of a diaspora request and shows it to both sides', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const body = {
      providerId: tailor.tailorProfileId!,
      designReference: { kind: 'description', description: 'Lined wool agbada' },
      fabricHandling: 'tailor-sources',
      budget: { kind: 'fixed', amount: 40000 },
    }

    const created = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({ ...body, shipping: { international: true, country: 'United Kingdom' } })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.shipping).toEqual({ international: true, country: 'United Kingdom' })

    const shown = await apiRequest(app)
      .get(`/api/sew-requests/${created.body.data.id}`)
      .auth(client.token)

    expect(shown.body.data.shipping.country).toBe('United Kingdom')

    const inbox = await apiRequest(app).get('/api/tailor/inbox').auth(tailor.token)
    const item = inbox.body.data.find((i: { id: string }) => i.id === created.body.data.id)

    expect(item.shipping).toEqual({ international: true, country: 'United Kingdom' })

    const local = await apiRequest(app).post('/api/sew-requests').auth(client.token).send(body)

    expect(local.body.data.shipping).toBeNull()

    await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({ ...body, shipping: { international: true, country: ' ' } })
      .expect(422)
  })

  it('carries the chosen delivery address onto the order it becomes', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const stranger = await user('client')
    const address = await apiRequest(app).post('/api/me/addresses').auth(client.token).send({
      recipientName: 'Olamide Adigun',
      phone: '08030000000',
      line1: '12 Marina',
      city: 'Lagos',
      state: 'Lagos',
    })
    const body = {
      providerId: tailor.tailorProfileId!,
      designReference: { kind: 'description', description: 'Kaftan with delivery' },
      fabricHandling: 'tailor-sources',
      budget: { kind: 'fixed', amount: 30000 },
    }

    await apiRequest(app)
      .post('/api/sew-requests')
      .auth(stranger.token)
      .send({ ...body, deliveryAddressId: address.body.data.id })
      .expect(422)

    const created = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({ ...body, deliveryAddressId: address.body.data.id })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.deliveryAddressId).toBe(address.body.data.id)

    await apiRequest(app)
      .patch(`/api/tailor/inbox/${created.body.data.id}/accept`)
      .auth(tailor.token)
      .expect(200)

    const request = await DirectSewRequest.query().find(created.body.data.id)
    const order = await Job.query().find(String(request!.orderId))

    try {
      expect(order!.deliveryAddressId).toBe(address.body.data.id)
      expect(order!.deliveryAddress).toMatchObject({ city: 'Lagos', line1: '12 Marina' })
      expect(Number(order!.deliveryFee)).toBeGreaterThan(0)
    } finally {
      await OrderMilestone.query().where({ orderId: order!.id }).delete()
      await DirectSewRequest.query().where({ id: request!.id }).delete()
      await order!.delete()
      await Address.query().where({ userId: client.model.id }).delete()
    }
  })
})
