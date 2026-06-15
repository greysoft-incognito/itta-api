import { Resource } from 'resora'

/**
 * ReferralResource
 */
export default class ReferralResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ReferralResource
     */
    data () {
        return {
            id: this.id,
            referrerId: this.referrerId,
            refereeId: this.refereeId ?? null,
            refereeName: this.refereeName ?? null,
            code: this.code,
            status: this.status,
            signupAt: this.signupAt ?? null,
            convertedAt: this.convertedAt ?? null,
            coinsAwarded: Number(this.coinsAwarded ?? 0),
            createdAt: this.createdAt,
        }
    }
}
