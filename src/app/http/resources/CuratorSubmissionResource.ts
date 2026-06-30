import { Resource } from 'resora'

/** CuratorSubmissionResource — mirrors the frontend `CuratorSubmission` contract. */
export default class CuratorSubmissionResource extends Resource {
    data () {
        return {
            id: this.id,
            title: this.title,
            images: (this.images ?? []) as string[],
            category: this.category,
            subCategory: this.subCategory ?? undefined,
            designerId: this.designerId ?? undefined,
            designerName: this.designerName,
            targetGender: this.targetGender ?? undefined,
            notes: this.notes ?? undefined,
            status: this.status,
            createdAt: this.createdAt,
            reviewedAt: this.reviewedAt ?? undefined,
            rejectionReason: this.rejectionReason ?? undefined,
        }
    }
}
