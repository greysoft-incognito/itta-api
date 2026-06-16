import { Model } from 'arkormx'

export type KycTier = 0 | 1 | 2
export type KycStatus = 'unverified' | 'pending' | 'verified' | 'rejected'

/**
 * KycProfile
 *
 * Identity verification state owned by a runtime profile (ClientProfile or
 * CreatorProfile) via a polymorphic `owner`. `tier` is the highest verified
 * level; `status`/`rejectionReason` reflect the latest attempt. Tier 1 holds
 * identity (NIN, selfie); Tier 2 adds bank (BVN) and address.
 */
export class KycProfile extends Model {
    protected static table = 'kyc_profiles'

    declare id: string
    declare ownerType: string
    declare ownerId: string
    declare tier: KycTier
    declare status: KycStatus
    declare legalName?: string | null
    declare dateOfBirth?: string | null
    declare nin?: string | null
    declare ninStatus?: KycStatus | null
    declare selfieUrl?: string | null
    declare phone?: string | null
    declare bvn?: string | null
    declare businessAddress?: string | null
    declare addressLine1?: string | null
    declare city?: string | null
    declare state?: string | null
    declare submittedAt?: string | null
    declare verifiedAt?: string | null
    declare rejectionReason?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        ownerType: 'owner_type',
        ownerId: 'owner_id',
        legalName: 'legal_name',
        dateOfBirth: 'date_of_birth',
        ninStatus: 'nin_status',
        selfieUrl: 'selfie_url',
        businessAddress: 'business_address',
        addressLine1: 'address_line1',
        submittedAt: 'submitted_at',
        verifiedAt: 'verified_at',
        rejectionReason: 'rejection_reason',
    }

    owner () {
        return this.morphTo('owner', 'ownerType', 'ownerId')
    }
}
