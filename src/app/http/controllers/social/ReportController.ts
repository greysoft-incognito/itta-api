import { BaseController } from '@controllers/BaseController'
import ReportCollection from 'src/app/http/resources/ReportCollection'
import ReportResource from 'src/app/http/resources/ReportResource'
import { Report } from '@app/models/Report'
import { perPage } from '@arkstack/common'

const TARGET_TYPES = ['creator', 'client', 'sew-post', 'review']
const REASONS = ['spam', 'inappropriate', 'scam', 'harassment', 'counterfeit', 'other']

/**
 * ReportController
 *
 * User-submitted moderation reports. A user flags a target and the report enters
 * the admin queue; the reporter can see their own reports. Admin triage lives in
 * `admin/ReportController`. Backs the frontend `reportApi`.
 */
export default class ReportController extends BaseController {
    /** File a report against a target. Re-filing the same open target is a no-op. */
    async create () {
        const data = await this.validate({
            targetType: ['required', `in:${TARGET_TYPES.join(',')}`],
            targetId: ['required', 'string'],
            reason: ['required', `in:${REASONS.join(',')}`],
            details: ['nullable', 'string', 'max:2000'],
        })
        const reporterId = this.userId()

        // One open report per (reporter, target) — re-filing returns the existing one
        // instead of stacking duplicates (abuse control + idempotency).
        const existing = await Report.query()
            .where({ reporterId, targetType: data.targetType, targetId: String(data.targetId) })
            .whereIn('status', ['pending', 'reviewing'])
            .first()
        if (existing) {
            return new ReportResource(existing).additional({ status: 'success', message: 'Already reported — our team is reviewing it', code: 200 })
        }

        const report = await new Report().fill({
            reporterId,
            targetType: data.targetType,
            targetId: String(data.targetId),
            reason: data.reason,
            details: data.details ?? null,
            status: 'pending',
        }).save()

        return new ReportResource(report).additional({
            status: 'success', message: 'Thanks for the report — our team will review it', code: 201,
        }).response().setStatusCode(201)
    }

    /** The authenticated user's own reports, newest first. */
    async index () {
        const query = Report.query()
            .where({ reporterId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new ReportCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
