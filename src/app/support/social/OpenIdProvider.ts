import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { JWTPayload, JWTVerifyGetKey } from 'jose'

import { SocialProvider } from './SocialProvider'
import { SocialProviderException } from './SocialProviderException'
import type { SocialIdentity } from './types'

/**
 * A provider that issues OpenID Connect ID tokens: the token is a JWT signed with
 * one of the provider's published keys, issued for one of our client ids.
 */
export abstract class OpenIdProvider extends SocialProvider {
  protected abstract readonly issuers: string[]

  protected abstract readonly jwksUrl: string

  private static keySets = new Map<string, JWTVerifyGetKey>()

  constructor(protected readonly audiences: string[]) {
    super()
  }

  async verify(token: string): Promise<SocialIdentity> {
    if (!this.audiences.length) throw SocialProviderException.notConfigured(this.label)

    let payload: JWTPayload

    try {
      ;({ payload } = await jwtVerify(token, this.keySet(), {
        issuer: this.issuers,
        audience: this.audiences,
      }))
    } catch {
      throw SocialProviderException.invalidToken(this.label)
    }

    if (!payload.sub) throw SocialProviderException.invalidToken(this.label)

    return this.identity(payload as JWTPayload & { sub: string })
  }

  protected abstract identity(payload: JWTPayload & { sub: string }): SocialIdentity

  /** Providers send `email_verified` as a boolean or the string "true". */
  protected isTrue(value: unknown): boolean {
    return value === true || value === 'true'
  }

  /** The provider's published signing keys, fetched once and cached per URL. */
  private keySet(): JWTVerifyGetKey {
    let keys = OpenIdProvider.keySets.get(this.jwksUrl)

    if (!keys) {
      keys = createRemoteJWKSet(new URL(this.jwksUrl))
      OpenIdProvider.keySets.set(this.jwksUrl, keys)
    }

    return keys
  }
}
