import { FacebookLimitedLoginProvider } from './FacebookLimitedLoginProvider'
import { SocialProvider } from '../SocialProvider'
import { SocialProviderException } from '../SocialProviderException'
import type { SocialIdentity } from '../types'

interface DebugTokenResponse {
  data?: { app_id?: string; is_valid?: boolean; user_id?: string }
}

interface ProfileResponse {
  id?: string
  email?: string
  first_name?: string
  last_name?: string
}

/**
 * Facebook hands the app an opaque access token, which is checked against our
 * app with `debug_token` and then exchanged for the profile it grants. A JWT is
 * a Limited Login ID token instead and is verified as one.
 */
export class FacebookProvider extends SocialProvider {
  readonly name = 'facebook' as const

  readonly label = 'Facebook'

  constructor(
    private readonly appId?: string,
    private readonly appSecret?: string,
    private readonly graphVersion = 'v21.0',
  ) {
    super()
  }

  async verify(token: string): Promise<SocialIdentity> {
    if (this.isIdToken(token)) {
      return new FacebookLimitedLoginProvider(this.appId ? [this.appId] : []).verify(token)
    }

    if (!this.appId || !this.appSecret) throw SocialProviderException.notConfigured(this.label)

    const debug = await this.graph<DebugTokenResponse>('debug_token', {
      input_token: token,
      access_token: `${this.appId}|${this.appSecret}`,
    })

    if (!debug.data?.is_valid || debug.data.app_id !== this.appId || !debug.data.user_id) {
      throw SocialProviderException.invalidToken(this.label)
    }

    const profile = await this.graph<ProfileResponse>('me', {
      fields: 'id,email,first_name,last_name',
      access_token: token,
    })

    if (profile.id !== debug.data.user_id) throw SocialProviderException.invalidToken(this.label)

    return {
      provider: this.name,
      providerUserId: profile.id,
      email: profile.email?.toLowerCase() ?? null,
      // Meta doesn't assert that the email is verified.
      emailVerified: false,
      firstName: profile.first_name ?? null,
      lastName: profile.last_name ?? null,
    }
  }

  private isIdToken(token: string): boolean {
    return token.split('.').length === 3
  }

  private async graph<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`https://graph.facebook.com/${this.graphVersion}/${path}`)

    url.search = new URLSearchParams(params).toString()

    const response = await fetch(url)

    if (!response.ok) throw SocialProviderException.invalidToken(this.label)

    return (await response.json()) as T
  }
}
