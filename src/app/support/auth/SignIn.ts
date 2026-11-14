import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import { TwoFactor } from '@arkstack/auth'
import type { User } from 'src/app/models/User'
import { UserNotificationCenter } from '@arkstack/notifications'
import { ValidationException } from 'kanun'
import { auth } from 'src/core/auth-instance'

/**
 * Finishes signing in a user whose identity is already proven (password or a
 * provider token): refuses suspended accounts, asks for the second factor when
 * one is enabled, and otherwise issues a session token.
 */
export class SignIn {
  /**
   * @param user
   * @param field The request field that validation errors are reported against.
   */
  constructor(
    private readonly user: User,
    private readonly field = 'email',
  ) {}

  assertActive() {
    if (this.user.suspendedAt) {
      throw ValidationException.withMessages({
        [this.field]: ['This account has been suspended.'],
      })
    }
  }

  async respond(message = 'You have successfully logged in', extra: Record<string, unknown> = {}) {
    const user = this.user

    this.assertActive()
    await user.loadProfile()

    const twoFactorEnabledAt = await TwoFactor.getEnabledAt(user.id!)

    if (twoFactorEnabledAt) return this.challenge(extra)

    const pat = await auth.create(user)

    await UserNotificationCenter.create(user, {
      type: 'security',
      title: 'New sign-in detected',
      description: `You signed in on ${pat.name}.`,
      actionText: 'Review sessions',
      actionLink: '/settings/security',
    })

    const authUser = pat.getAttribute('user') as User

    await authUser.loadProfile()

    return new AuthUserDataResource(authUser)
      .additional({
        status: 'success',
        message,
        code: 201,
        token: pat.token,
        role: authUser.role,
        ...extra,
      })
      .response()
      .setStatusCode(201)
  }

  private async challenge(extra: Record<string, unknown>) {
    const user = this.user
    const twoFactorMethod = (await TwoFactor.getMethod(user.id!)) ?? 'authenticator'

    if (twoFactorMethod === 'sms') {
      if (!user.phone || !user.phoneVerifiedAt) {
        throw ValidationException.withMessages({
          [this.field]: ['SMS-based two-factor authentication requires a verified phone number.'],
        })
      }

      await TwoFactor.issueSmsCode(user, 'login')
    }

    const twoFactorToken = await auth.createTemporaryToken(user, 'two-factor-login')

    return new AuthUserDataResource(user)
      .additional({
        status: 'success',
        message:
          twoFactorMethod === 'sms'
            ? 'Enter the SMS code sent to your phone to continue'
            : 'Enter the code from your authenticator app to continue',
        code: 202,
        requiresTwoFactor: true,
        twoFactorToken,
        twoFactorMethod,
        twoFactorDestination:
          twoFactorMethod === 'sms' ? TwoFactor.maskPhone(user.phone) : user.email,
        role: user.role,
        ...extra,
      })
      .response()
      .setStatusCode(202)
  }
}
