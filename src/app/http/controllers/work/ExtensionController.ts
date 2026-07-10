import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { Job } from '@app/models/Job'
import { OrderExtension } from '@app/models/OrderExtension'
import OrderResource from 'src/app/http/resources/OrderResource'
import { RequestException } from '@arkstack/common'
import { notify, recordActivity } from 'src/app/support/events'
import { orderParticipantUserIds } from 'src/app/support/order-participants'

/**
 * ExtensionController
 *
 * The deadline-extension workflow on an order: the tailor requests, the client
 * approves or denies, the tailor withdraws. At most one extension is pending
 * per order, and an approval shifts the order's live promised date (and
 * optionally its hard stop) transactionally — the original promise stays
 * immutable.
 */
export default class ExtensionController extends BaseController {
    /** Tailor requests an extension (one pending at a time). */
    async request () {
        const order = await this.resolveOrder()
        const tailorProfile = await this.tailorProfile()
        if (!tailorProfile || order.providerId !== tailorProfile.id) {
            throw new RequestException('Only the assigned tailor can request an extension', 403)
        }
        if (order.status !== 'active') throw new RequestException('Only active orders can be extended', 422)

        const pending = await OrderExtension.query().where({ orderId: order.id, status: 'pending' }).first()
        if (pending) throw new RequestException('This order already has a pending extension request', 409)

        const data = await this.validate({
            toPromisedDate: ['required', 'string'],
            reason: ['nullable', 'string'],
        })

        const extension = await new OrderExtension().fill({
            orderId: order.id,
            fromPromisedDate: order.promisedDate ?? order.startDate ?? null,
            toPromisedDate: data.toPromisedDate,
            reason: data.reason ?? null,
            status: 'pending',
        }).save()

        // The tailor asked; the client decides — notify the client.
        const { clientUserId } = await orderParticipantUserIds(order)
        if (clientUserId) {
            await notify({
                userId: clientUserId,
                recipientRole: 'client',
                type: 'EXTENSION_REQUESTED',
                title: 'Extension requested',
                description: `The tailor requested more time on "${order.title}".`,
                meta: { orderId: order.id, extensionId: extension.id, side: 'client' },
                dedupeKey: `extension-requested:${extension.id}`,
            })
        }

        return this.orderResponse(order, 'Extension requested')
    }

    /** Client approves — shifts the promised date (and optionally the hard stop). */
    async approve () {
        const order = await this.resolveOrder()
        await this.assertClient(order)
        const extension = await this.resolvePendingExtension(order.id)

        const data = await this.validate({
            newHardStopDate: ['nullable', 'string'],
            sewerNote: ['nullable', 'string'],
        })

        await Job.transaction(async () => {
            await extension.fill({
                status: 'approved',
                respondedAt: new Date().toISOString(),
                sewerNote: data.sewerNote ?? null,
                newHardStopDate: data.newHardStopDate ?? null,
            }).save()

            const changes: Record<string, unknown> = { promisedDate: extension.toPromisedDate }
            if (data.newHardStopDate) changes.hardStopDate = data.newHardStopDate
            await order.fill(changes).save()
        })
        await this.notifyProviderOfDecision(order, extension.id, 'approved')

        return this.orderResponse(order, 'Extension approved')
    }

    /** Client denies — the promised date is unchanged. */
    async deny () {
        const order = await this.resolveOrder()
        await this.assertClient(order)
        const extension = await this.resolvePendingExtension(order.id)

        const data = await this.validate({ sewerNote: ['nullable', 'string'] })
        await extension.fill({
            status: 'denied',
            respondedAt: new Date().toISOString(),
            sewerNote: data.sewerNote ?? null,
        }).save()
        await this.notifyProviderOfDecision(order, extension.id, 'denied')

        return this.orderResponse(order, 'Extension denied')
    }

    /** Tailor withdraws their own pending request. */
    async withdraw () {
        const order = await this.resolveOrder()
        const tailorProfile = await this.tailorProfile()
        if (!tailorProfile || order.providerId !== tailorProfile.id) {
            throw new RequestException('Only the assigned tailor can withdraw this request', 403)
        }
        const extension = await this.resolvePendingExtension(order.id)

        await extension.fill({ status: 'withdrawn', respondedAt: new Date().toISOString() }).save()

        // The tailor withdrew their own request — let the client know it's gone.
        const { clientUserId } = await orderParticipantUserIds(order)
        if (clientUserId) {
            await notify({
                userId: clientUserId,
                recipientRole: 'client',
                type: 'EXTENSION_WITHDRAWN',
                title: 'Extension withdrawn',
                description: `The tailor withdrew their extension request on "${order.title}".`,
                meta: { orderId: order.id, extensionId: extension.id, side: 'client' },
                dedupeKey: `extension-withdrawn:${extension.id}`,
            })
        }

        return this.orderResponse(order, 'Extension withdrawn')
    }

    /** The client approved/denied an extension — notify the requesting tailor. */
    private async notifyProviderOfDecision (order: Job, extensionId: string, outcome: 'approved' | 'denied'): Promise<void> {
        await recordActivity({
            userId: this.ctx.req.user!.id,
            type: 'EXTENSION_DECIDED',
            title: `Extension ${outcome}`,
            description: `You ${outcome} the extension on "${order.title}"`,
            icon: 'calendar',
            meta: { orderId: order.id, extensionId, side: 'client' },
            dedupeKey: `extension-${outcome}:${extensionId}`,
        })

        const { providerUserId } = await orderParticipantUserIds(order)
        if (!providerUserId) return
        await notify({
            userId: providerUserId,
            recipientRole: 'tailor',
            type: 'EXTENSION_DECIDED',
            title: `Extension ${outcome}`,
            description: `The client ${outcome} your extension request on "${order.title}".`,
            meta: { orderId: order.id, extensionId, side: 'provider' },
            dedupeKey: `extension-${outcome}:${extensionId}`,
        })
    }

    private async resolveOrder (): Promise<Job> {
        return Job.query().findOrFail(String(this.params.job))
    }

    private async resolvePendingExtension (orderId: string): Promise<OrderExtension> {
        const extension = await OrderExtension.query().where({ id: String(this.params.extension), orderId }).first()
        if (!extension) throw new RequestException('Extension request not found', 404)
        if (extension.status !== 'pending') throw new RequestException(`This request is already ${extension.status}`, 422)

        return extension
    }

    private async assertClient (order: Job): Promise<void> {
        const clientProfile = await ClientProfile.query().where({ userId: this.ctx.req.user!.id }).first()
        if (!clientProfile || order.clientId !== clientProfile.id) {
            throw new RequestException('Only the client can decide on an extension', 403)
        }
    }

    private tailorProfile () {
        return this.activeTailorProfile()
    }

    private async orderResponse (order: Job, message: string) {
        await order.load('fashionId')
        await order.load({ milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }) } as never)
        await order.load('extensions')

        return new OrderResource(order).additional({ status: 'success', message, code: 200 })
    }
}
