import { Activity } from '@app/models/Activity'
import ActivityCollection from 'src/app/http/resources/ActivityCollection'
import { BaseController } from '@controllers/BaseController'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * ActivityController
 *
 * The user's own activity feed. Activity events are produced by domain services
 * only — users may list their feed and dismiss their own entries, but never
 * create or edit activity content.
 */
export default class ActivityController extends BaseController {
    /** The user's activity feed, newest first. */
    async index () {
        const query = Activity.query()
            .where({ userId: this.ctx.req.user!.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new ActivityCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** Dismiss (delete) one of the user's own activity entries. */
    async dismiss () {
        const activity = await Activity.query().findOrFail(String(this.params.activity))
        assertOwner(activity.userId, this.ctx.req.user!.id)
        await activity.delete()

        return this.ctx.res.status(204).send()
    }
}
