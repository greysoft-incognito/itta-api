import { Resource } from 'resora'

/**
 * JobResource
 */
export default class JobResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof JobResource
     */
    data () {
        return {
            id: this.id,
            title: this.title,
            status: this.status,
            price: this.price ?? null,
            postId: this.postId ?? null,
            startDate: this.startDate ?? null,
            dueDate: this.dueDate ?? null,
            hardStopDate: this.hardStopDate ?? null,
            progress: this.progress ?? null,
            clientName: this.clientName ?? null,
            providerName: this.providerName ?? null,
            selectedBidId: this.selectedBidId ?? null,
            clientId: this.clientId ?? null,
            providerId: this.providerId ?? null,
            durationDays: this.durationDays ?? null,
            endDate: this.endDate ?? null,
            progressUpdates: this.progressUpdates ?? [],
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
