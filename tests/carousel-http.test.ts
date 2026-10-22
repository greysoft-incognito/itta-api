import { afterEach, describe, expect, it } from 'vitest'

import { CarouselSlide } from 'src/app/models/CarouselSlide'
import { Collection } from 'src/app/models/Collection'
import { Hash } from '@arkstack/common'
import { Media } from 'src/app/models/Media'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const slideIds: string[] = []
const collectionSlugs: string[] = []
const mediaIds: string[] = []

/** A stand-in uploaded image (no file needed: the API only signs its key). */
async function image(ownerId: string | null = null) {
  const media = await new Media()
    .fill({
      ownerId,
      disk: 'local',
      objectKey: `carousel-test/${randomUUID()}.png`,
      url: 'unused',
      mimeType: 'image/png',
      byteSize: 1,
      checksum: 'x',
      purpose: 'attachment',
      status: 'pending',
      variants: {},
    })
    .save()

  mediaIds.push(media.id)

  return media.id
}

async function admin() {
  const model = await new User()
    .fill({
      firstName: 'Carousel',
      lastName: 'admin',
      email: `carousel-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'admin',
    })
    .save()

  userIds.push(model.id)

  return (await auth.create(model)).token
}

afterEach(async () => {
  for (const id of slideIds.splice(0)) await CarouselSlide.query().where({ id }).delete()
  for (const id of mediaIds.splice(0)) await Media.query().where({ id }).delete()
  for (const slug of collectionSlugs.splice(0)) await Collection.query().where({ slug }).delete()
  for (const id of userIds.splice(0)) await User.query().where({ id }).delete()
})

describe('Carousel HTTP', () => {
  it('lets admins add linked slides and serves only the live ones, in order', async () => {
    const token = await admin()
    const slug = `carousel-${randomUUID().slice(0, 8)}`

    collectionSlugs.push(slug)
    await new Collection()
      .fill({ slug, title: 'Edit', items: [], position: 0, published: true })
      .save()

    const add = async (body: Record<string, unknown>) =>
      apiRequest(app)
        .post('/api/admin/carousel')
        .auth(token)
        .send({ imageMediaId: await image(), ...body })

    // Links are checked: an unknown collection or a bare word is refused.
    expect((await add({ linkType: 'collection', linkTarget: 'no-such-collection' })).status).toBe(
      422,
    )
    expect((await add({ linkType: 'url', linkTarget: 'marketplace' })).status).toBe(422)

    const linked = await add({ title: 'Linked', linkType: 'collection', linkTarget: slug })
    const path = await add({ title: 'Path', linkType: 'url', linkTarget: '/marketplace' })
    const hidden = await add({ title: 'Hidden', active: false })
    const later = await add({
      title: 'Later',
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    })

    for (const res of [linked, path, hidden, later]) {
      expect(res.status, res.text).toBe(201)
      slideIds.push(res.body.data.id)
    }
    expect(linked.body.data.href).toBe(`/c/${slug}`)
    // The image is served through a freshly signed URL, and kept from the upload sweep.
    expect(linked.body.data.imageUrl).toEqual(expect.any(String))
    expect((await Media.query().findOrFail(linked.body.data.imageMediaId)).status).toBe('attached')

    // Reorder: path first, then linked.
    const reordered = await apiRequest(app)
      .patch('/api/admin/carousel/reorder')
      .auth(token)
      .send({ order: [path.body.data.id, linked.body.data.id] })

    expect(reordered.status, reordered.text).toBe(200)

    const live = (await apiRequest(app).get('/api/carousel')).body.data as { id: string }[]
    const ours = live.map((s) => s.id).filter((id) => slideIds.includes(id))

    // Inactive and not-yet-started slides aren't served.
    expect(ours).toEqual([path.body.data.id, linked.body.data.id])
  })

  it('pages and searches collections for the picker, unpublished included', async () => {
    const token = await admin()
    const tag = randomUUID().slice(0, 8)

    for (const [n, published] of [
      [1, true],
      [2, true],
      [3, false],
    ] as const) {
      const slug = `pick-${tag}-${n}`

      collectionSlugs.push(slug)
      await new Collection()
        .fill({ slug, title: `Picker ${tag} ${n}`, items: [], position: n, published })
        .save()
    }

    const found = await apiRequest(app).get(`/api/admin/collections?q=${tag}&perPage=2`).auth(token)

    expect(found.status, found.text).toBe(200)
    expect(found.body.data).toHaveLength(2)
    expect(found.body.meta.total).toBe(3)

    const second = await apiRequest(app)
      .get(`/api/admin/collections?q=${tag}&perPage=2&page=2`)
      .auth(token)

    expect(second.body.data).toEqual([
      expect.objectContaining({ slug: `pick-${tag}-3`, published: false }),
    ])

    const slide = await apiRequest(app)
      .post('/api/admin/carousel')
      .auth(token)
      .send({ imageMediaId: await image() })

    slideIds.push(slide.body.data.id)

    const shown = await apiRequest(app).get(`/api/admin/carousel/${slide.body.data.id}`).auth(token)

    expect(shown.status).toBe(200)
    expect(shown.body.data.id).toBe(slide.body.data.id)

    // Deleting the slide removes its image too.
    await apiRequest(app).delete(`/api/admin/carousel/${slide.body.data.id}`).auth(token)
    expect(await Media.query().find(slide.body.data.imageMediaId)).toBeNull()
  })
})
