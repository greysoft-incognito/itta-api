import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { TAKEDOWN_TYPES, TakedownType, restoreContent, takedownContent } from '@app/support/takedown'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/ContentController
 *
 * Moderation takedown/restore for reported content (sew-posts, reviews). Taking
 * content down hides it from public surfaces and marks open reports against it as
 * `actioned`. Gated by `content.takedown`, host-gated, audited.
 */
export default class AdminContentController extends BaseController {
    async takedown () {
        const type = this.contentType()
        const id = String(this.params.id)
        const { reason } = await this.validate({ reason: ['nullable', 'string', 'max:500'] })

        if (!(await takedownContent(type, id))) throw new RequestException('Content not found', 404)
        await recordAdminAction(this.ctx, { action: 'content.takedown', targetType: type, targetId: id, meta: { reason: reason ?? null } })

        return { status: 'success', message: 'Content taken down', code: 200, data: { type, id } }
    }

    async restore () {
        const type = this.contentType()
        const id = String(this.params.id)

        if (!(await restoreContent(type, id))) throw new RequestException('Content not found', 404)
        await recordAdminAction(this.ctx, { action: 'content.restore', targetType: type, targetId: id })

        return { status: 'success', message: 'Content restored', code: 200, data: { type, id } }
    }

    private contentType (): TakedownType {
        const type = String(this.params.type)
        if (!TAKEDOWN_TYPES.includes(type as TakedownType)) {
            throw new RequestException(`Unsupported content type: ${type}`, 422)
        }

        return type as TakedownType
    }
}
