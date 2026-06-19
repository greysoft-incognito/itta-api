import { Resource } from 'resora'

/**
 * ReportResource
 *
 * Mirrors the frontend `Report` contract: the flagged target, the reason/details
 * the reporter gave, the tracked status, and any admin resolution note.
 */
export default class ReportResource extends Resource {
    data () {
        return {
            id: this.id,
            targetType: this.targetType,
            targetId: this.targetId,
            reason: this.reason,
            details: this.resource.getAttribute('details') ?? null,
            status: this.status,
            resolution: this.resource.getAttribute('resolution') ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
