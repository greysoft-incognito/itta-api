import { ClientProfile } from 'src/app/models/ClientProfile'
import ClientProfileResource from './ClientProfileResource'
import { TailorProfile } from 'src/app/models/TailorProfile'
import TailorProfileResource from './TailorProfileResource'
import { RequestException } from '@arkstack/common'
import { Resource } from 'resora'
import { User } from 'src/app/models/User'

export default class ProfileResource extends Resource {
    data () {
        const profile = this.resource as ClientProfile | TailorProfile
        const user: User = profile.getAttribute('user') as never

        const profileMatchesRole = user.role === 'tailor'
            ? profile instanceof TailorProfile
            : profile instanceof ClientProfile

        if (!profileMatchesRole) {
            throw new RequestException('Profile does not match account role', 409)
        }

        return profile instanceof TailorProfile
            ? new TailorProfileResource(profile).data()
            : new ClientProfileResource(profile).data()
    }
}
