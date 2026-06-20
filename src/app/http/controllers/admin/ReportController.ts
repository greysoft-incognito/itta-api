import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import ReportCollection from 'src/app/http/resources/ReportCollection'
import ReportResource from 'src/app/http/resources/ReportResource'
import { Report } from '@app/models/Report'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

const STATUSES = ['pending', 'reviewing', 'actioned', 'dismissed']

/**
 * Admin/ReportController
 *
 * Moderation queue: list every report (optionally filtered) and move a report's
 * status / leave a resolution note. User-side filing and reads live in
 * `social/ReportController`; these routes are admin-gated in `routes/admin.ts`.
 */
export default class AdminReportController extends BaseController {
    /** Every report, newest first, optionally filtered by status/targetType. */
    async index () {
        const query = Report.query()
            .with('reporter')
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .when(this.query.targetType, q => q.where({ targetType: String(this.query.targetType) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new ReportCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** A single report with the reporter, for the detail surface. */
    async show () {
        const report = await Report.query().with('reporter').findOrFail(String(this.params.report))

        return new ReportResource(report).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Move a report's status and/or leave a resolution note. */
    async update () {
        const report = await Report.query().findOrFail(String(this.params.report))
        const data = await this.validate({
            status: ['nullable', `in:${STATUSES.join(',')}`],
            resolution: ['nullable', 'string', 'max:2000'],
        })
        if (data.status == null && data.resolution == null) {
            throw new RequestException('Provide a status or a resolution', 422)
        }

        await report.fill({
            ...(data.status != null ? { status: data.status } : {}),
            ...(data.resolution != null ? { resolution: data.resolution } : {}),
        }).save()
        await recordAdminAction(this.ctx, {
            action: 'report.update', targetType: 'Report', targetId: report.id,
            meta: { status: data.status ?? null, resolved: data.resolution != null },
        })

        return new ReportResource(report).additional({ status: 'success', message: 'Report updated', code: 200 })
    }
}
