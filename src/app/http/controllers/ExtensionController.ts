import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import { OrderExtension } from '@app/models/OrderExtension'
import OrderResource from 'src/app/http/resources/OrderResource'
import { RequestException } from '@arkstack/common'

/**
 * ExtensionController
 *
 * The deadline-extension workflow on an order: the creator requests, the client
 * approves or denies, the creator withdraws. At most one extension is pending
 * per order, and an approval shifts the order's live promised date (and
 * optionally its hard stop) transactionally — the original promise stays
 * immutable.
 */
export default class ExtensionController extends BaseController {
    /** Creator requests an extension (one pending at a time). */
    async request () {
        const order = await this.resolveOrder()
        const creatorProfile = await this.creatorProfile()
        if (!creatorProfile || order.creatorId !== creatorProfile.id) {
            throw new RequestException('Only the assigned creator can request an extension', 403)
        }
        if (order.status !== 'active') throw new RequestException('Only active orders can be extended', 422)

        const pending = await OrderExtension.query().where({ orderId: order.id, status: 'pending' }).first()
        if (pending) throw new RequestException('This order already has a pending extension request', 409)

        const data = await this.validate({
            toPromisedDate: ['required', 'string'],
            reason: ['nullable', 'string'],
        })

        await new OrderExtension().fill({
            orderId: order.id,
            fromPromisedDate: order.promisedDate ?? order.startDate ?? null,
            toPromisedDate: data.toPromisedDate,
            reason: data.reason ?? null,
            status: 'pending',
        }).save()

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

        return this.orderResponse(order, 'Extension denied')
    }

    /** Creator withdraws their own pending request. */
    async withdraw () {
        const order = await this.resolveOrder()
        const creatorProfile = await this.creatorProfile()
        if (!creatorProfile || order.creatorId !== creatorProfile.id) {
            throw new RequestException('Only the assigned creator can withdraw this request', 403)
        }
        const extension = await this.resolvePendingExtension(order.id)

        await extension.fill({ status: 'withdrawn', respondedAt: new Date().toISOString() }).save()

        return this.orderResponse(order, 'Extension withdrawn')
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

    private creatorProfile () {
        return CreatorProfile.query().where({ userId: this.ctx.req.user!.id }).first()
    }

    private async orderResponse (order: Job, message: string) {
        await order.load('fashionId')
        await order.load({ milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }) } as never)
        await order.load('extensions')

        return new OrderResource(order).additional({ status: 'success', message, code: 200 })
    }
}
