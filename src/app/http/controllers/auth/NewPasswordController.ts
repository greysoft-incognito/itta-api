import { ValidationException, Validator } from 'kanun'

import { BaseController } from '@controllers/BaseController'
import EmptyResource from 'src/app/http/resources/EmptyResource'
import { Hash } from '@arkstack/common'
import type { HttpContext } from 'clear-router/types/express'
import { PasswordReset } from 'src/app/models/PasswordReset'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { SendNotification } from '@app/jobs/SendNotification'
import { User } from 'src/app/models/User'

const RESET_TTL_SECONDS = 60 * 5
const resetKey = (user: User) => `${user.email ?? user.phone}:password-reset`

/** A submitted reset code and the email or phone it was sent to. */
type ResetAttempt = { token: string; email?: string | null; phone?: string | null }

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

    const token = Hash.otp(6, resetKey(user), RESET_TTL_SECONDS).generate()

    await PasswordReset.query()
      .where(user.email ? { email: user.email } : { phone: user.phone! })
      .delete()

    const pr = await new PasswordReset()
      .fill({
        token,
        phone: user.phone,
        email: user.email,
        attempts: 0,
        createdAt: new Date(),
      })
      .save()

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
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Check a reset code against the email or phone it was sent to.
   */
  async show({ req }: HttpContext) {
    const data = await Validator.make(
      {
        ...this.params,
        email: typeof req.query.email === 'string' ? req.query.email : undefined,
        phone: typeof req.query.phone === 'string' ? req.query.phone : undefined,
      },
      {
        token: ['required', 'string', 'size:6'],
        email: ['required_without:phone', 'nullable', 'email'],
        phone: ['required_without:email', 'nullable', 'string'],
      },
    ).validate()

    await this.redeem(data)

    return new EmptyResource({})
      .additional({
        status: 'success',
        message: 'Password reset verification successful.',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /**
   * Consume a reset code, set the new password and sign the account out everywhere.
   */
  async update() {
    const data = await Validator.make(
      { ...this.params, ...this.body },
      {
        token: ['required', 'string', 'size:6'],
        email: ['required_without:phone', 'nullable', 'email'],
        phone: ['required_without:email', 'nullable', 'string'],
        password: ['required', 'string', 'min:8', 'confirmed'],
      },
    ).validate()

    const { user, reset } = await this.redeem(data)

    user.password = await Hash.make(data.password)
    await user.save()
    await reset.delete()
    await PersonalAccessToken.query().where({ userId: user.id }).delete()

    return new EmptyResource({})
      .additional({
        status: 'success',
        message: 'Password updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }

  /** The account and reset matching the submitted email or phone and code. */
  private async redeem(data: ResetAttempt): Promise<{ user: User; reset: PasswordReset }> {
    const user = await User.query()
      .when(data.email, (query) => query.where({ email: data.email }))
      .when(!data.email && data.phone, (query) => query.where({ phone: data.phone }))
      .first()

    const identity = user?.email
      ? { email: user.email }
      : user?.phone
        ? { phone: user.phone }
        : null
    const reset = identity ? await PasswordReset.redeem(identity, data.token) : null
    const valid =
      user !== null &&
      reset !== null &&
      Hash.otp(6, resetKey(user), RESET_TTL_SECONDS).validate({ token: reset.token }) !== null

    if (!valid) {
      if (reset) await reset.delete()

      throw ValidationException.withMessages({
        token: ['Invalid or expired password reset token.'],
      })
    }

    return { user: user!, reset: reset! }
  }
}
