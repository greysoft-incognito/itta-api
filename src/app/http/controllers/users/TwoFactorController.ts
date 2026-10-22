import { BaseController } from '@controllers/BaseController'
import { Hash } from '@arkstack/common'
import { RequestException } from '@arkstack/common'
import { TwoFactor } from '@arkstack/auth'
import { User } from '@app/models/User'
import { notify } from 'src/app/support/events'

/**
 * TwoFactorController
 *
 * Authenticator (TOTP) 2FA enrollment from settings — the piece missing beyond
 * the login-time challenge (`/login/2fa`). `setup` issues a secret + otpauth URL,
 * `enable` confirms it with a code and returns one-time recovery codes, and
 * `disable` turns it off after confirming a password or current code.
 */
export default class TwoFactorController extends BaseController {
  /** GET /me/2fa — current 2FA status. */
  async status() {
    const user = this.user()
    const [enabledAt, method, hashes] = await Promise.all([
      TwoFactor.getEnabledAt(user.id),
      TwoFactor.getMethod(user.id),
      TwoFactor.readRecoveryCodeHashes(user.id),
    ])

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        enabled: !!enabledAt,
        enabledAt: enabledAt ?? null,
        method: method ?? null,
        recoveryCodesRemaining: hashes.length,
      },
    }
  }

  /** POST /me/2fa/setup — begin enrollment; returns the secret + otpauth URL (QR). */
  async setup() {
    const user = this.user()

    if (await TwoFactor.getEnabledAt(user.id))
      throw new RequestException('Two-factor is already enabled', 422)

    const { secret, otpauthUrl } = TwoFactor.createSetup(user)

    await TwoFactor.setSecret(user.id, secret) // pending until confirmed

    return {
      status: 'success',
      message: 'Scan the code, then confirm',
      code: 200,
      data: { secret, otpauthUrl },
    }
  }

  /** POST /me/2fa/enable — confirm setup with a code; returns one-time recovery codes. */
  async enable() {
    const user = this.user()
    const data = await this.validate({ code: ['required', 'string'] })

    if (await TwoFactor.getEnabledAt(user.id))
      throw new RequestException('Two-factor is already enabled', 422)

    const secret = await TwoFactor.getSecret(user.id)

    if (!secret) throw new RequestException('Start two-factor setup first', 422)

    if (!TwoFactor.verifyCode(user, secret, String(data.code)))
      throw new RequestException('That code is incorrect', 422)

    await TwoFactor.setEnabledAt(user.id)
    await TwoFactor.setMethod(user.id, 'authenticator')
    await this.securityAlert(
      user.id,
      'Two-factor enabled',
      'Authenticator-based two-factor was turned on for your account.',
    )

    // Recovery codes are deferred: @arkstack/auth's writeRecoveryCodeHashes passes a
    // raw array to the `json` recovery_code_hashes column without stringifying, which
    // pg rejects ("invalid input syntax for type json"). The same call breaks
    // login-time recovery-code consumption, so partial support would be worse than
    // none. Re-enable here (and surface the codes once) when the library is fixed.
    return { status: 'success', message: 'Two-factor enabled', code: 200, data: { enabled: true } }
  }

  /** DELETE /me/2fa — disable after confirming a password or a current code. */
  async disable() {
    const user = this.user()
    const data = await this.validate({
      password: ['nullable', 'string'],
      code: ['nullable', 'string'],
    })

    if (!(await TwoFactor.getEnabledAt(user.id)))
      throw new RequestException('Two-factor is not enabled', 422)

    const okPassword = !!data.password && (await Hash.verify(String(data.password), user.password))
    const secret = await TwoFactor.getSecret(user.id)
    const okCode = !!data.code && !!secret && TwoFactor.verifyCode(user, secret, String(data.code))

    if (!okPassword && !okCode)
      throw new RequestException('Confirm with your password or a current code', 422)

    await TwoFactor.clear(user.id)
    await this.securityAlert(
      user.id,
      'Two-factor disabled',
      'Two-factor authentication was turned off for your account.',
    )

    return {
      status: 'success',
      message: 'Two-factor disabled',
      code: 200,
      data: { enabled: false },
    }
  }

  /** Emit a self-addressed security notification (maps to the 'system' kind). */
  private securityAlert(userId: string, title: string, description: string): Promise<unknown> {
    return notify({
      userId,
      type: 'SECURITY_ALERT',
      title,
      description,
      meta: { kind: 'security' },
    })
  }

  private user(): User {
    return this.ctx.req.user!
  }
}
