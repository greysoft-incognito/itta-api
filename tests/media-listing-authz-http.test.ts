import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Media } from 'src/app/models/Media'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

/** A persisted (pending) Media row owned by `ownerId`, with its backing object. */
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

/** A fresh tailor (User + TailorProfile) and its auth token. */
async function makeTailor() {
  const user = await new User()
    .fill({
      firstName: 'Sec',
      lastName: `Maker ${randomUUID().slice(0, 8)}`,
      email: `authz-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)
  await new TailorProfile()
    .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
    .save()
  const token = (await auth.create(user)).token

  return { user, token }
}

describe('media + listing authorization (security)', () => {
  afterEach(async () => {
    for (const id of userIds) {
      for (const media of (await Media.query().where({ ownerId: id }).get()).all())
        await media.delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('rejects an unauthenticated upload with 401 (auth runs before validation)', async () => {
    const res = await apiRequest(app).post('/api/me/uploads')

    expect(res.status, res.text).toBe(401)
  })

  it('attaches the owner’s own media (positive control)', async () => {
    const a = await makeTailor()
    const media = await makeMedia(a.user.id)

    const res = await apiRequest(app)
      .post('/api/designs')
      .auth(a.token)
      .send({
        title: 'Mine',
        price: 1000,
        images: [media.id],
      })

    expect(res.status, res.text).toBe(201)
    expect(res.body.data.imageMedia).toHaveLength(1)
    expect((await Media.query().where({ id: media.id }).first())?.getAttribute('status')).toBe(
      'attached',
    )
  })

  it('cannot attach another user’s upload — foreign media id is silently ignored', async () => {
    const a = await makeTailor()
    const b = await makeTailor()
    const aMedia = await makeMedia(a.user.id)

    // B references A's media id when creating B's own design.
    const res = await apiRequest(app)
      .post('/api/designs')
      .auth(b.token)
      .send({
        title: 'Borrowed',
        price: 1000,
        images: [aMedia.id],
      })

    expect(res.status, res.text).toBe(201)
    // Nothing attached — syncMedia owner-scopes by ownerId.
    expect(res.body.data.imageMedia ?? []).toHaveLength(0)
    // A's upload is untouched: still pending, never claimed by B.
    expect((await Media.query().where({ id: aMedia.id }).first())?.getAttribute('status')).toBe(
      'pending',
    )
  })

  it('ignores unknown media ids without error', async () => {
    const a = await makeTailor()

    const res = await apiRequest(app)
      .post('/api/designs')
      .auth(a.token)
      .send({
        title: 'Ghost',
        price: 1000,
        images: [randomUUID()],
      })

    expect(res.status, res.text).toBe(201)
    expect(res.body.data.imageMedia ?? []).toHaveLength(0)
  })

  it('forbids a non-owner from updating or deleting a design (403)', async () => {
    const a = await makeTailor()
    const b = await makeTailor()

    const created = await apiRequest(app)
      .post('/api/designs')
      .auth(a.token)
      .send({ title: 'A design', price: 1000 })

    expect(created.status, created.text).toBe(201)
    const id = String(created.body.data.id)

    const upd = await apiRequest(app)
      .put(`/api/designs/${id}`)
      .auth(b.token)
      .send({ title: 'hijacked' })

    expect(upd.status, upd.text).toBe(403)

    const del = await apiRequest(app).delete(`/api/designs/${id}`).auth(b.token)

    expect(del.status, del.text).toBe(403)

    // The design is intact and unchanged after the failed hijack.
    const still = await apiRequest(app).get(`/api/designs/${id}`).auth(a.token)

    expect(still.status, still.text).toBe(200)
    expect(still.body.data.title).toBe('A design')
  })

  it('forbids a non-owner from updating another tailor’s catalog (403)', async () => {
    const a = await makeTailor()
    const b = await makeTailor()

    const created = await apiRequest(app)
      .post('/api/catalogs')
      .auth(a.token)
      .send({ name: 'A catalog', visibility: 'public' })

    expect(created.status, created.text).toBe(201)
    const id = String(created.body.data.id)

    const upd = await apiRequest(app)
      .put(`/api/catalogs/${id}`)
      .auth(b.token)
      .send({ name: 'hijacked' })

    expect(upd.status, upd.text).toBe(403)
  })
})
