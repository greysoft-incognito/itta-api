import type { ClientProfile } from '@app/models/ClientProfile'
import type { KycProfile } from '@app/models/KycProfile'
import type { SellerProfile } from '@app/models/SellerProfile'
import type { TailorProfile } from '@app/models/TailorProfile'
import type { User } from '@app/models/User'

/**
 * KYC verification mode. With `KYC_AUTO_VERIFY=false` submissions queue as
 * `pending` for an admin decision (manual / real-provider flow); otherwise the
 * built-in demo verifier resolves them inline. Default: on.
 */
export const kycAutoVerify = (): boolean => process.env.KYC_AUTO_VERIFY !== 'false'

type Owner = ClientProfile | TailorProfile | SellerProfile

const PERSON_PROFILE_RELATIONS = ['clientProfile', 'tailorProfile', 'sellerProfile'] as const

/**
 * Legal-identity fields (Tier-1). Per §8.w identity belongs to the PERSON, not a
 * single profile, so these carry across every profile the human links. Tier-2
 * extras (BVN, business address) stay profile-specific and are NOT listed here.
 */
export const PERSON_IDENTITY_FIELDS = ['legalName', 'dateOfBirth', 'nin', 'selfieUrl', 'phone'] as const

/** True when a KYC row holds a verified legal identity (Tier-1 or above). */
export function identityVerified (kyc: KycProfile | null | undefined): boolean {
    if (!kyc) return false

    // Either a verified NIN, or a verified Tier-1 (a provider session may verify
    // identity via a passport/licence, with no NIN captured).
    return (kyc.tier >= 1 && kyc.status === 'verified') || (Boolean(kyc.nin) && kyc.ninStatus === 'verified')
}

/** Every runtime profile the person owns (client, tailor, seller). */
export async function personProfiles (user: User): Promise<Owner[]> {
    const rows = await Promise.all(
        PERSON_PROFILE_RELATIONS.map(rel => (user as unknown as Record<string, () => { first: () => Promise<Owner | null> }>)[rel]().first()),
    )

    return rows.filter(Boolean) as Owner[]
}

/**
 * The person's verified Tier-1 identity, resolved across ALL their profiles (§8.w).
 * A client who verifies then links a tailor should not be re-verified: the identity
 * is the same human's. Returns the highest-tier verified identity row, or null.
 */
export async function personVerifiedIdentity (user: User): Promise<KycProfile | null> {
    const profiles = await personProfiles(user)
    const rows = await Promise.all(profiles.map(profile => profile.kyc().first() as Promise<KycProfile | null>))
    const verified = rows.filter(identityVerified) as KycProfile[]
    verified.sort((a, b) => b.tier - a.tier)

    return verified[0] ?? null
}

/** The identity fields to copy when carrying a verified identity onto a new profile. */
export function carriedIdentity (identity: KycProfile): Record<string, unknown> {
    return {
        legalName: identity.legalName ?? null,
        dateOfBirth: identity.dateOfBirth ?? null,
        nin: identity.nin ?? null,
        ninStatus: 'verified',
        selfieUrl: identity.selfieUrl ?? null,
        phone: identity.phone ?? null,
        tier: 1,
        status: 'verified',
        submittedAt: identity.submittedAt ?? identity.verifiedAt ?? null,
        verifiedAt: identity.verifiedAt ?? null,
        rejectionReason: null,
    }
}
