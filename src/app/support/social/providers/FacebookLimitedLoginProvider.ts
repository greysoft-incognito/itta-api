import type { JWTPayload } from 'jose'

import { OpenIdProvider } from '../OpenIdProvider'
import type { SocialIdentity } from '../types'

/**
 * Facebook Limited Login: the ID token iOS hands the app when tracking isn't
 * allowed. Meta doesn't assert that its email is verified.
 */
export class FacebookLimitedLoginProvider extends OpenIdProvider {
  readonly name = 'facebook' as const

  readonly label = 'Facebook'

  protected readonly issuers = ['https://www.facebook.com', 'https://limited.facebook.com']

  protected readonly jwksUrl = 'https://limited.facebook.com/.well-known/oauth/openid/jwks/'

  protected identity(payload: JWTPayload & { sub: string }): SocialIdentity {
    return {
      provider: this.name,
      providerUserId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
      emailVerified: false,
      firstName: typeof payload.given_name === 'string' ? payload.given_name : null,
      lastName: typeof payload.family_name === 'string' ? payload.family_name : null,
    }
  }
}
