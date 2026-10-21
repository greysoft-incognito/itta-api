import { ClientProfile } from '@app/models/ClientProfile'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { personVerifiedIdentity } from './identity'

type Profile = ClientProfile | TailorProfile | SellerProfile

/** Direct sew requests above this many naira need a verified identity (Tier 1). */
export const KYC_HIGH_VALUE_REQUEST = 50_000

/**
 * A profile's KYC tier, as the KYC page shows it: its own record's tier, or
 * Tier 1 when its owner verified their identity on another of their profiles
 * (identity is person-level, §8.w; address stays per profile).
 */
export async function profileKycTier(profile: Profile): Promise<number> {
  const own = await profile.kyc().first()

  if (own && Number(own.tier) >= 1) return Number(own.tier)

  const owner = await User.query().where({ id: profile.userId }).first()

  return owner && (await personVerifiedIdentity(owner)) ? 1 : 0
}

/**
 * The profile a request acts as: the active-profile header's (owned or managed),
 * else the user's default one.
 */
export async function actingProfile(
  user: User,
  activeProfileId: string | null,
): Promise<Profile | null> {
  if (activeProfileId) {
    for (const model of [ClientProfile, TailorProfile, SellerProfile]) {
      const profile = await model.query().where({ id: activeProfileId }).first()

      if (profile) return profile as Profile
    }
  }

  return ((await user.profile().first()) as Profile | null) ?? null
}
