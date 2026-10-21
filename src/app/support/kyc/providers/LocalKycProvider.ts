import type {
  CreateKycSessionInput,
  KycProviderName,
  KycSession,
  KycSessionDecision,
  KycWebhookSignatureInput,
} from '../types'

import { KycProvider } from '../KycProvider'
import { KycProviderException } from '../KycProviderException'
import { randomUUID } from 'node:crypto'

/**
 * The built-in demo KYC provider. Mints a synthetic session and approves it on
 * reconcile, so development and the test suite exercise the full session flow
 * without a live Arkyc project. Selected by `KYC_PROVIDER=local` (the default when
 * no external provider is configured). Never use in production.
 */
export class LocalKycProvider extends KycProvider {
  readonly name: KycProviderName = 'local'

  async createSession(input: CreateKycSessionInput): Promise<KycSession> {
    const id = `local-${input.step}-${randomUUID()}`

    return {
      provider: this.name,
      providerSessionId: id,
      sessionToken: `local-token-${id}`,
      verificationUrl: null,
      status: 'in_progress',
      metadata: { callback: input.callback, step: input.step, mode: 'local' },
    }
  }

  // The demo verifier always concludes "approved". A declined outcome can still be
  // simulated via a crafted webhook payload (whose `status` the webhook honours).
  async getSessionDecision(providerSessionId: string): Promise<KycSessionDecision> {
    // Dev/test affordance: a session id carrying `expired` reports the same
    // `session_expired` signal Arkyc would, so the delete-and-recreate path can be
    // exercised without a live provider.
    if (providerSessionId.includes('expired')) {
      throw KycProviderException.sessionExpired(this.name, 'getSessionDecision')
    }

    return {
      providerSessionId,
      status: 'approved',
      decision: { status: 'approved', reason: null, mode: 'local' },
      metadata: { decisionFetchedAt: new Date().toISOString() },
    }
  }

  // No signing for the local provider: deliveries are accepted as-is so dev and the
  // test suite can simulate outcomes. Never in production, where a stale `local`
  // session row would otherwise let anyone forge an unsigned approval.
  verifyWebhookSignature(_input: KycWebhookSignatureInput): void {
    if (config('app.env', 'local') === 'production') {
      throw new KycProviderException(
        'The local KYC provider does not accept webhooks in production',
        {
          provider: this.name,
          operation: 'verifyWebhookSignature',
          status: 403,
        },
      )
    }
  }
}
