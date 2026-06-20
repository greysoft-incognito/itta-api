import { KycProfile, KycStatus, KycTier } from '@app/models/KycProfile'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { kycAutoVerify } from 'src/app/support/kyc'
import { syncMedia } from 'src/app/support/media'

type Profile = ClientProfile | CreatorProfile

const NIN_RE = /^\d{11}$/
const BVN_RE = /^2\d{10}$/
const PHONE_RE = /^(234\d{10}|0\d{10})$/

const NIN_REJECTION = 'Identity could not be matched against NIMC records. Double-check your NIN.'
const BVN_REJECTION = 'Bank could not verify this BVN. Confirm it with your bank and try again.'

interface AccountKyc {
    tier: KycTier
    status: KycStatus
    submittedAt: string | null
    verifiedAt: string | null
    rejectionReason: string | null
    bvn: string | null
    businessAddress: string | null
}

/**
 * KycController
 *
 * Identity verification (KYC). Tier 1 verifies a NIN + selfie; Tier 2 (gated on
 * Tier 1) adds BVN + address. Validation and the demo accept/reject triggers are
 * ported from the frontend `kyc.ts`; the synchronous verify here stands in for a
 * real provider (Smile ID/Dojah/VerifyMe) and can be swapped for an async webhook.
 */
export default class KycController extends BaseController {
    /** GET /me/kyc — current verification state for the active profile. */
    async show () {
        const profile = await this.profile()
        const kyc = await profile.kyc().first()

        return { status: 'success', message: 'OK', code: 200, data: this.view(kyc) }
    }

    /** POST /me/kyc/tier-1 — submit basic identity (NIN, selfie, phone). */
    async submitTier1 () {
        const data = await this.validate({
            legalName: ['required', 'string'],
            dateOfBirth: ['required', 'string'],
            nin: ['required', 'string'],
            phone: ['required', 'string'],
            selfieUrl: ['required', 'string'],
            selfieMediaId: ['nullable', 'string'],
        })
        if (!NIN_RE.test(String(data.nin).trim())) throw new RequestException('NIN must be exactly 11 digits.', 422)
        if (!PHONE_RE.test(String(data.phone).replace(/\D+/g, ''))) {
            throw new RequestException('Phone number looks wrong, try +2348… or 080…', 422)
        }

        const user = this.user()
        const profile = await this.profile()
        const kyc = (await profile.kyc().first()) ?? profile.kyc().make()
        const now = new Date().toISOString()

        // With auto-verify off, the submission queues as `pending` for an admin decision.
        let decision: Record<string, unknown>
        let message: string
        if (!kycAutoVerify()) {
            decision = { tier: 0, status: 'pending', ninStatus: 'pending', verifiedAt: null, rejectionReason: null }
            message = 'Submitted for review'
        } else if (String(data.nin).startsWith('0000')) {
            decision = { tier: 0, status: 'unverified', ninStatus: 'rejected', verifiedAt: null, rejectionReason: NIN_REJECTION }
            message = 'Verification could not be completed'
        } else {
            decision = { tier: 1, status: 'verified', ninStatus: 'verified', verifiedAt: now, rejectionReason: null }
            message = 'Basic verification complete'
        }

        await kyc.fill({
            legalName: String(data.legalName).trim(),
            dateOfBirth: data.dateOfBirth,
            nin: data.nin,
            selfieUrl: data.selfieUrl,
            phone: data.phone,
            submittedAt: now,
            ...decision,
        }).save()

        // Attach the uploaded selfie (keeps it alive past the media sweep). Only when
        // a new media id is supplied — a re-submit with the same selfie keeps it.
        if (data.selfieMediaId) {
            await syncMedia({
                attachableType: 'KycProfile', attachableId: kyc.id, collection: 'selfie',
                mediaIds: [String(data.selfieMediaId)], ownerId: user.id,
            })
        }

        // KYC validated the phone; reflect it on the account.
        await user.fill({ phone: data.phone, phoneVerifiedAt: now as never }).save()

        return this.respond(kyc, message)
    }

    /** POST /me/kyc/tier-2 — submit pro verification (BVN, address). Requires Tier 1. */
    async submitTier2 () {
        const user = this.user()
        const profile = await this.profile()
        const kyc = await profile.kyc().first()
        if (!kyc || kyc.tier < 1 || kyc.status !== 'verified') {
            throw new RequestException('Complete Basic verification before applying for Pro.', 422)
        }

        const data = await this.validate({
            bvn: ['required', 'string'],
            businessAddress: ['nullable', 'string'],
            addressLine1: ['nullable', 'string'],
            city: ['nullable', 'string'],
            state: ['nullable', 'string'],
        })
        if (!BVN_RE.test(String(data.bvn).trim())) throw new RequestException('BVN must be 11 digits, starting with 2.', 422)
        if (user.role === 'creator' && !String(data.businessAddress ?? '').trim()) {
            throw new RequestException('Business address is required for Creator Pro.', 422)
        }

        const now = new Date().toISOString()

        let decision: Record<string, unknown>
        let message: string
        if (!kycAutoVerify()) {
            // Tier 1 stays valid; Tier 2 awaits an admin decision.
            decision = { status: 'pending' }
            message = 'Submitted for review'
        } else if (String(data.bvn).startsWith('20000')) {
            decision = { tier: 1, status: 'verified', rejectionReason: BVN_REJECTION }
            message = 'Verification could not be completed'
        } else {
            decision = { tier: 2, status: 'verified', verifiedAt: now, rejectionReason: null }
            message = 'Pro verification complete'
        }

        await kyc.fill({
            bvn: data.bvn,
            businessAddress: (data.businessAddress as string) ?? null,
            addressLine1: (data.addressLine1 as string) ?? kyc.addressLine1 ?? null,
            city: (data.city as string) ?? kyc.city ?? null,
            state: (data.state as string) ?? kyc.state ?? null,
            submittedAt: now,
            ...decision,
        }).save()

        return this.respond(kyc, message)
    }

    private respond (kyc: KycProfile, message: string) {
        return { status: 'success', message, code: 200, data: this.view(kyc) }
    }

    private view (kyc: KycProfile | null): AccountKyc {
        if (!kyc) {
            return { tier: 0, status: 'unverified', submittedAt: null, verifiedAt: null, rejectionReason: null, bvn: null, businessAddress: null }
        }

        return {
            tier: kyc.tier,
            status: kyc.status,
            submittedAt: kyc.submittedAt ?? null,
            verifiedAt: kyc.verifiedAt ?? null,
            rejectionReason: kyc.rejectionReason ?? null,
            bvn: kyc.bvn ?? null,
            businessAddress: kyc.businessAddress ?? null,
        }
    }

    /** The authenticated user's active runtime profile, which owns the KYC. */
    private async profile (): Promise<Profile> {
        const profile = await this.user().profile().first() as Profile | null
        if (!profile) throw new RequestException('Set up your profile before verifying your identity.', 422)

        return profile
    }

    private user (): User {
        return this.ctx.req.user!
    }
}
