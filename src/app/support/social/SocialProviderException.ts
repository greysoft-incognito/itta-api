import { RequestException } from '@arkstack/common'

/** A sign-in token that a provider did not vouch for, or one Itta can't accept. */
export class SocialProviderException extends RequestException {
  static invalidToken(provider: string) {
    return new SocialProviderException(
      `We couldn't verify your ${provider} sign-in. Please try again.`,
      401,
    )
  }

  static notConfigured(provider: string) {
    return new SocialProviderException(`${provider} sign-in isn't available yet.`, 503)
  }

  static missingEmail(provider: string) {
    return new SocialProviderException(
      `Your ${provider} account didn't share an email address. Sign up with your email instead.`,
      422,
    )
  }

  static emailInUse(provider: string) {
    return new SocialProviderException(
      `An Itta account already uses your ${provider} email. Log in with your password instead.`,
      409,
    )
  }
}
