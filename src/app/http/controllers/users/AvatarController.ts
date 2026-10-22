import { BaseController } from '@controllers/BaseController'
import { HttpContext } from 'clear-router/types/express'
import { Media } from 'src/app/models/Media'
import MediaResource from 'src/app/http/resources/MediaResource'
import { Storage } from '@arkstack/filesystem'
import { storageKeyFor } from 'src/app/support/media'
import { toOptimizedUpload } from 'src/app/support/images'
import type { User } from 'src/app/models/User'
import { createHash } from 'node:crypto'

interface UploadedFile {
  originalname: string
  buffer: Buffer
  mimetype: string
  size: number
}

export default class AvatarController extends BaseController {
  async create({ req }: HttpContext) {
    const { avatar: upload }: { avatar: UploadedFile } = await this.validate({
      avatar: [
        'required',
        'file',
        'image',
        'mimetypes:image/jpeg,image/png,image/webp',
        'max:5120',
      ],
    })
    // Stored as optimized WebP; avatars render small (512px covers 3x screens).
    const avatar = await toOptimizedUpload(upload, { maxWidth: 512, maxBytes: 60 * 1024 })
    const user = req.user!
    const profile = (await user.loadProfile()).getAttribute('profile')!

    const disk = Storage.disk()
    const directory = `avatars/${user.id}`
    const [url, savedKey] = await disk.saveFile(avatar, directory)
    const objectKey = storageKeyFor(directory, savedKey)
    const checksum = createHash('sha256').update(avatar.buffer).digest('hex')
    const oldMedia = profile.getAttribute('avatarMedia') as Media | null

    let media: Media

    try {
      media = await Media.transaction(async () => {
        const record = await user.media().create({
          disk: disk.diskName,
          objectKey,
          url,
          mimeType: avatar.mimetype,
          byteSize: avatar.size,
          checksum,
          purpose: 'avatar',
          status: 'ready',
          variants: {},
        })

        await profile.fill({ avatarMediaId: record.id }).save()

        return record
      })
    } catch (error) {
      await disk.delete(objectKey)
      throw error
    }

    if (oldMedia) await oldMedia.delete()

    return new MediaResource(media)
      .additional({
        status: 'success',
        message: 'Avatar uploaded successfully',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  async destroy() {
    const user = this.ctx.req.user as User
    const profile = (await user.loadProfile()).getAttribute('profile')!
    const media = profile.avatarMediaId ? await user.media().find(profile.avatarMediaId) : null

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
