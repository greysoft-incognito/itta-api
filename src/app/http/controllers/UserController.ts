import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import UserCollection from 'src/app/http/resources/UserCollection'
import UserResource from 'src/app/http/resources/UserResource'

/**
 * UserController
 */
export default class UserController extends BaseController {
  /**
   * Get all resources
   *
   * @param req
   */
  async index () {
    const users = await User.query().paginate(5)

    return new UserCollection(users)
      .additional({
        status: 'success',
        message: 'OK',
        code: 200,
      })
      .response()
      .setStatusCode(200)
  }

  /**
   * Get a specific resource
   *
   * @param res
   */
  @Bind()
  async show (user: User) {
    return new UserResource(user)
      .additional({
        status: 'success',
        message: 'OK',
        code: 200,
      })
      .response()
      .setStatusCode(200)
  }

  /**
   * Create a resource
   *
   * @param res
   */
  async create () {
    const body = {
      ...this.body,
      password: await Hash.make(String(this.body.password)),
    }

    const data = await User.query().create({
      data: body,
    })

    return new UserResource(data)
      .additional({
        status: 'success',
        message: 'New User created successfully',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Update a specific resource
   *
   * @param res
   */
  @Bind()
  async update (user: User) {
    await user.update({
      data: this.body,
    })

    return new UserResource(user)
      .additional({
        status: 'success',
        message: 'User updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /**
   * Delete a specific resource
   *
   * @param res
   */
  @Bind()
  async destroy (user: User) {
    await user.delete()

    return this.ctx.res.status(204).send()
  }
}
