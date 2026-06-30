import { ClientProfile } from 'src/app/models/ClientProfile'
import ClientProfileResource from './ClientProfileResource'
import PublicSellerProfileResource from './PublicSellerProfileResource'
import { RequestException } from '@arkstack/common'
import { Resource } from 'resora'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import TailorProfileResource from './TailorProfileResource'
import { User } from 'src/app/models/User'

/**
 * Serializes the acting user's own active profile, picking the resource by the
 * user's role. Curators (and any role without a dedicated profile) resolve to
 * their client profile. Guards that the loaded profile actually matches the role.
 */
export default class ProfileResource extends Resource {
    data () {
        const profile = this.resource as ClientProfile | TailorProfile | SellerProfile
        const user: User = profile.getAttribute('user') as never

        if (user.role === 'tailor') {
            return new TailorProfileResource(this.expect(profile, TailorProfile)).data()
        }
        if (user.role === 'seller') {
            return new PublicSellerProfileResource(this.expect(profile, SellerProfile)).data()
        }

        return new ClientProfileResource(this.expect(profile, ClientProfile)).data()
    }

    /** Assert the loaded profile is the expected kind for the role, else 409. */
    private expect<T>(profile: unknown, kind: new (...args: never[]) => T): T {
        if (!(profile instanceof kind)) {
            throw new RequestException('Profile does not match account role', 409)
        }

        return profile
    }
}
