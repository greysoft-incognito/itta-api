import { Resource } from 'resora'

/**
 * BidResource
 */
export default class BidResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof BidResource
     */
    data () {
        return {
            id: this.id,
            requestId: this.requestId,
            creatorId: this.creatorId,
            creatorName: this.creatorName,
            amount: this.amount,
            durationDays: this.durationDays,
            message: this.message ?? null,
            viewedByClient: Boolean(this.viewedByClient),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
