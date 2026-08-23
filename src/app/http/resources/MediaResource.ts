import { Resource } from 'resora'

export default class MediaResource extends Resource {
    data() {
        return {
            id: this.id,
            // `signedUrl()` is a Media model method; resources built over a plain
            // object (unit tests, assembled payloads) fall back to the stored URL.
            url: typeof this.resource.signedUrl === 'function' ? this.resource.signedUrl() : this.url,
            mimeType: this.mimeType,
            byteSize: this.byteSize,
            checksum: this.checksum,
            purpose: this.purpose,
            status: this.status,
            variants: this.variants ?? {},
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
