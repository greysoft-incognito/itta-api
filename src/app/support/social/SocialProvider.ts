import type { SocialIdentity, SocialProviderName } from './types'

/**
 * A sign-in provider. Each one turns the token its native SDK hands the app into
 * the identity it vouches for, or throws when the token isn't genuinely its own.
 */
export abstract class SocialProvider {
  abstract readonly name: SocialProviderName

  /** Display name used in user-facing messages. */
  abstract readonly label: string

  abstract verify(token: string): Promise<SocialIdentity>
}
