import type { JWTPayload } from 'jose'

import { OpenIdProvider } from '../OpenIdProvider'
import type { SocialIdentity } from '../types'

export class GoogleProvider extends OpenIdProvider {
  readonly name = 'google' as const

  readonly label = 'Google'

  protected readonly issuers = ['https://accounts.google.com', 'accounts.google.com']

  protected readonly jwksUrl = 'https://www.googleapis.com/oauth2/v3/certs'

  protected identity(payload: JWTPayload & { sub: string }): SocialIdentity {
    return {
      provider: this.name,
      providerUserId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
      emailVerified: this.isTrue(payload.email_verified),
      firstName: typeof payload.given_name === 'string' ? payload.given_name : null,
      lastName: typeof payload.family_name === 'string' ? payload.family_name : null,
    }
  }
}
