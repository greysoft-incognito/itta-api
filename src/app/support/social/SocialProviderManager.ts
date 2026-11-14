import { AppleProvider } from './providers/AppleProvider'
import { FacebookProvider } from './providers/FacebookProvider'
import { GoogleProvider } from './providers/GoogleProvider'
import type { SocialProvider } from './SocialProvider'
import type { SocialProviderName } from './types'

/** Builds the sign-in provider for a name from the `social` config. */
export class SocialProviderManager {
  private static readonly factories: Record<SocialProviderName, () => SocialProvider> = {
    google: () => new GoogleProvider(config('social.google.client_ids') ?? []),
    apple: () => new AppleProvider(config('social.apple.client_ids') ?? []),
    facebook: () =>
      new FacebookProvider(
        config('social.facebook.app_id'),
        config('social.facebook.app_secret'),
        config('social.facebook.graph_version'),
      ),
  }

  static resolve(provider: SocialProviderName): SocialProvider {
    return this.factories[provider]()
  }
}
