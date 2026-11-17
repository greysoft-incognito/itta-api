import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'

import { CuratorSubmission } from 'src/app/models/CuratorSubmission'
import { FashionDesigner } from 'src/app/models/FashionDesigner'
import { Hash } from '@arkstack/common'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const userIds: string[] = []
const designerIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Cur',
      lastName: role,
      email: `cs-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

async function curator(adminToken: string) {
  const { model, token } = await makeUser('client')

  await apiRequest(app).post(`/api/admin/users/${model.id}/curator`).auth(adminToken).send({})

  return { model, token }
}

describe('Curator submissions + designers HTTP (Phase 15)', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    for (const id of userIds) {
      await CuratorSubmission.query().where({ curatorUserId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
    }
    for (const id of designerIds) await FashionDesigner.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
    designerIds.length = 0
  })

  it('gates the curator surface to curators', async () => {
    const u = await makeUser('client')
    const res = await apiRequest(app).get('/api/me/curator/stats').auth(u.token)

    expect(res.status).toBe(403)
  })

  it('dedupes designers case-insensitively', async () => {
    const admin = await makeUser('admin')
    const c = await curator(admin.token)

    const first = await apiRequest(app)
      .post('/api/curator/designers')
      .auth(c.token)
      .send({ name: 'Mai Atafo', origin: 'Lagos' })

    expect(first.status, first.text).toBe(201)
    designerIds.push(first.body.data.id)

    const dup = await apiRequest(app)
      .post('/api/curator/designers')
      .auth(c.token)
      .send({ name: 'mai atafo' })

    expect(dup.status).toBe(200)
    expect(dup.body.data.id).toBe(first.body.data.id)

    const search = await apiRequest(app).get('/api/curator/designers?search=atafo').auth(c.token)

    expect(search.status, search.text).toBe(200)
    expect(search.body.data.some((d: { id: string }) => d.id === first.body.data.id)).toBe(true)
  })

  it('runs the submission lifecycle: create → list → edit → withdraw, with live stats', async () => {
    const admin = await makeUser('admin')
    const c = await curator(admin.token)

    const designer = await apiRequest(app)
      .post('/api/curator/designers')
      .auth(c.token)
      .send({ name: `D-${randomUUID()}` })

    designerIds.push(designer.body.data.id)

    // Create — designerName resolves from the referenced designer.
    const created = await apiRequest(app)
      .post('/api/me/curator/submissions')
      .auth(c.token)
      .send({
        title: 'Royal agbada',
        images: ['https://cdn/x.webp'],
        category: 'agbada',
        designerId: designer.body.data.id,
        designerName: 'ignored',
        targetGender: 'male',
      })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data).toMatchObject({
      status: 'pending',
      title: 'Royal agbada',
      designerName: designer.body.data.name,
    })
    const submissionId = created.body.data.id

    // Stats reflect the pending submission.
    const stats = await apiRequest(app).get('/api/me/curator/stats').auth(c.token)

    expect(stats.body.data).toMatchObject({
      pending: 1,
      approved: 0,
      rejected: 0,
      totalSubmissions: 1,
    })

    // List + show.
    const list = await apiRequest(app).get('/api/me/curator/submissions').auth(c.token)

    expect(list.body.data).toHaveLength(1)
    const show = await apiRequest(app)
      .get(`/api/me/curator/submissions/${submissionId}`)
      .auth(c.token)

    expect(show.body.data.id).toBe(submissionId)

    // Edit while pending.
    const edited = await apiRequest(app)
      .patch(`/api/me/curator/submissions/${submissionId}`)
      .auth(c.token)
      .send({ title: 'Royal agbada v2' })

    expect(edited.status, edited.text).toBe(200)
    expect(edited.body.data.title).toBe('Royal agbada v2')

    // A curator cannot see another curator's submission.
    const other = await curator(admin.token)
    const cross = await apiRequest(app)
      .get(`/api/me/curator/submissions/${submissionId}`)
      .auth(other.token)

    expect(cross.status).toBe(404)

    // Withdraw.
    const removed = await apiRequest(app)
      .delete(`/api/me/curator/submissions/${submissionId}`)
      .auth(c.token)

    expect(removed.status, removed.text).toBe(200)
    const after = await apiRequest(app).get('/api/me/curator/stats').auth(c.token)

    expect(after.body.data.totalSubmissions).toBe(0)
  })

  it('resubmits a rejected submission on edit and locks approved ones', async () => {
    const admin = await makeUser('admin')
    const c = await curator(admin.token)
    const submit = (title: string) =>
      apiRequest(app)
        .post('/api/me/curator/submissions')
        .auth(c.token)
        .send({ title, images: ['https://cdn/x.webp'], category: 'agbada', designerName: 'D' })

    const rejected = (await submit('Needs work')).body.data.id
    const approved = (await submit('Accepted')).body.data.id

    await CuratorSubmission.query()
      .where({ id: rejected })
      .update({
        status: 'rejected',
        reviewedAt: new Date().toISOString(),
        rejectionReason: 'Blurry',
      })
    await CuratorSubmission.query().where({ id: approved }).update({ status: 'approved' })

    const resubmitted = await apiRequest(app)
      .patch(`/api/me/curator/submissions/${rejected}`)
      .auth(c.token)
      .send({ title: 'Sharper photos' })

    expect(resubmitted.status, resubmitted.text).toBe(200)
    expect(resubmitted.body.message).toBe('Submission resubmitted for review')
    expect(resubmitted.body.data).toMatchObject({ status: 'pending', title: 'Sharper photos' })
    expect(resubmitted.body.data.rejectionReason).toBeUndefined()
    expect(resubmitted.body.data.reviewedAt).toBeUndefined()

    const locked = await apiRequest(app)
      .patch(`/api/me/curator/submissions/${approved}`)
      .auth(c.token)
      .send({ title: 'Too late' })

    expect(locked.status).toBe(422)

    await CuratorSubmission.query().where({ id: rejected }).update({ status: 'rejected' })
    const removed = await apiRequest(app)
      .delete(`/api/me/curator/submissions/${rejected}`)
      .auth(c.token)

    expect(removed.status, removed.text).toBe(200)

    const keep = await apiRequest(app)
      .delete(`/api/me/curator/submissions/${approved}`)
      .auth(c.token)

    expect(keep.status).toBe(422)
  })

  it('stores diaspora tags on submissions and keeps them coherent on edit', async () => {
    const admin = await makeUser('admin')
    const c = await curator(admin.token)

    const created = await apiRequest(app)
      .post('/api/me/curator/submissions')
      .auth(c.token)
      .send({
        title: 'Wool kaftan',
        images: ['https://cdn/k.webp'],
        category: 'kaftan',
        designerName: 'Studio K',
        diaspora: true,
      })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.diaspora).toBe(true)
    expect(created.body.data.season).toBe('all-season')

    const id = created.body.data.id
    const winter = await apiRequest(app)
      .patch(`/api/me/curator/submissions/${id}`)
      .auth(c.token)
      .send({ season: 'winter' })

    expect(winter.status, winter.text).toBe(200)
    expect(winter.body.data.diaspora).toBe(true)
    expect(winter.body.data.season).toBe('winter')

    const off = await apiRequest(app)
      .patch(`/api/me/curator/submissions/${id}`)
      .auth(c.token)
      .send({ diaspora: false, season: null })

    expect(off.body.data.diaspora).toBe(false)
    expect(off.body.data.season).toBeUndefined()
  })
})
