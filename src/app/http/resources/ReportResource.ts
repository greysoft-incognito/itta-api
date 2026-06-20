import { Resource } from 'resora'

/**
 * ReportResource
 *
 * Mirrors the frontend `Report` contract: the flagged target, the reason/details
 * the reporter gave, the tracked status, and any admin resolution note.
 */
export default class ReportResource extends Resource {
    data () {
        const reporter = this.resource.getAttribute('reporter') as
            { getAttribute (k: string): unknown } | null

        return {
            id: this.id,
            targetType: this.targetType,
            targetId: this.targetId,
            reason: this.reason,
            details: this.resource.getAttribute('details') ?? null,
            status: this.status,
            resolution: this.resource.getAttribute('resolution') ?? null,
            reporter: reporter
                ? {
                    id: reporter.getAttribute('id'),
                    firstName: reporter.getAttribute('firstName') ?? null,
                    lastName: reporter.getAttribute('lastName') ?? null,
                    email: reporter.getAttribute('email') ?? null,
                }
                : null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
