export const SOCIAL_PROVIDERS = ['google', 'apple', 'facebook'] as const

export type SocialProviderName = (typeof SOCIAL_PROVIDERS)[number]

/** The person a provider vouched for, read from a verified token. */
export interface SocialIdentity {
  provider: SocialProviderName
  providerUserId: string
  email: string | null
  emailVerified: boolean
  firstName: string | null
  lastName: string | null
}
