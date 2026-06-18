import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { Media } from 'src/app/models/Media'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { sweepMedia } from 'src/app/support/media'

void app

const userIds: string[] = []

async function makeMedia (ownerId: string): Promise<Media> {
    const objectKey = `uploads/${ownerId}/${randomUUID()}.png`
    await Storage.disk('public').put(objectKey, Buffer.from('x'))

    return new Media().fill({
        ownerId, disk: 'public', objectKey, url: `http://localhost:3000/${objectKey}`,
        mimeType: 'image/png', byteSize: 1, checksum: randomUUID(),
        purpose: 'attachment', status: 'pending', variants: {},
    }).save()
}

describe('design images via media attachments', () => {
    afterEach(async () => {
        for (const id of userIds) {
            for (const media of (await Media.query().where({ ownerId: id }).get()).all()) {
                await media.delete()
            }
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('attaches uploaded images by id, serves resolved URLs, and survives the sweep', async () => {
        const creator = await new User().fill({
            firstName: 'Dee', lastName: `Signer ${randomUUID().slice(0, 8)}`,
            email: `dz-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'creator',
        }).save()
        userIds.push(creator.id)
        const token = (await auth.create(creator)).token

        const m1 = await makeMedia(creator.id)
        const m2 = await makeMedia(creator.id)

        const res = await apiRequest(app).post('/api/designs').auth(token).send({
            title: 'Embroidered agbada', price: 45000, images: [m1.id, m2.id],
        })
        expect(res.status, res.text).toBe(201)
        expect(res.body.data.images, 'gallery served as resolved URLs').toHaveLength(2)
        expect(String(res.body.data.images[0])).toContain(m1.objectKey)
        // imageMedia carries { id, url } refs for the edit screen.
        expect(res.body.data.imageMedia).toHaveLength(2)
        expect(res.body.data.imageMedia[0].id).toBe(m1.id)

        // Media flipped to attached.
        expect((await Media.query().where({ id: m1.id }).first())?.getAttribute('status')).toBe('attached')

        // Attached media is never 'pending', so the sweep leaves it alone.
        await sweepMedia(Date.now())
        expect(await Media.query().where({ id: m1.id }).first(), 'attached image kept').toBeTruthy()
    })
})
