import { Resource } from 'resora'

export default class MediaResource extends Resource {
    data() {
        return {
            id: this.id,
            url: this.resource.signedUrl(),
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
