import { Model } from 'arkormx'
import { timingSafeEqual } from 'node:crypto'

export class PasswordReset extends Model {
  declare id: string
  declare email: string | null
  declare phone: string | null
  declare token: string
  declare attempts: number
  declare createdAt: Date
  declare updatedAt: Date

  static readonly MAX_ATTEMPTS = 5

  /**
   * The open reset for this email or phone whose code is `code`.
   *
   * Every check spends one attempt before comparing, and a reset is discarded
   * once its attempts run out.
   */
  static async redeem(
    identity: { email: string } | { phone: string },
    code: string,
  ): Promise<PasswordReset | null> {
    const reset = await this.query().where(identity).latest().first()

    if (!reset) return null

    if (reset.attempts >= this.MAX_ATTEMPTS) {
      await reset.delete()

      return null
    }

    const spent = await this.query()
      .where({ id: reset.id, attempts: reset.attempts })
      .updateFrom({ attempts: reset.attempts + 1 })

    return spent > 0 && reset.matches(code) ? reset : null
  }

  matches(code: string): boolean {
    const expected = Buffer.from(this.token)
    const actual = Buffer.from(code)

    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }

  /**
   * The emailed reset link. Its token is base64url("<code>-<email or phone>"),
   * so the page it opens can submit both.
   */
  link() {
    const token = Buffer.from(`${this.token}-${this.email ?? this.phone}`).toString('base64url')

    return `${config('app.frontend_url')}/auth/reset-password?token=${token}`
  }
}
