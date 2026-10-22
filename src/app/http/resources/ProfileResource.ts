import { ClientProfile } from 'src/app/models/ClientProfile'
import ClientProfileResource from './ClientProfileResource'
import PublicSellerProfileResource from './PublicSellerProfileResource'
import { Resource } from 'resora'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import TailorProfileResource from './TailorProfileResource'
import { User } from 'src/app/models/User'

/**
 * Serializes the acting user's own active profile, picking the resource by the
 * user's role. Curators (and any role without a dedicated profile) resolve to
 * their client profile. `User.loadProfile()` loads the profile by the same role,
 * so the two always agree.
 */
export default class ProfileResource extends Resource {
  async data() {
    const profile = this.resource as ClientProfile | TailorProfile | SellerProfile
    const user: User = profile.getAttribute('user') as never

    if (user.role === 'tailor') {
      return await new TailorProfileResource(profile).data()
    }

    if (user.role === 'seller') {
      return await new PublicSellerProfileResource(profile).data()
    }

    return await new ClientProfileResource(profile).data()
  }
}
