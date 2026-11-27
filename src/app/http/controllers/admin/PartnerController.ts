import { PARTNER_SCOPES, type PartnerScope, isPartnerScope } from 'src/app/support/partners/scopes'
import { RequestException, perPage } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { PartnerAccessLog } from '@app/models/PartnerAccessLog'
import { PartnerClient } from '@app/models/PartnerClient'
import PartnerAccessLogCollection from 'src/app/http/resources/PartnerAccessLogCollection'
import PartnerClientCollection from 'src/app/http/resources/PartnerClientCollection'
import PartnerClientResource from 'src/app/http/resources/PartnerClientResource'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/PartnerController
 *
 * The partner registry behind the measurement API: provision partners, cap
 * their scopes, suspend them and rotate their secrets. Gated by
 * `partners.manage`, audited.
 */
export default class AdminPartnerController extends BaseController {
  /** GET /admin/partners */
  async index() {
    const partners = await PartnerClient.query()
      .when(Boolean(this.query.status), (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new PartnerClientCollection(partners).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/partners/:partner */
  async show() {
    return this.respond(await this.resolve(), 'OK')
  }

  /** POST /admin/partners — the response carries the only copy of the secret. */
  async store() {
    const data = await this.validate({
      name: ['required', 'string', 'max:120'],
      slug: ['required', 'string', 'max:60', 'alpha_dash', 'unique:partner_clients,slug'],
      allowedScopes: ['required', 'array'],
      contactEmail: ['nullable', 'email'],
    })

    const { partner, secret } = await PartnerClient.provision({
      name: data.name,
      slug: String(data.slug).toLowerCase(),
      allowedScopes: this.scopesFrom(data.allowedScopes),
      contactEmail: data.contactEmail ?? null,
    })

    await recordAdminAction(this.ctx, {
      action: 'partner.create',
      targetType: 'PartnerClient',
      targetId: partner.id,
      meta: { allowedScopes: partner.allowedScopes },
    })

    return this.respond(partner, 'Partner created', 201, { clientSecret: secret })
  }

  /** PATCH /admin/partners/:partner — rename, change scopes, suspend or restore. */
  async update() {
    const partner = await this.resolve()
    const data = await this.validate({
      name: ['nullable', 'string', 'max:120'],
      allowedScopes: ['nullable', 'array'],
      status: ['nullable', 'in:active,suspended'],
      contactEmail: ['nullable', 'email'],
    })
    const before = { status: partner.status, allowedScopes: partner.allowedScopes }

    await partner
      .fill({
        ...(data.name ? { name: data.name } : {}),
        ...(data.allowedScopes ? { allowedScopes: this.scopesFrom(data.allowedScopes) } : {}),
        ...(data.status ? { status: data.status } : {}),
        ...(data.contactEmail !== undefined ? { contactEmail: data.contactEmail } : {}),
      })
      .save()

    await recordAdminAction(this.ctx, {
      action: 'partner.update',
      targetType: 'PartnerClient',
      targetId: partner.id,
      meta: { before, after: { status: partner.status, allowedScopes: partner.allowedScopes } },
    })

    return this.respond(partner, 'Partner updated')
  }

  /** POST /admin/partners/:partner/secret — issue a new secret, retiring the old one. */
  async rotateSecret() {
    const partner = await this.resolve()
    const secret = await partner.rotateSecret()

    await recordAdminAction(this.ctx, {
      action: 'partner.rotate_secret',
      targetType: 'PartnerClient',
      targetId: partner.id,
    })

    return this.respond(partner, 'Partner secret rotated', 200, { clientSecret: secret })
  }

  /** GET /admin/partners/:partner/access-log — the partner's reads, newest first. */
  async accessLog() {
    const partner = await this.resolve()
    const page = await PartnerAccessLog.query()
      .where({ partnerClientId: partner.id })
      .when(Boolean(this.query.action), (q) => q.where({ action: String(this.query.action) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new PartnerAccessLogCollection(page).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  private scopesFrom(input: unknown): PartnerScope[] {
    const list = Array.isArray(input) ? input : []
    const unknown = list.filter((scope) => !isPartnerScope(scope))

    if (unknown.length || !list.length) {
      throw new RequestException(
        `allowedScopes must be one or more of: ${PARTNER_SCOPES.join(', ')}`,
        422,
      )
    }

    return PARTNER_SCOPES.filter((scope) => list.includes(scope))
  }

  private respond(
    partner: PartnerClient,
    message: string,
    code = 200,
    credentials?: { clientSecret: string },
  ) {
    return new PartnerClientResource(partner)
      .additional({
        status: 'success',
        message,
        code,
        ...(credentials ? { credentials: { clientId: partner.clientId, ...credentials } } : {}),
      })
      .response()
      .setStatusCode(code)
  }

  private resolve(): Promise<PartnerClient> {
    return PartnerClient.query().findOrFail(String(this.params.partner))
  }
}
