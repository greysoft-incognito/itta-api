import { Resource } from 'resora'

/** A blocked account row (assembled object: block id + blocked user display refs). */
export default class BlockedAccountResource extends Resource {
    data () {
        const b = this.resource as Record<string, unknown>

        return {
            id: b.id,
            userId: b.userId,
            name: b.name,
            providerId: b.providerId ?? null,
            clientId: b.clientId ?? null,
            createdAt: b.createdAt,
        }
    }
}
