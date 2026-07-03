import { Hash, Logger } from '@arkstack/common'

import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import { BaseController } from '@controllers/BaseController'
import { QuickActions } from 'src/core/notifications/actions'
import { User } from '@app/models/User'
import { attributeReferral } from 'src/app/support/referrals'
import { auth } from 'src/core/auth-instance'

/**
 * RegisteredUserController
 */
export default class RegisteredUserController extends BaseController {
    /**
     * Create a resource
     * 
     * @param req 
     * @param res 
     */
    async create () {
        const data = await this.validate({
            name: ['nullable', 'required_without_all:firstname,lastname', 'string', 'min:2'],
            firstname: ['nullable', 'required_without:name', 'string', 'min:2'],
            lastname: ['nullable', 'string', 'min:2'],
            email: ['required', 'email', 'unique:users,email'],
            phone: ['nullable', 'string'],
            password: 'required|string|min:8|confirmed',
            role: ['nullable', 'in:client,tailor'],
            referralCode: ['nullable', 'string'],
        })

        const firstName = data.firstname ?? data.name?.split(' ')[0] ?? data.email.split('@')[0] ?? 'User'
        const lastName = data.lastname ?? (data.name ? data.name.split(' ').slice(1).join(' ') : '')

        const password = await Hash.make(data.password)
        const user = await User.transaction(async () => {
            const user = await new User().fill({
                firstName,
                lastName,
                email: data.email,
                phone: data.phone,
                role: data.role,
                password,
            }).save()
            await user.profile().with('user').make().save()

            return user
        })

        // Verification email: awaited + contained so a mail failure is logged and
        // registration still proceeds — but the send stays inside the request
        // lifecycle. A background (fire-and-forget) send that errored AFTER the
        // 201 was taking the worker down, 502-ing the follow-up /me/profiles call.
        try {
            await QuickActions.initVerify(user as never, 'email')
        } catch (error: any) {
            Logger.error('Unable to send registration verification notification: ' + error.message, error)
        }

        if (data.referralCode) {
            try {
                await attributeReferral(user, String(data.referralCode))
            } catch (error: any) {
                Logger.error('Unable to attribute referral: ' + error.message, error)
            }
        }

        const pat = await auth.login(data.email, data.password)
        await user.loadProfile()

        return new AuthUserDataResource(user)
            .additional({
                status: 'success',
                message: 'Your account has been created successfully',
                code: 201,
                token: pat?.token,
                role: user.role,
            }).response().setStatusCode(201)
    }
}
