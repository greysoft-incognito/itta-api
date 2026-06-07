import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import NotificationCollection from 'src/app/http/resources/NotificationCollection'
import NotificationResource from 'src/app/http/resources/NotificationResource'
import { UserNotification } from '@app/models/UserNotification'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * NotificationController
 */
export default class NotificationController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = UserNotification.query().whereKey('userId', this.ctx.req.user!.id).orderBy({ id: 'asc' })

        return new NotificationCollection(
            await query.paginate(perPage(this.query))
        ).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param notification  
     */
     @Bind()
    async show (notification: UserNotification) {
        assertOwner(notification.userId, this.ctx.req.user!.id)

        return new NotificationResource(notification).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Create a new resource in the database
     * 
     * @param req 
     */
    @Bind()
    async create () {
        const data = await this.validate({
            type: ['required', 'string'],
            title: ['required', 'string'],
            message: ['nullable', 'string'],
            description: ['nullable', 'string'],
            actionText: ['nullable', 'string'],
            actionLink: ['nullable', 'string'],
            meta: ['nullable', 'object'],
        })
        const { message, ...notificationData } = data
        const notification = await new UserNotification().fill({
            ...notificationData,
            userId: this.ctx.req.user!.id,
            description: data.description ?? message,
        }).save()

        return new NotificationResource(notification).additional({
            status: 'success',
            message: 'New notification created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param notification 
     * @param req 
     */
    @Bind()
    async update (notification: UserNotification) {
        assertOwner(notification.userId, this.ctx.req.user!.id)

        const data = await this.validate({
            read: ['nullable', 'boolean'],
        })
        await notification.fill({
            readAt: data.read ? new Date() : null,
        }).save()

        return new NotificationResource(notification).additional({
            status: 'success',
            message: 'notification updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param notification  
     */
    async destroy (notification: UserNotification) {
        assertOwner(notification.userId, this.ctx.req.user!.id)

        await notification.delete()

        return this.ctx.res.status(204).send()
    }
}
