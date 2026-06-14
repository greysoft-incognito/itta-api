import { Media } from './../../app/models/Media'
import { ModelFactory } from '@arkstack/database'
import { faker } from '@faker-js/faker'

export class MediaFactory extends ModelFactory<Media> {
    protected model = Media

    protected definition () {
        const objectKey = `avatars/${faker.string.uuid()}.webp`

        return {
            disk: 'public' as never,
            objectKey,
            url: `https://cdn.example.com/${objectKey}`,
            mimeType: 'image/webp',
            byteSize: faker.number.int({ min: 1024, max: 5 * 1024 * 1024 }),
            checksum: faker.string.hexadecimal({ length: 64, prefix: '' }),
            purpose: 'avatar',
            status: 'ready',
            variants: '{}' as never,
        }
    }
}
