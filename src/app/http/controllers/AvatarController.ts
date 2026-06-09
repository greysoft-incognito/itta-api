import { BaseController } from '@controllers/BaseController'
import { HttpContext } from 'clear-router/types/express'
import { Media } from 'src/app/models/Media'
import MediaResource from 'src/app/http/resources/MediaResource'
import { Storage } from '@arkstack/filesystem'
import type { User } from 'src/app/models/User'
import { createHash } from 'node:crypto'

interface UploadedFile {
    originalname: string
    buffer: Buffer
    mimetype: string
    size: number
}

export default class AvatarController extends BaseController {
    async create ({ req }: HttpContext) {
        const { avatar }: { avatar: UploadedFile } = await this.validate({
            avatar: ['required', 'file', 'image', 'mimetypes:image/jpeg,image/png', 'max:5120'],
        })
        const user = req.user!
        const profile = (await user.loadProfile()).getAttribute('profile')!

        const disk = Storage.disk('public')
        const [url, objectKey] = await disk.saveFile(avatar, `avatars/${user.id}`)
        const checksum = createHash('sha256').update(avatar.buffer).digest('hex')
        const oldMedia = profile.avatarMediaId
            ? await Media.query().where({
                id: profile.avatarMediaId,
                ownerId: user.id,
                purpose: 'avatar',
            }).first()
            : null

        let media: Media
        try {
            media = await Media.transaction(async () => {
                const record = await new Media().fill({
                    ownerId: user.id,
                    disk: 'public',
                    objectKey,
                    url,
                    mimeType: avatar.mimetype,
                    byteSize: avatar.size,
                    checksum,
                    purpose: 'avatar',
                    status: 'ready',
                    variants: JSON.stringify({}),
                }).save()

                await profile.fill({ avatarMediaId: record.id }).save()

                return record
            })
        } catch (error) {
            await disk.delete(objectKey)
            throw error
        }

        if (oldMedia) await oldMedia.delete()

        return new MediaResource(media).additional({
            status: 'success',
            message: 'Avatar uploaded successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    async destroy () {
        const user = this.ctx.req.user as User
        const profile = (await user.loadProfile()).getAttribute('profile')!
        const media = profile.avatarMediaId
            ? await Media.query().where({
                id: profile.avatarMediaId,
                ownerId: user.id,
                purpose: 'avatar',
            }).first()
            : null

        if (media) {
            await profile.fill({ avatarMediaId: null }).save()
            await media.delete()
        }

        return new MediaResource({}).additional({
            status: 'success',
            message: 'Avatar removed successfully',
            code: 200,
        })
    }
}
