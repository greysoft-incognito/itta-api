import { Hash, Logger } from '@arkstack/common'

import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { DB } from '@arkstack/database'
import { QuickActions } from 'src/core/notifications/actions'
import { User } from '@app/models/User'
import { auth } from 'src/core/auth-instance'
import { profileResourceData } from 'src/app/services/ProfileService'
import { userRole } from 'src/app/support/roles'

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
            role: ['nullable', 'in:client,creator'],
        })

        const firstName = data.firstname ?? data.name?.split(' ')[0] ?? data.email.split('@')[0] ?? 'User'
        const lastName = data.lastname ?? (data.name ? data.name.split(' ').slice(1).join(' ') : '')

        const role = userRole(data.role ?? 'client')
        const password = await Hash.make(data.password)
        const { user, profile } = await DB.transaction(async () => {
            const user = await new User().fill({
                firstName,
                lastName,
                email: data.email,
                phone: data.phone,
                role,
                password,
            }).save()
            const profile = role === 'creator'
                ? await new CreatorProfile().fill({ userId: user.id }).save()
                : await new ClientProfile().fill({ userId: user.id }).save()

            profile.setAttribute('user', user)

            return { user, profile }
        })

        try {
            await QuickActions.initVerify(user as never, 'email')
        } catch (error: any) {
            Logger.error('Unable to send registration verification notification: ' + error.message, error)
        }

        const pat = await auth.login(data.email, data.password)

        return new AuthUserDataResource(user)
            .additional({
                status: 'success',
                message: 'Your account has been created successfully',
                code: 201,
                token: pat?.token,
                role: userRole(user.role),
                profile: profileResourceData(user, profile),
            }).response().setStatusCode(201)
    }
}
