import { KycProviderManager, KycProviderName, normalizeKycStatus } from 'src/app/support/kyc'

import { BaseController } from '@controllers/BaseController'
import { KycVerification } from '@app/models/KycVerification'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { applyKycDecision } from 'src/app/support/kyc/apply'

const SUBMITTED = ['approved', 'declined', 'in_review']
const DECIDED = ['approved', 'declined']

/**
 * KycWebhookController
 *
 * Public endpoint the KYC provider (Arkyc) calls to deliver a session decision. The
 * signature is verified against the provider's secret; on approval the decision is
 * applied to the person's tier (see {@link applyKycDecision}).
 */
export default class KycWebhookController extends BaseController {
    /** POST /webhooks/kyc — provider-to-server verification result (public, signed). */
    async store () {
        const payload = this.body as Record<string, any>
        const sessionId = String(payload.session_id ?? payload.sessionId ?? '')
        RequestException.assertFound(sessionId || null, 'KYC webhook session_id is required', 422)

        const verification = await KycVerification.query().where({ providerSessionId: sessionId }).first()
        const providerName = (verification?.provider ?? KycProviderManager.defaultProvider()) as KycProviderName
        const provider = KycProviderManager.resolve(providerName)
        const rawBody = (this.ctx.req as { rawBody?: Buffer }).rawBody?.length
            ? (this.ctx.req as { rawBody: Buffer }).rawBody
            : Buffer.from(JSON.stringify(this.body ?? {}))

        provider.verifyWebhookSignature({ headers: this.ctx.req.headers, rawBody, payload })

        const message = await this.process(payload, verification)

        return this.ctx.res.status(202).json({ status: 'success', message, code: 202, data: { provider: provider.name } })
    }

    private async process (payload: Record<string, any>, verification: KycVerification | null): Promise<string> {
        if (!verification) return 'Webhook accepted for unknown KYC session'

        const status = normalizeKycStatus(payload.status ?? payload.decision ?? payload)
        const now = new Date()

        await KycVerification.query().where({ id: verification.id }).update({
            status,
            decision: payload.decision ?? payload,
            vendorData: payload.user_reference ?? payload.vendor_data ?? verification.vendorData,
            submittedAt: SUBMITTED.includes(status) ? (verification.submittedAt ?? now) : verification.submittedAt,
            decidedAt: DECIDED.includes(status) ? now : verification.decidedAt,
            metadata: {
                ...(verification.metadata ?? {}),
                assets: payload.assets ?? verification.metadata?.assets ?? null,
                webhookEvent: payload.event ?? null,
                webhookStatus: payload.status ?? null,
                webhookDecisionReason: payload.decision_reason ?? null,
                receivedAt: now.toISOString(),
            },
        })

        if (status === 'approved') {
            const user = await User.query().where({ id: verification.userId }).first()
            const updated = await KycVerification.query().where({ id: verification.id }).firstOrFail()
            if (user) await applyKycDecision(user, updated)
        }

        return 'KYC webhook processed'
    }
}
