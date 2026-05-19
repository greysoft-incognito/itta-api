import { BaseController } from '@controllers/BaseController'
import { HttpContext } from 'clear-router/types/express'
import { QuickActions } from 'src/core/notifications/actions'
import { Resource } from 'resora'
import { str } from '@h3ravel/support'

/**
 * auth/VerificationController
 */
export default class VerificationController extends BaseController {
    /**
     * Create a resource
     * 
     * @param req 
     * @param res 
     */
    async create ({ req }: HttpContext) {
        const form = await this.validate({
            object: ['required', 'in:sms,email'],
        })

        const type = form.object === 'sms' ? 'phone' : 'email'

        await QuickActions.initVerify(req.user!, form.object)

        const _to = str(req.user?.[form.object === 'sms' ? 'phone' : 'email'] as string)
        const to = type === 'email'
            ? `${_to.before('@').mask('*', 1)}@${_to.after('@')}`
            : _to.mask('*', 3, 10)

        return new Resource({})
            .additional({
                status: 'success',
                message: `${str(form.object).title()} verification successfully sent to ${to}`,
                code: 201,
            })
            .response()
            .setHeaders({ 'retry-after': String(60 * 5) })
            .setStatusCode(201)
    }

    /**
     * Update a specific resource
     * 
     * @param req 
     * @param res 
     */
    update = async ({ req }: HttpContext) => {
        const object = this.params.object as 'sms' | 'email'
        const form = await this.validate({
            code: ['required', 'string', 'size:6'],
        })

        await QuickActions.doVerify(req.user!, form.code, object)

        return new Resource({})
            .additional({
                status: 'success',
                message: `${str(object).title()} verification complete.`,
                code: 202,
            })
            .response()
            .setStatusCode(202)
    }
}
