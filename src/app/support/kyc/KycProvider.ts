import type {
  CreateKycSessionInput,
  KycProviderName,
  KycSession,
  KycSessionDecision,
  KycSessionPii,
  KycWebhookEvent,
  KycWebhookSignatureInput,
  KycWebhookSyncResult,
} from './types'

import { KycProviderException } from './KycProviderException'
import { normalizeKycStatus } from './status'

/**
 * A KYC provider. Concrete providers (Arkyc, and the built-in `local` demo verifier)
 * implement the operations they support; the rest throw `unsupportedOperation`, so
 * one provider can be swapped for another purely via config.
 */
export abstract class KycProvider {
  abstract readonly name: KycProviderName

  protected unsupported(operation: string): never {
    throw KycProviderException.unsupportedOperation(this.name, operation)
  }

  /** Open a verification session and (for widget providers) mint its client token. */
  async createSession(_input: CreateKycSessionInput): Promise<KycSession> {
    this.unsupported('createSession')
  }

  /** The provider's current decision for a session (polled reconciliation). */
  async getSessionDecision(_providerSessionId: string): Promise<KycSessionDecision> {
    this.unsupported('getSessionDecision')
  }

  /**
   * Cancel a session that is being replaced, so the stale one stops accepting
   * captures. Best-effort: a no-op where the provider has nothing to cancel.
   */
  async cancelSession(_providerSessionId: string): Promise<void> {}

  /**
   * The session's captured images (selfie, document sides, proof of address), as
   * links valid now. Providers sign these with an expiry, so fetch them when they're
   * shown rather than storing them. Empty when the provider has none.
   */
  async sessionAssets(_providerSessionId: string): Promise<Record<string, string>> {
    return {}
  }

  /** Where an operator can open the session at the provider, or null when there's no such page. */
  sessionUrl(_providerSessionId: string): string | null {
    return null
  }

  /**
   * Extracted PII (identity + verified address) for a completed session. Best-effort:
   * returns an empty object when unsupported or the data is unavailable.
   */
  async getSessionPii(_providerSessionId: string): Promise<KycSessionPii> {
    return {}
  }

  /**
   * Point the provider's webhook endpoint at `url` (e.g. a fresh dev tunnel).
   * Returns `null` when the provider has no managed endpoints (the `local` demo).
   */
  async syncWebhookEndpoint(_url: string): Promise<KycWebhookSyncResult | null> {
    return null
  }

  /** Verify an inbound webhook's signature; throws when invalid/unconfigured. */
  verifyWebhookSignature(_input: KycWebhookSignatureInput): void {
    this.unsupported('verifyWebhookSignature')
  }

  /**
   * Verify an inbound webhook, then parse it into a canonical event. Providers with a
   * typed payload override {@link parseWebhookPayload}; the signature check always
   * runs first, so an unsigned delivery is never interpreted.
   */
  parseWebhook(input: KycWebhookSignatureInput): KycWebhookEvent {
    this.verifyWebhookSignature(input)

    return this.parseWebhookPayload(input.payload)
  }

  protected parseWebhookPayload(payload: Record<string, any>): KycWebhookEvent {
    return {
      providerSessionId: String(payload.session_id ?? payload.sessionId ?? ''),
      event: payload.event ?? null,
      status: normalizeKycStatus(payload.status ?? payload.decision ?? payload),
      reason: payload.reason ?? payload.decision_reason ?? null,
      userReference: payload.user_reference ?? payload.vendor_data ?? null,
      assets: payload.assets ?? null,
      payload,
    }
  }
}
