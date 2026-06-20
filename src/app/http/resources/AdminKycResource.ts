import { Resource } from 'resora'

/** A KYC submission summary for the admin review queue (no PII). */
export default class AdminKycResource extends Resource {
    data () {
        return {
            id: this.id,
            ownerType: this.ownerType,
            ownerId: this.ownerId,
            tier: this.tier,
            status: this.status,
            legalName: this.legalName ?? null,
            submittedAt: this.submittedAt ?? null,
            verifiedAt: this.verifiedAt ?? null,
            rejectionReason: this.rejectionReason ?? null,
        }
    }
}
