import { Resource } from 'resora'
import { userRole } from 'src/app/support/roles'

export default class AuthUserDataResource extends Resource {
  data () {
    return {
      id: this.id,
      name: this.name,
      firstName: this.firstName,
      lastName: this.lastName,
      email: this.email,
      phone: this.phone ?? null,
      role: userRole(this.role),
      emailVerifiedAt: this.emailVerifiedAt ?? null,
      phoneVerifiedAt: this.phoneVerifiedAt ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
