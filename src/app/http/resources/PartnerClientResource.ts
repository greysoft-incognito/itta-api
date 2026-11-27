import { Resource } from 'resora'

/** A partner as the admin console sees it. The secret digest never leaves the server. */
export default class PartnerClientResource extends Resource {
  data() {
    return {
      id: this.id,
      name: this.name,
      slug: this.slug,
      status: this.status,
      clientId: this.clientId,
      allowedScopes: this.allowedScopes ?? [],
      contactEmail: this.contactEmail ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
