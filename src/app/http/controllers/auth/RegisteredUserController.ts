import { BaseController } from '@controllers/BaseController'
import { Hash } from '@arkstack/common'
import { QuickActions } from 'src/core/notifications/actions'
import { User } from '@app/models/User'
import UserResource from '../../resources/UserResource'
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
    create = async () => {
        const data = await this.validate({
            name: ['nullable', 'required_without_all:firstname,lastname', 'string', 'min:2'],
            firstname: ['nullable', 'required_without:name', 'string', 'min:2'],
            lastname: ['nullable', 'string', 'min:2'],
            email: ['nullable', 'required_without:phone', 'email', 'unique:users,email'],
            phone: ['nullable', 'required_without:email', 'string'],
            password: 'required|string|min:8|confirmed',
            role: ['nullable', 'in:customer,fashioneer'],
        })

        const firstName = data.firstname ?? data.name?.split(' ')[0] ?? data.email.split('@')[0] ?? 'User'
        const lastName = data.lastname ?? (data.name ? data.name.split(' ').slice(1).join(' ') : '')

        const user = await new User().fill({
            firstName,
            lastName,
            email: data.email,
            phone: data.phone,
            role: data.role ?? 'customer',
            password: await Hash.make(data.password)
        }).save()

        await QuickActions.initVerify(user as never, 'email')

        const pat = await auth.login(data.email, data.password)

        return new UserResource(user)
            .additional({
                status: 'success',
                message: 'Your account has been created successfully',
                code: 201,
                token: pat?.token,
            })
            .response()
            .setStatusCode(201)
    }
}
