import { ValidationException, Validator } from 'kanun'

import { BaseController } from '@controllers/BaseController'
import EmptyResource from 'src/app/http/resources/EmptyResource'
import { Hash } from '@arkstack/common'
import { PasswordReset } from 'src/app/models/PasswordReset'
import { SendNotification } from '@app/jobs/SendNotification'
import { User } from 'src/app/models/User'

/**
 * auth/NewPasswordController
 */
export default class NewPasswordController extends BaseController {
    /**
     * Create a resource
     * 
     * @param req 
     */
    async create() {
        const data = await this.validate({
            email: ['required_without:phone', 'email', 'exists:users,email'],
            phone: ['required_without:email', 'string', 'exists:users,phone'],
        })

        const user = await User.query()
            .when(data.email, (query) => query.where({ email: data.email }))
            .when(data.phone, (query) => query.where({ phone: data.phone }))
            .firstOrFail()

        const token = Hash.otp(6, user.email ?? user.phone!, 60 * 5).generate()

        const pr = await new PasswordReset().fill({
            token,
            phone: user.phone,
            email: user.email,
            createdAt: new Date(),
        }).save()

        const msgs = config(`messages.password_reset.${data.email ? 'email' : 'sms'}`)

        const messageData = { code: token, name: user.firstName, reset_link: pr.link() }

        if (data.email) {
            await SendNotification.dispatch({
                channel: 'email',
                recipient: user.email,
                template: msgs.template,
                subject: 'subject' in msgs ? msgs.subject : '',
                data: messageData,
            })
        } else {
            await SendNotification.dispatch({
                channel: 'sms',
                recipient: user.phone!,
                template: msgs.template,
                data: messageData,
            })
        }

        return new EmptyResource({})
            .additional({
                status: 'success',
                message: `We have ${data.email ? 'emailed' : 'texted'} you a password reset code.`,
                code: 201,
            }).response().setStatusCode(201)
    }

    /**
     * Delete a specific resource
     */
    async show() {
        const { token }: { token: string } = await Validator.make(this.params, {
            token: ['required', 'string', 'size:6'],
        }).validate()

        const pr = await PasswordReset.fromToken(token).catch(() => null)

        const delta = pr ? Hash.otp(6, pr.email ?? pr.phone!, 60 * 5).validate({ token: pr.token }) : null

        if (delta === null) {
            if (pr) await pr.delete()

            throw ValidationException.withMessages({
                'token': ['Invalid or expired password reset token.'],
            })
        }

        return new EmptyResource({})
            .additional({
                status: 'success',
                message: 'Password reset verification successful.',
                code: 202,
            }).response().setStatusCode(202)
    }

    /**
     * Update a specific resource
     * 
     * @param req 
     * @param res 
     */
    async update() {
        const data = await Validator.make({ ...this.params, ...this.body }, {
            token: ['required', 'string', 'size:6'],
            password: ['required', 'string', 'confirmed'],
        }).validate()

        const pr = await PasswordReset.fromToken(data.token).catch(() => null)

        const delta = pr ? Hash.otp(6, pr.email ?? pr.phone!, 60 * 5).validate({ token: pr.token }) : null

        if (delta === null || pr === null) {
            if (pr) await pr.delete()
            throw ValidationException.withMessages({
                'token': ['Invalid or expired password reset token.'],
                'password': ['Invalid or expired password reset token.']
            })
        }

        const user = await User.query()
            .when(pr.email, (query) => query.where({ email: pr.email! }))
            .when(pr.phone, (query) => query.where({ phone: pr.phone! }))
            .firstOrFail()

        user.password = await Hash.make(data.password)
        await user.save()

        await pr.delete()

        return new EmptyResource({})
            .additional({
                status: 'success',
                message: 'Password updated successfully',
                code: 202,
            }).response().setStatusCode(202)
    }
}
