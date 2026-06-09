import { ClientProfile } from 'src/app/models/ClientProfile'
import ClientProfileResource from './ClientProfileResource'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import CreatorProfileResource from './CreatorProfileResource'
import { RequestException } from '@arkstack/common'
import { Resource } from 'resora'
import { User } from 'src/app/models/User'

export default class ProfileResource extends Resource {
    data () {
        const profile = this.resource as ClientProfile | CreatorProfile
        const user: User = profile.getAttribute('user') as never

        const profileMatchesRole = user.role === 'creator'
            ? profile instanceof CreatorProfile
            : profile instanceof ClientProfile

        if (!profileMatchesRole) {
            throw new RequestException('Profile does not match account role', 409)
        }

        return profile instanceof CreatorProfile
            ? new CreatorProfileResource(profile).data()
            : new ClientProfileResource(profile).data()
    }
}
