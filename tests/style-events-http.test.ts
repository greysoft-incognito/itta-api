import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { StyleEvent } from 'src/app/models/StyleEvent'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const eventIds: string[] = []
const HOUR = 60 * 60 * 1000

async function user(role: 'admin' | 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Style',
      lastName: `${role} ${randomUUID().slice(0, 6)}`,
      email: `sty-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  const tailorProfileId =
    role === 'tailor'
      ? (
          await new TailorProfile()
            .fill({ userId: model.id, specialisms: [], rating: 4.5, reviewCount: 3 })
            .save()
        ).id
      : undefined

  if (role === 'client') {
    await new ClientProfile().fill({ userId: model.id }).save()
    await verifyKyc(model.id)
  }

  return { model, token: (await auth.create(model)).token, tailorProfileId }
}

function eventBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Style Day',
    tagline: 'Two days only',
    template: 'gold',
    startsAt: new Date(Date.now() - HOUR).toISOString(),
    endsAt: new Date(Date.now() + 24 * HOUR).toISOString(),
    published: true,
    styles: [
      {
        title: 'Flared gown',
        imageUrl: 'https://cdn/g.webp',
        originalPrice: 60000,
        eventPrice: 45000,
      },
      { title: 'Agbada', imageUrl: 'https://cdn/a.webp', originalPrice: 90000, eventPrice: 70000 },
    ],
    ...overrides,
  }
}

async function createEvent(token: string, overrides: Record<string, unknown> = {}) {
  const res = await apiRequest(app)
    .post('/api/admin/style-events')
    .auth(token)
    .send(eventBody(overrides))

  expect(res.status, res.text).toBe(201)
  eventIds.push(res.body.data.id)

  return res.body.data
}

describe('Style Day events HTTP', () => {
  afterEach(async () => {
    for (const id of eventIds.splice(0)) await StyleEvent.query().where({ id }).delete()
    for (const id of userIds) {
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await UserNotification.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('lets an admin create, list, replace and delete events', async () => {
    const admin = await user('admin')
    const event = await createEvent(admin.token)

    expect(event.status).toBe('live')
    expect(event.template).toBe('gold')
    expect(event.styles.map((s: { title: string }) => s.title)).toEqual(['Flared gown', 'Agbada'])
    expect(event.styles[0].participantCount).toBe(0)

    const list = await apiRequest(app).get('/api/admin/style-events').auth(admin.token)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data.some((e: { id: string }) => e.id === event.id)).toBe(true)

    const [gown] = event.styles
    const replaced = await apiRequest(app)
      .put(`/api/admin/style-events/${event.id}`)
      .auth(admin.token)
      .send(
        eventBody({
          title: 'Style Weekend',
          published: false,
          styles: [{ ...gown, eventPrice: 40000 }],
        }),
      )

    expect(replaced.status, replaced.text).toBe(200)
    expect(replaced.body.data.status).toBe('draft')
    expect(replaced.body.data.styles).toHaveLength(1)
    expect(replaced.body.data.styles[0].id).toBe(gown.id)
    expect(replaced.body.data.styles[0].eventPrice).toBe(40000)

    await apiRequest(app)
      .post('/api/admin/style-events')
      .auth(admin.token)
      .send(
        eventBody({ styles: [{ title: 'X', imageUrl: 'u', originalPrice: 100, eventPrice: 100 }] }),
      )
      .expect(422)
    await apiRequest(app)
      .post('/api/admin/style-events')
      .auth(admin.token)
      .send(eventBody({ endsAt: new Date(Date.now() - 2 * HOUR).toISOString() }))
      .expect(422)

    await apiRequest(app)
      .delete(`/api/admin/style-events/${event.id}`)
      .auth(admin.token)
      .expect(200)
    await apiRequest(app).get(`/api/admin/style-events/${event.id}`).auth(admin.token).expect(404)
  })

  it('shows live events and lets tailors join and leave a style', async () => {
    const admin = await user('admin')
    const tailor = await user('tailor')
    const client = await user('client')
    const event = await createEvent(admin.token)
    const draft = await createEvent(admin.token, { published: false })
    const [gown] = event.styles
    const path = `/api/style-events/${event.id}/styles/${gown.id}`

    const live = await apiRequest(app).get('/api/style-events/live')

    expect(live.status, live.text).toBe(200)
    const ids = live.body.data.map((e: { id: string }) => e.id)

    expect(ids).toContain(event.id)
    expect(ids).not.toContain(draft.id)

    await apiRequest(app).post(`${path}/participation`).auth(client.token).expect(403)

    const joined = await apiRequest(app).post(`${path}/participation`).auth(tailor.token)

    expect(joined.status, joined.text).toBe(201)
    expect(joined.body.data.style.participating).toBe(true)
    expect(joined.body.data.style.participantCount).toBe(1)
    expect(joined.body.data.style.participants[0]).toMatchObject({
      id: tailor.tailorProfileId,
      rating: 4.5,
      reviewCount: 3,
    })

    const publicView = await apiRequest(app).get(path)

    expect(publicView.body.data.style.participants).toHaveLength(1)
    expect(publicView.body.data.style.participating).toBeUndefined()
    expect(publicView.body.data.event.styles[0].participantCount).toBe(1)

    const left = await apiRequest(app).delete(`${path}/participation`).auth(tailor.token)

    expect(left.body.data.style.participating).toBe(false)
    expect(left.body.data.style.participantCount).toBe(0)

    await apiRequest(app)
      .get(`/api/style-events/${draft.id}/styles/${draft.styles[0].id}`)
      .expect(404)
  })

  it('orders a style from a participating tailor at the event price', async () => {
    const admin = await user('admin')
    const tailor = await user('tailor')
    const outsider = await user('tailor')
    const client = await user('client')
    const event = await createEvent(admin.token)
    const [gown] = event.styles

    await apiRequest(app)
      .post(`/api/style-events/${event.id}/styles/${gown.id}/participation`)
      .auth(tailor.token)
      .expect(201)

    const body = (providerId: string) => ({
      providerId,
      designReference: { kind: 'description', description: 'Flared gown' },
      fabricHandling: 'provider-sources',
      budget: { kind: 'fixed', amount: 1 },
      styleEvent: { eventId: event.id, styleId: gown.id },
    })

    const created = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send(body(tailor.tailorProfileId!))

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.budget).toEqual({ kind: 'fixed', amount: 45000 })
    expect(created.body.data.styleEvent).toMatchObject({
      eventId: event.id,
      styleId: gown.id,
      eventTitle: 'Style Day',
      styleTitle: 'Flared gown',
      eventPrice: 45000,
    })

    const inbox = await apiRequest(app).get('/api/tailor/inbox').auth(tailor.token)
    const item = inbox.body.data.find((i: { id: string }) => i.id === created.body.data.id)

    expect(item.styleEvent.styleId).toBe(gown.id)
    expect(item.budget).toBe(45000)

    await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send(body(outsider.tailorProfileId!))
      .expect(422)

    await StyleEvent.query()
      .where({ id: event.id })
      .update({ endsAt: new Date(Date.now() - 60_000) })
    await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send(body(tailor.tailorProfileId!))
      .expect(422)
  })
})
