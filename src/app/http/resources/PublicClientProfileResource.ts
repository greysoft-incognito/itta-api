import { Resource } from 'resora'

export default class PublicClientProfileResource extends Resource {
    data () {
        return {
            id: this.id,
            role: 'client',
            name: this.name || this.user?.getAttribute('name'),
            avatarUrl: this.avatarUrl ?? null,
            location: this.location ?? null,
            followerCount: Number(this.followerCount ?? 0),
            createdAt: this.createdAt,
        }
    }
}
