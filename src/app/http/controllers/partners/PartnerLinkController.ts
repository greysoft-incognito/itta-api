import { BaseController } from '@controllers/BaseController'
import { MeasurementLinking } from 'src/app/support/partners/MeasurementLinking'
import { PartnerAccessLog } from '@app/models/PartnerAccessLog'

/**
 * PartnerLinkController
 *
 * Partner-side linking: redeem a user's one-time code for a grant token, or
 * drop the link from the partner's end.
 */
export default class PartnerLinkController extends BaseController {
  /** POST /partner/v1/links — `{ code, externalRef? }` → the grant token, shown once. */
  async store() {
    const data = await this.validate({
      code: ['required', 'string', 'max:32'],
      externalRef: ['nullable', 'string', 'max:191'],
    })

    const { grant, token } = await MeasurementLinking.redeem(
      this.ctx.req.partnerClient!,
      data.code,
      data.externalRef ?? null,
    )

    return this.ctx.res.status(201).json({
      status: 'success',
      message: 'Linked',
      code: 201,
      data: {
        grantId: grant.id,
        accessToken: token,
        scopes: grant.scopes,
        externalRef: grant.externalRef ?? null,
        linkedAt: grant.createdAt,
      },
    })
  }

  /** DELETE /partner/v1/links/current — end the grant named by `X-Itta-Grant`. */
  async destroy() {
    const grant = this.ctx.req.measurementGrant!

    await grant.revoke()
    await PartnerAccessLog.record(grant, 'unlink')

    return this.ctx.res.status(204).send()
  }
}
