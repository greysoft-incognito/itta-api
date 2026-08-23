import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { SupportTicket } from 'src/app/models/SupportTicket'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const user = await new User()
    .fill({
      firstName: role === 'admin' ? 'Mod' : 'Help',
      lastName: 'Seeker',
      email: `sup-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()
  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

describe('Support tickets HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await SupportTicket.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('submits each kind, lists them owner-scoped, and validates input', async () => {
    const me = await makeUser('client')
    const other = await makeUser('client')

    // a help question
    const question = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({
        kind: 'question',
        subject: 'Cannot find my order',
        message: 'Where do I see past orders?',
        category: 'orders',
      })
    expect(question.status, question.text).toBe(201)
    expect(question.body.data).toMatchObject({
      kind: 'question',
      status: 'open',
      subject: 'Cannot find my order',
    })

    // a product rating (score required, message optional)
    const rating = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({ kind: 'rating', rating: 5 })
    expect(rating.status, rating.text).toBe(201)
    expect(rating.body.data).toMatchObject({ kind: 'rating', rating: 5 })

    // a non-rating kind requires a message
    const noMessage = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({ kind: 'problem' })
    expect(noMessage.status).toBe(422)

    // a rating requires a score
    const noScore = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({ kind: 'rating' })
    expect(noScore.status).toBe(422)

    // an unknown kind is rejected
    const badKind = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({ kind: 'spam', message: 'x' })
    expect(badKind.status).toBe(422)

    // the list is scoped to the owner
    const mine = await apiRequest(app).get('/api/me/support').auth(me.token)
    expect(mine.status, mine.text).toBe(200)
    expect(mine.body.data).toHaveLength(2)

    const theirs = await apiRequest(app).get('/api/me/support').auth(other.token)
    expect(theirs.body.data).toHaveLength(0)

    // another user cannot read my ticket
    const forbidden = await apiRequest(app)
      .get(`/api/me/support/${question.body.data.id}`)
      .auth(other.token)
    expect(forbidden.status).toBe(403)
  })

  it('lets an admin triage a ticket and gates the admin routes', async () => {
    const me = await makeUser('client')
    const admin = await makeUser('admin')

    const created = await apiRequest(app)
      .post('/api/me/support')
      .auth(me.token)
      .send({ kind: 'problem', subject: 'Checkout fails', message: 'Card declined repeatedly.' })
    const ticketId = created.body.data.id

    // a non-admin cannot reach the admin routes
    const blocked = await apiRequest(app).get('/api/admin/support').auth(me.token)
    expect(blocked.status).toBe(403)

    // the admin sees the ticket and resolves it with a response
    const list = await apiRequest(app).get('/api/admin/support').auth(admin.token)
    expect(list.status, list.text).toBe(200)
    expect(list.body.data.some((t: { id: string }) => t.id === ticketId)).toBe(true)

    const updated = await apiRequest(app)
      .patch(`/api/admin/support/${ticketId}`)
      .auth(admin.token)
      .send({ status: 'resolved', response: 'Fixed on our end — please retry.' })
    expect(updated.status, updated.text).toBe(200)
    expect(updated.body.data).toMatchObject({
      status: 'resolved',
      response: 'Fixed on our end — please retry.',
    })

    // an empty update is rejected; an invalid status is rejected
    const empty = await apiRequest(app)
      .patch(`/api/admin/support/${ticketId}`)
      .auth(admin.token)
      .send({})
    expect(empty.status).toBe(422)
    const badStatus = await apiRequest(app)
      .patch(`/api/admin/support/${ticketId}`)
      .auth(admin.token)
      .send({ status: 'nope' })
    expect(badStatus.status).toBe(422)

    // the owner sees the resolution reflected on their ticket
    const refetched = await apiRequest(app).get(`/api/me/support/${ticketId}`).auth(me.token)
    expect(refetched.body.data.status).toBe('resolved')
  })
})
