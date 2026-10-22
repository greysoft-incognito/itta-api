import { BaseController } from '@controllers/BaseController'
import { HttpContext } from 'clear-router/types/express'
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

/**
 * UploadController
 *
 * Generic image upload: store a single image file on disk and return its URL,
 * so the rest of the app references images by URL (never base64/data URLs).
 * Avatars keep their dedicated endpoint because they also set `avatarMediaId`.
 */
export default class UploadController extends BaseController {
  /** Upload one image → persisted to disk → returns the stored Media (with `url`). */
  async image({ req }: HttpContext) {
    const { file: upload }: { file: UploadedFile } = await this.validate({
      file: ['required', 'file', 'image', 'mimetypes:image/jpeg,image/png,image/webp', 'max:5120'],
    })
    // Stored as optimized WebP (checked by content, rotated, size-capped).
    const file = await toOptimizedUpload(upload)
    const user = req.user as User

    const disk = Storage.disk()
    const directory = `uploads/${user.id}`
    const [url, savedKey] = await disk.saveFile(file, directory)
    const objectKey = storageKeyFor(directory, savedKey)
    const checksum = createHash('sha256').update(file.buffer).digest('hex')

    try {
      const media = await user.media().create({
        disk: disk.diskName,
        objectKey,
        url,
        mimeType: file.mimetype,
        byteSize: file.size,
        checksum,
        purpose: 'attachment',
        // Stays 'pending' until attached to a resource; the media sweep
        // GCs uploads that are never linked.
        status: 'pending',
        variants: {},
      })

      return new MediaResource(media)
        .additional({
          status: 'success',
          message: 'Uploaded successfully',
          code: 201,
        })
        .response()
        .setStatusCode(201)
    } catch (error) {
      await disk.delete(objectKey)
      throw error
    }
  }
}
