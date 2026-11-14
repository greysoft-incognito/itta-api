import { Model } from 'arkormx'
import type { SocialProviderName } from 'src/app/support/social/types'
import { User } from './User'

/**
 * A user's identity at a sign-in provider, keyed by the provider's subject id.
 */
export class SocialAccount extends Model {
  protected static table = 'social_accounts'

  declare id: string
  declare userId: string
  declare provider: SocialProviderName
  declare providerUserId: string
  declare email: string | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    providerUserId: 'provider_user_id',
  }

  user() {
    return this.belongsTo(User, 'userId')
  }
}
