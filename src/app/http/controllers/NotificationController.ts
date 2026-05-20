import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import NotificationCollection from 'src/app/http/resources/NotificationCollection'
import NotificationResource from 'src/app/http/resources/NotificationResource'
import { UserNotification } from '@app/models/UserNotification'

/**
 * NotificationController
 */
export default class NotificationController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = UserNotification.query().orderBy({ id: 'asc' })

        if (this.query.userId) query.whereKey('userId', String(this.query.userId))

        return new NotificationCollection(
            await query.get()
        ).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param notification  
     */
    @Bind()
    async show (notification: UserNotification) {
        return new NotificationResource(notification).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Create a new resource in the database
     * 
     * @param req 
     */
    @Bind()
    async create () {
        const data = await this.validate({
            userId: ['required', 'string'],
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
        const data = await this.validate({
            userId: ['nullable', 'string'],
            type: ['nullable', 'string'],
            title: ['nullable', 'string'],
            message: ['nullable', 'string'],
            description: ['nullable', 'string'],
            actionText: ['nullable', 'string'],
            actionLink: ['nullable', 'string'],
            read: ['nullable', 'boolean'],
            meta: ['nullable', 'object'],
        })
        const { message, read, ...notificationData } = data
        const updateData = {
            ...notificationData,
            readAt: read ? new Date() : notification.readAt,
        }

        if (data.description || message) {
            updateData.description = data.description ?? message
        }

        await notification.fill(updateData).save()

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
        await notification.delete()

        return this.ctx.res.status(204).send()
    }
}
