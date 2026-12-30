import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Design } from 'src/app/models/Design'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Media } from 'src/app/models/Media'
import NameOrdersAfterRequestedDesignMigration from 'src/database/migrations/20261230160000_name_orders_after_requested_design'
import { SewRequest } from 'src/app/models/SewRequest'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const orderIds: string[] = []

async function user(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Ada',
      lastName: role === 'tailor' ? 'Maker' : 'Buyer',
      email: `links-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile()
          .fill({ userId: model.id, specialisms: [], rating: 0, reviewCount: 0 })
          .save()
      : await new ClientProfile().fill({ userId: model.id }).save()

  await verifyKyc(model.id)

  return { id: model.id, profileId: profile.id, token: (await auth.create(model)).token }
}

function design(ownerId: string, attributes: Record<string, unknown> = {}) {
  return new Design()
    .fill({
      userId: ownerId,
      title: 'Ivory senator',
      price: 40000,
      imageUrl: 'https://cdn.example/senator.webp',
      ...attributes,
    })
    .save()
}

async function sendRequest(token: string, providerId: string, designReference: object) {
  const res = await apiRequest(app)
    .post('/api/sew-requests')
    .auth(token)
    .send({
      providerId,
      designReference,
      fabricHandling: 'own-fabric',
      budget: { kind: 'fixed', amount: 30000 },
    })

  expect(res.status, res.text).toBe(201)

  return res.body.data
}

async function accept(token: string, requestId: string): Promise<string> {
  const res = await apiRequest(app).patch(`/api/tailor/inbox/${requestId}/accept`).auth(token)

  expect(res.status, res.text).toBe(200)
  orderIds.push(res.body.data.orderId)

  return res.body.data.orderId
}

describe('Sew request and order links', () => {
  afterEach(async () => {
    for (const id of orderIds.splice(0)) await Job.query().where({ id }).delete()

    for (const id of userIds.splice(0)) {
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await SewRequest.query().where({ userId: id }).delete()
      await UserNotification.query().where({ userId: id }).delete()
      await Media.query().where({ ownerId: id }).delete()
      await User.query().where({ id }).delete()
    }
  })

  it('names and pictures the order after the requested design for both sides', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const senator = await design(tailor.id)
    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'catalog',
      designId: senator.id,
    })

    expect(request.design).toEqual({
      id: senator.id,
      title: 'Ivory senator',
      imageUrl: 'https://cdn.example/senator.webp',
    })

    const inbox = await apiRequest(app).get('/api/tailor/inbox').auth(tailor.token)

    expect(inbox.body.data[0].designSummary).toBe('Ivory senator')
    expect(inbox.body.data[0].design.imageUrl).toBe('https://cdn.example/senator.webp')

    const orderId = await accept(tailor.token, request.id)

    for (const token of [client.token, tailor.token]) {
      const list = await apiRequest(app).get('/api/orders').auth(token)
      const detail = await apiRequest(app).get(`/api/orders/${orderId}`).auth(token)

      for (const order of [list.body.data[0], detail.body.data]) {
        expect(order.id).toBe(orderId)
        expect(order.title).toBe('Ivory senator')
        expect(order.imageUrl).toBe('https://cdn.example/senator.webp')
      }
    }
  })

  it('resolves a design requested by its Fashion ID', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const senator = await design(tailor.id)
    const fashionId = await senator.makeFashionId()
    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'fashion-id',
      fashionId: fashionId.value.toLowerCase(),
    })

    expect(request.design.title).toBe('Ivory senator')
  })

  it("keeps the client's reference photos and ignores other people's uploads", async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const upload = (ownerId: string) =>
      new Media()
        .fill({
          ownerId,
          disk: 'local',
          objectKey: `uploads/${randomUUID()}.webp`,
          url: 'http://localhost/ref.webp',
          mimeType: 'image/webp',
          byteSize: 10,
          checksum: randomUUID(),
          purpose: 'design',
          status: 'pending',
        })
        .save()
    const own = await upload(client.id)
    const foreign = await upload(tailor.id)

    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'upload',
      photos: [own.id],
    })
    const other = await sendRequest(client.token, tailor.profileId, {
      kind: 'upload',
      photos: [foreign.id, 'not-a-media-id'],
    })

    expect(request.design.imageUrl).toEqual(expect.any(String))
    expect((await Media.query().find(own.id))!.status).toBe('attached')
    expect(other.design).toBeNull()
  })

  it('leaves an order with nothing to show without a picture', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const request = await sendRequest(client.token, tailor.profileId, { kind: 'catalog' })
    const orderId = await accept(tailor.token, request.id)
    const order = await apiRequest(app).get(`/api/orders/${orderId}`).auth(client.token)

    expect(order.body.data.title).toBe('Custom sew order')
    expect(order.body.data.imageUrl).toBeNull()
  })

  it('pictures an order from a sew post with the post photo', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const post = await new SewRequest()
      .fill({
        userId: client.id,
        body: 'Lace gown',
        budgetKind: 'open',
        images: ['https://cdn.example/lace.webp'],
        status: 'closed',
      })
      .save()
    const order = await new Job()
      .fill({
        title: 'Lace gown',
        status: 'active',
        postId: post.id,
        clientId: client.profileId,
        providerId: tailor.profileId,
      })
      .save()

    orderIds.push(order.id)

    const res = await apiRequest(app).get(`/api/orders/${order.id}`).auth(client.token)

    expect(res.body.data.imageUrl).toBe('https://cdn.example/lace.webp')
  })

  it('gives the client the tailor profile and the order of a request', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'description',
      description: 'Navy kaftan',
    })

    expect(request.tailorId).toBe(tailor.profileId)
    expect(request.orderId).toBeNull()

    const orderId = await accept(tailor.token, request.id)
    const list = await apiRequest(app).get('/api/sew-requests').auth(client.token)

    expect(list.body.data[0]).toMatchObject({
      tailorId: tailor.profileId,
      tailorName: 'Ada Maker',
      orderId,
    })
    await apiRequest(app).get(`/api/tailors/${list.body.data[0].tailorId}`).expect(200)
  })

  it('links request notifications to a page of the recipient, older ones included', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'description',
      description: 'Navy kaftan',
    })

    // Notifications stored before requests recorded a side.
    await new UserNotification()
      .fill({
        userId: tailor.id,
        type: 'REQUEST_NEW',
        title: 'New sew request',
        description: 'A client sent you a direct sew request.',
        recipientRole: 'tailor',
        meta: { requestId: request.id },
      })
      .save()
    await apiRequest(app)
      .patch(`/api/tailor/inbox/${request.id}/reply`)
      .auth(tailor.token)
      .send({ message: 'Which fabric?' })
      .expect(200)

    const forTailor = await apiRequest(app).get('/api/notifications').auth(tailor.token)
    const forClient = await apiRequest(app).get('/api/notifications').auth(client.token)
    const hrefs = forTailor.body.data
      .filter((n: { type: string }) => n.type === 'REQUEST_NEW')
      .map((n: { href: string }) => n.href)

    expect(hrefs).toEqual([`/tailor/requests/${request.id}`, `/tailor/requests/${request.id}`])
    expect(forClient.body.data[0].href).toBe('/client/my-requests?tab=direct')
  })

  it("lists a tailor's published designs by profile id", async () => {
    const tailor = await user('tailor')
    const other = await user('tailor')

    await design(tailor.id)
    await design(tailor.id, { title: 'Old', archived: true })
    await design(other.id, { title: 'Not theirs' })

    const titles = async (request: { send?: unknown }) =>
      ((await request) as never as { body: { data: { title: string }[] } }).body.data
        .map((d) => d.title)
        .sort()
    const path = `/api/tailors/${tailor.profileId}/designs`

    expect(await titles(apiRequest(app).get(path))).toEqual(['Ivory senator'])
    expect(await titles(apiRequest(app).get(path).auth(tailor.token))).toEqual([
      'Ivory senator',
      'Old',
    ])
    await apiRequest(app).get(`/api/tailors/${randomUUID()}/designs`).expect(404)
  })

  it('renames existing orders after the design they were requested from', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const senator = await design(tailor.id)
    const request = await sendRequest(client.token, tailor.profileId, {
      kind: 'catalog',
      designId: senator.id,
    })
    const orderId = await accept(tailor.token, request.id)

    await Job.query().where({ id: orderId }).update({ title: 'Custom sew order' })
    await new NameOrdersAfterRequestedDesignMigration().done('up')

    expect((await Job.query().find(orderId))!.title).toBe('Ivory senator')
  })
})
