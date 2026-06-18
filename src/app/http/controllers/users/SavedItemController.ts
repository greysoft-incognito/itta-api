import { BaseController } from '@controllers/BaseController'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import { Fabric } from '@app/models/Fabric'
import FabricCollection from 'src/app/http/resources/FabricCollection'
import { perPage } from '@arkstack/common'

/**
 * SavedItemController
 *
 * The authenticated user's saved (liked) items. Save/unsave is the idempotent
 * like/unlike on each resource; these endpoints list what the user has saved.
 */
export default class SavedItemController extends BaseController {
    async designs () {
        const userId = this.ctx.req.user!.id

        const query = Design.query()
            .with('fashionId')
            .whereHas('likes', q => q.where({ userId }))
            .orderBy({ id: 'asc' })

        return new DesignCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    async fabrics () {
        const userId = this.ctx.req.user!.id

        const query = Fabric.query()
            .with(['user', 'fashionId', 'listing'])
            .whereHas('likes', q => q.where({ userId }))
            .orderBy({ id: 'asc' })

        return new FabricCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
