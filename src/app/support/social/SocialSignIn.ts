import { Hash, Logger, RequestException } from '@arkstack/common'

import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { QuickActions } from 'src/core/notifications/actions'
import { SocialAccount } from 'src/app/models/SocialAccount'
import { SocialProviderException } from './SocialProviderException'
import type { SocialIdentity } from './types'
import { User } from 'src/app/models/User'
import { attributeReferral } from 'src/app/support/referrals'
import { randomBytes } from 'node:crypto'

/** What a first-time social sign-up may choose, beyond what the provider shares. */
export interface SocialSignUp {
  role?: 'client' | 'tailor'
  firstName?: string | null
  lastName?: string | null
  referralCode?: string | null
}

/**
 * Resolves the account a verified provider identity belongs to: the linked
 * account, else the account with the same email when the provider vouches for
 * it (linking it), else a new account.
 */
export class SocialSignIn {
  constructor(
    private readonly identity: SocialIdentity,
    private readonly label: string,
  ) {}

  async resolve(signUp: SocialSignUp = {}): Promise<{ user: User; created: boolean }> {
    const linked = await SocialAccount.query()
      .where({ provider: this.identity.provider, providerUserId: this.identity.providerUserId })
      .with('user')
      .first()

    if (linked) return { user: linked.getAttribute('user') as User, created: false }

    const email = this.identity.email

    if (!email) throw SocialProviderException.missingEmail(this.label)

    const existing = await User.query().whereRaw('LOWER("email") = ?', [email]).first()

    if (existing) {
      if (!this.identity.emailVerified) throw SocialProviderException.emailInUse(this.label)

      await this.link(existing, email)

      return { user: existing, created: false }
    }

    const user = await this.register(email, signUp)

    await this.link(user, email)

    return { user, created: true }
  }

  /**
   * Attach the identity to `user`. When the provider vouches for the email and the
   * account never verified it, the account may have been registered by someone
   * else, so the provider's proof takes over: the email is marked verified, and
   * the old password and sessions stop working.
   */
  private async link(user: User, email: string) {
    const other = await SocialAccount.query()
      .where({ userId: user.id, provider: this.identity.provider })
      .first()

    if (other) {
      throw new RequestException(
        `This Itta account is already linked to a different ${this.label} account.`,
        409,
      )
    }

    if (this.identity.emailVerified && !user.emailVerifiedAt) {
      await user
        .fill({ emailVerifiedAt: new Date(), password: await this.unusablePassword() } as never)
        .save()
      await PersonalAccessToken.query().where({ userId: user.id }).delete()
    }

    await new SocialAccount()
      .fill({
        userId: user.id,
        provider: this.identity.provider,
        providerUserId: this.identity.providerUserId,
        email,
      })
      .save()
  }

  /**
   * A new account for the identity. An email the provider doesn't vouch for is
   * left unverified and gets Itta's own verification code.
   */
  private async register(email: string, signUp: SocialSignUp): Promise<User> {
    const user = await User.register({
      firstName: signUp.firstName || this.identity.firstName || email.split('@')[0] || 'User',
      lastName: signUp.lastName || this.identity.lastName || '',
      email,
      role: signUp.role ?? 'client',
      emailVerifiedAt: this.identity.emailVerified ? new Date() : (null as never),
      password: await this.unusablePassword(),
    })

    if (!this.identity.emailVerified) {
      try {
        await QuickActions.initVerify(user as never, 'email')
      } catch (error: any) {
        Logger.error('Unable to queue social sign-up verification: ' + error.message, false)
      }
    }

    if (signUp.referralCode) {
      try {
        await attributeReferral(user, String(signUp.referralCode))
      } catch (error: any) {
        Logger.error('Unable to attribute referral: ' + error.message, false)
      }
    }

    return user
  }

  /** A random password nobody knows; the person can set one through password reset. */
  private async unusablePassword(): Promise<string> {
    return Hash.make(randomBytes(32).toString('base64url'))
  }
}
