/**
 * KYC provider abstraction (ported from Roseed). A provider drives an external
 * identity-verification session; `KycProviderManager` resolves the active one from
 * config so a different vendor can be swapped in without touching call sites.
 */
export type KycProviderName = 'arkyc' | 'local' | (string & {})

/**
 * The verification a session covers. Itta maps these onto its tiers:
 * `identity` (NIN + document + liveness) → Tier 1; `address` → Tier 2.
 */
export type KycVerificationStep = 'identity' | 'address'

export type CreateKycSessionInput = {
    /** Frontend URL the provider returns the user to after the widget flow. */
    callback: string
    step: KycVerificationStep
    /** Our reference for the person being verified (the user id). */
    vendorData: string
}

export type KycSession = {
    provider: KycProviderName
    providerSessionId: string
    /** One-time client token the widget opens with (null for local/no-widget flows). */
    sessionToken: string | null
    /** Hosted verification URL when the provider offers a redirect instead of a widget. */
    verificationUrl: string | null
    status: string
    metadata?: Record<string, unknown>
}

export type KycSessionDecision = {
    providerSessionId: string
    status: string
    decision: Record<string, unknown>
    metadata?: Record<string, unknown>
}

export type KycSessionAddress = {
    line1?: string | null
    line2?: string | null
    city?: string | null
    state?: string | null
    postalCode?: string | null
    country?: string | null
}

/** Normalized PII a provider extracts from a completed session (identity + address). */
export type KycSessionPii = {
    firstName?: string | null
    lastName?: string | null
    fullName?: string | null
    dateOfBirth?: string | null
    documentNumber?: string | null
    address?: KycSessionAddress | null
}

export type KycWebhookSignatureInput = {
    headers: Record<string, string | string[] | undefined>
    rawBody: Buffer
    payload: Record<string, unknown>
}
