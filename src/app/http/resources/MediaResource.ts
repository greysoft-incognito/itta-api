import { Resource } from 'resora'

export default class MediaResource extends Resource {
  async data() {
    return {
      id: this.id,
      // `resolveUrl()` is a Media model method (a signed URL on private disks);
      // resources built over a plain object (tests, assembled payloads) use the stored URL.
      url:
        typeof this.resource.resolveUrl === 'function'
          ? await this.resource.resolveUrl()
          : this.url,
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
