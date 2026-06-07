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
      phone: this.phone,
      role: userRole(this.role),
      emailVerifiedAt: this.emailVerifiedAt,
      phoneVerifiedAt: this.phoneVerifiedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
