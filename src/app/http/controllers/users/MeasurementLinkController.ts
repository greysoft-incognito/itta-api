import { BaseController } from '@controllers/BaseController'
import { MeasurementGrant } from '@app/models/MeasurementGrant'
import { MeasurementLinking } from 'src/app/support/partners/MeasurementLinking'
import { RequestException } from '@arkstack/common'
import { assertOwner } from 'src/app/http/authorization'

/**
 * MeasurementLinkController
 *
 * The client's side of partner linking: issue a one-time code to paste into a
 * partner shop, and revoke a partner's access.
 */
export default class MeasurementLinkController extends BaseController {
  /** POST /measurements/link-codes — `{ measurementId?, scopes }`. */
  async createCode() {
    const data = await this.validate({
      measurementId: ['nullable', 'string'],
      scopes: ['required', 'array'],
    })

    const issued = await MeasurementLinking.issueCode(this.ctx.req.user!.id, {
      measurementId: data.measurementId ?? null,
      scopes: data.scopes,
    })

    return this.ctx.res.status(201).json({
      status: 'success',
      message: 'Link code created',
      code: 201,
      data: issued,
    })
  }

  /** DELETE /me/measurement-grants/:grant */
  async revoke() {
    const grant = await MeasurementGrant.query().find(String(this.params.grant))

    if (!grant) throw new RequestException('Connection not found', 404)
    assertOwner(grant.userId, this.ctx.req.user!.id)

    await grant.revoke()

    return this.ctx.res.status(204).send()
  }
}
