import ProfileResource from './ProfileResource'
import { Resource } from 'resora'

export default class AuthUserDataResource extends Resource {
  async data() {
    return {
      id: this.id,
      name: this.name,
      firstName: this.firstName,
      lastName: this.lastName,
      email: this.email,
      phone: this.phone ?? null,
      role: this.role,
      emailVerifiedAt: this.emailVerifiedAt ?? null,
      phoneVerifiedAt: this.phoneVerifiedAt ?? null,
      profile: this.profile ? await new ProfileResource(this.profile).data() : undefined,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
