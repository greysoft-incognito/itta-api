import { OrderReview } from '@app/models/OrderReview'
import { Report } from '@app/models/Report'
import { SewRequest } from '@app/models/SewRequest'
import { recomputeProviderRating } from './reliability'

/** Content types a moderator can take down (mirrors the reportable content types). */
export type TakedownType = 'sew-post' | 'review'

export const TAKEDOWN_TYPES: TakedownType[] = ['sew-post', 'review']

async function resolveContent (type: string, id: string) {
    if (type === 'sew-post') return SewRequest.query().find(id)
    if (type === 'review') return OrderReview.query().find(id)

    return null
}

async function applyTakenDownAt (type: TakedownType, id: string, value: Date | null): Promise<boolean> {
    const content = await resolveContent(type, id)
    if (!content) return false

    await content.fill({ takenDownAt: value }).save()
    // A review's rating no longer counts (or counts again) — recompute the aggregate.
    if (type === 'review') await recomputeProviderRating(String((content as OrderReview).providerId))

    return true
}

/**
 * Hide reported content from public surfaces and mark any open reports against it
 * as `actioned`. Returns false if the target doesn't exist (→ 404).
 */
export async function takedownContent (type: TakedownType, id: string): Promise<boolean> {
    if (!(await applyTakenDownAt(type, id, new Date()))) return false

    const openReports = (await Report.query()
        .where({ targetType: type, targetId: id })
        .whereIn('status', ['pending', 'reviewing'])
        .get()).all()
    for (const report of openReports) await report.fill({ status: 'actioned' }).save()

    return true
}

/** Restore taken-down content to public view. Returns false if not found. */
export async function restoreContent (type: TakedownType, id: string): Promise<boolean> {
    return applyTakenDownAt(type, id, null)
}
