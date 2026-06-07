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
            startDate: this.startDate,
            dueDate: this.dueDate,
            hardStopDate: this.hardStopDate,
            progress: this.progress,
            clientName: this.clientName,
            creatorName: this.creatorName,
            selectedBidId: this.selectedBidId,
            clientId: this.clientId,
            creatorId: this.creatorId,
            durationDays: this.durationDays,
            endDate: this.endDate,
            progressUpdates: this.progressUpdates ?? [],
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
