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
            firstname: ['required', 'string', 'min:2'],
            lastname: ['required', 'string', 'min:2'],
            email: ['nullable', 'required_without:phone', 'email', 'unique:users,email'],
            phone: ['nullable', 'required_without:email', 'string'],
            password: 'required|string|min:8|confirmed',
        })

        const user = await User.query().create({
            firstname: data.firstname,
            lastname: data.lastname,
            email: data.email,
            phone: data.phone,
            password: await Hash.make(data.password)
        })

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
