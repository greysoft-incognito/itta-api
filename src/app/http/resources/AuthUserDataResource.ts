import { Resource } from 'resora'
import type { User } from 'src/app/models/User'
import { userRole } from 'src/app/support/roles'

export default class AuthUserDataResource extends Resource {
  data () {
    const user = this.resource as User

    return {
      id: user.id,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: userRole(user.role),
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }
  }
}
