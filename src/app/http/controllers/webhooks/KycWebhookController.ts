import { KycProviderManager, KycProviderName, KycWebhookEvent } from 'src/app/support/kyc'
import { applyKycDecision, sessionPii } from 'src/app/support/kyc/apply'

import { BaseController } from '@controllers/BaseController'
import { KycVerification } from '@app/models/KycVerification'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'

/**
 * KycWebhookController
 *
 * Public endpoint the KYC provider (Arkyc) calls on every session event. The
 * signature is verified by the session's provider BEFORE the payload is
 * interpreted; the event then moves the session forward (never backward — retries
 * and out-of-order deliveries are expected) and an approval is applied to the
 * person's tier (see {@link applyKycDecision}).
 */
export default class KycWebhookController extends BaseController {
  /** POST /webhooks/kyc — provider-to-server verification event (public, signed). */
  async store() {
    const payload = (this.body ?? {}) as Record<string, any>
    const sessionId = String(payload.session_id ?? payload.sessionId ?? '')

    RequestException.assertFound(sessionId || null, 'KYC webhook session_id is required', 422)

    const verification = await KycVerification.query()
      .where({ providerSessionId: sessionId })
      .first()
    const provider = KycProviderManager.resolve(
      (verification?.provider ?? KycProviderManager.defaultProvider()) as KycProviderName,
    )
    const rawBody = (this.ctx.req as { rawBody?: Buffer }).rawBody?.length
      ? (this.ctx.req as { rawBody: Buffer }).rawBody
      : Buffer.from(JSON.stringify(payload))

    const event = provider.parseWebhook({ headers: this.ctx.req.headers, rawBody, payload })
    const message = await this.process(event, verification)

    return this.ctx.res
      .status(202)
      .json({ status: 'success', message, code: 202, data: { provider: provider.name } })
  }

  private async process(
    event: KycWebhookEvent,
    verification: KycVerification | null,
  ): Promise<string> {
    // Acknowledge (2xx) deliveries for sessions we no longer track — e.g. one that
    // was replaced by a refresh — so the provider stops retrying them.
    if (!verification) return 'Webhook accepted for unknown KYC session'

    const changes = KycVerification.webhookUpdatePayload(verification, event)

    // Fetch the PII (a provider round-trip) before recording an approval, so the
    // approved status and the tier it grants are written together. Otherwise a
    // read in between sees the step approved while the person is still Tier 0.
    const pii = changes.status === 'approved' ? await sessionPii(verification) : undefined

    const updated = await KycVerification.transaction(async () => {
      await KycVerification.query().where({ id: verification.id }).update(changes)

      const updated = await KycVerification.query().where({ id: verification.id }).first()

      if (!updated) return null

      if (updated.status === 'approved') {
        const user = await User.query().where({ id: updated.userId }).first()

        if (user) await applyKycDecision(user, updated, pii)
      }

      return updated
    })

    if (!updated) return 'Webhook accepted for unknown KYC session'

    return updated.status === event.status
      ? 'KYC webhook processed'
      : 'KYC webhook recorded (stale event ignored)'
  }
}
