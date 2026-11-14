import type { JWTPayload } from 'jose'

import { OpenIdProvider } from '../OpenIdProvider'
import type { SocialIdentity } from '../types'

/**
 * Apple puts no name in the ID token; the app passes the name Apple shows it on
 * the first sign-in alongside the token instead.
 */
export class AppleProvider extends OpenIdProvider {
  readonly name = 'apple' as const

  readonly label = 'Apple'

  protected readonly issuers = ['https://appleid.apple.com']

  protected readonly jwksUrl = 'https://appleid.apple.com/auth/keys'

  protected identity(payload: JWTPayload & { sub: string }): SocialIdentity {
    return {
      provider: this.name,
      providerUserId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
      emailVerified: this.isTrue(payload.email_verified),
      firstName: null,
      lastName: null,
    }
  }
}
