import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Notification } from '@app/models/Notification'
import NotificationCollection from 'src/app/http/resources/NotificationCollection'
import NotificationResource from 'src/app/http/resources/NotificationResource'
import { Request } from '@arkstack/http'

/**
 * NotificationController
 */
export default class NotificationController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        return new NotificationCollection(
            await Notification.query().orderBy({ id: 'asc' }).get()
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
    async show (notification: Notification) {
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
    async create (req: Request) {
        const data = await Notification.query().create({
            data: req.body,
        })

        return new NotificationResource(data).additional({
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
    async update (req: Request, notification: Notification) {
        await notification.update({
            data: req.body,
        })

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
    async destroy (notification: Notification) {
        await notification.delete()

        return this.ctx.res.status(204).send()
    }
}
