import type {
    CreateKycSessionInput,
    KycProviderName,
    KycSession,
    KycSessionDecision,
    KycSessionPii,
    KycWebhookSignatureInput,
} from './types'

import { KycProviderException } from './KycProviderException'

/**
 * A KYC provider. Concrete providers (Arkyc, and the built-in `local` demo verifier)
 * implement the operations they support; the rest throw `unsupportedOperation`, so
 * one provider can be swapped for another purely via config.
 */
export abstract class KycProvider {
    abstract readonly name: KycProviderName

    protected unsupported (operation: string): never {
        throw KycProviderException.unsupportedOperation(this.name, operation)
    }

    /** Open a verification session and (for widget providers) mint its client token. */
    async createSession (_input: CreateKycSessionInput): Promise<KycSession> {
        this.unsupported('createSession')
    }

    /** The provider's current decision for a session (polled reconciliation). */
    async getSessionDecision (_providerSessionId: string): Promise<KycSessionDecision> {
        this.unsupported('getSessionDecision')
    }

    /**
     * Extracted PII (identity + verified address) for a completed session. Best-effort:
     * returns an empty object when unsupported or the data is unavailable.
     */
    async getSessionPii (_providerSessionId: string): Promise<KycSessionPii> {
        return {}
    }

    /** Verify an inbound webhook's signature; throws when invalid/unconfigured. */
    verifyWebhookSignature (_input: KycWebhookSignatureInput): void {
        this.unsupported('verifyWebhookSignature')
    }
}
