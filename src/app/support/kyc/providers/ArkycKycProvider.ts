import { Arkyc, ArkycApiError } from '@arkyc/sdk'
import type {
    CreateKycSessionInput,
    KycProviderName,
    KycSession,
    KycSessionDecision,
    KycSessionPii,
    KycWebhookSignatureInput,
} from '../types'

import { KycProvider } from '../KycProvider'
import { KycProviderException } from '../KycProviderException'
import { kycConfig } from '../config'

type ArkycSession = {
    id: string
    status?: string | null
    auto_decision?: string | null
    final_decision?: string | null
    decision_reason?: string | null
    risk_score?: number | null
    workflow_id?: string | null
    assets?: Record<string, string> | null
    extracted?: {
        identity?: { first_name?: string, last_name?: string, full_name?: string, date_of_birth?: string, document_number?: string } | null
        address?: { line1?: string, line2?: string, city?: string, region?: string, postal_code?: string, country?: string } | null
    } | null
    expires_at?: string
    completed_at?: string | null
    created_at?: string
    [key: string]: unknown
}

/** Arkyc (@arkyc/sdk) — the default production KYC provider. */
export class ArkycKycProvider extends KycProvider {
    readonly name: KycProviderName = 'arkyc'

    async createSession (input: CreateKycSessionInput): Promise<KycSession> {
        this.assertConfigured('createSession')
        const workflowId = this.workflowId(input.step)

        try {
            const { session, clientToken } = await this.client().sessions.create({
                userReference: input.vendorData,
                metadata: { callback: input.callback, step: input.step },
                workflowId: typeof workflowId === 'string' ? workflowId : null,
            })

            if (!session?.id || !clientToken) {
                throw new KycProviderException('Arkyc did not return a usable verification session', {
                    provider: this.name, operation: 'createSession', status: 502,
                })
            }

            return {
                provider: this.name,
                providerSessionId: session.id,
                sessionToken: clientToken,
                verificationUrl: null,
                status: session.status ?? 'not_started',
                metadata: this.sessionMetadata(session as unknown as ArkycSession),
            }
        } catch (error) {
            if (error instanceof KycProviderException) throw error
            throw this.providerException(error, 'createSession')
        }
    }

    async getSessionDecision (providerSessionId: string): Promise<KycSessionDecision> {
        this.assertConfigured('getSessionDecision')

        try {
            const session = (await this.client().sessions.retrieve(providerSessionId)) as unknown as ArkycSession
            if (!session?.id) {
                throw new KycProviderException('Arkyc did not return a usable verification session', {
                    provider: this.name, operation: 'getSessionDecision', status: 502,
                })
            }

            return {
                providerSessionId: session.id,
                status: this.sessionStatus(session, 'processing'),
                decision: { ...session, reason: session.decision_reason ?? null },
                metadata: { decisionFetchedAt: new Date().toISOString(), ...this.sessionMetadata(session) },
            }
        } catch (error) {
            if (error instanceof KycProviderException) throw error
            throw this.providerException(error, 'getSessionDecision')
        }
    }

    async getSessionPii (providerSessionId: string): Promise<KycSessionPii> {
        if (!this.secretKey()) return {}

        try {
            const session = (await this.client().sessions.retrieve(providerSessionId)) as unknown as ArkycSession
            const extracted = session?.extracted
            if (!extracted) return {}

            return {
                firstName: extracted.identity?.first_name ?? null,
                lastName: extracted.identity?.last_name ?? null,
                fullName: extracted.identity?.full_name ?? null,
                dateOfBirth: extracted.identity?.date_of_birth ?? null,
                documentNumber: extracted.identity?.document_number ?? null,
                address: extracted.address
                    ? {
                        line1: extracted.address.line1 ?? null,
                        line2: extracted.address.line2 ?? null,
                        city: extracted.address.city ?? null,
                        state: extracted.address.region ?? null,
                        postalCode: extracted.address.postal_code ?? null,
                        country: extracted.address.country ?? null,
                    }
                    : null,
            }
        } catch {
            return {}
        }
    }

    verifyWebhookSignature (input: KycWebhookSignatureInput): void {
        const secret = kycConfig<string>('kyc.providers.arkyc.webhook_secret', kycConfig<string>('kyc.webhook_secret'))
        if (!secret) {
            throw new KycProviderException('Arkyc webhook secret is not configured', {
                provider: this.name, operation: 'verifyWebhookSignature', status: 500,
            })
        }

        const signature = this.header(input.headers, 'x-arkyc-signature')
        const timestamp = this.header(input.headers, 'x-arkyc-timestamp')
        if (!signature || !timestamp) {
            throw new KycProviderException('Arkyc webhook signature headers are missing', {
                provider: this.name, operation: 'verifyWebhookSignature', status: 401,
            })
        }

        const verified = this.client().webhooks.verify({
            payload: input.rawBody.toString('utf8'),
            secret: String(secret),
            signature,
            timestamp: Number(timestamp),
        })
        if (!verified) {
            throw new KycProviderException('Invalid Arkyc webhook signature', {
                provider: this.name, operation: 'verifyWebhookSignature', status: 401,
            })
        }
    }

    private assertConfigured (operation: string): void {
        if (!this.secretKey()) {
            throw new KycProviderException('Arkyc secret key must be configured', {
                provider: this.name, operation, status: 500,
            })
        }
    }

    private workflowId (step: CreateKycSessionInput['step']) {
        return kycConfig<string | undefined>(`kyc.providers.arkyc.workflows.${step}`, kycConfig<string | undefined>('kyc.providers.arkyc.workflow_id'))
    }

    private sessionMetadata (session: ArkycSession) {
        return {
            autoDecision: session.auto_decision ?? null,
            finalDecision: session.final_decision ?? null,
            decisionReason: session.decision_reason ?? null,
            riskScore: session.risk_score ?? null,
            workflowId: session.workflow_id ?? null,
            expiresAt: session.expires_at ?? null,
            completedAt: session.completed_at ?? null,
            createdAt: session.created_at ?? null,
            ...(session.assets ? { assets: session.assets } : {}),
        }
    }

    private sessionStatus (session: ArkycSession, fallback: string) {
        return String(session.final_decision ?? session.auto_decision ?? session.status ?? fallback)
    }

    private header (headers: KycWebhookSignatureInput['headers'], name: string) {
        const value = headers[name] ?? headers[name.toLowerCase()]
        return Array.isArray(value) ? value[0] : value
    }

    private secretKey (): string {
        return String(kycConfig<string>('kyc.providers.arkyc.secret_key', '') ?? '')
    }

    private client () {
        return new Arkyc({
            baseUrl: String(kycConfig<string>('kyc.providers.arkyc.api_url', 'https://api.arkyc.toneflix.net')),
            secretKey: this.secretKey(),
        })
    }

    private providerException (error: unknown, operation: string) {
        if (error instanceof ArkycApiError) {
            // Arkyc is authoritative on expiry: it raises the stable `session_expired`
            // key (HTTP 401) when a session and its client token have expired.
            // https://arkyc.toneflix.net/docs/errors
            if (error.error === 'session_expired') return KycProviderException.sessionExpired(this.name, operation, error)

            const isAuthError = [401, 403].includes(error.status)

            return new KycProviderException(
                isAuthError ? 'Unable to authenticate with Arkyc. Please contact support.' : error.message,
                { provider: this.name, operation, status: isAuthError ? 502 : error.status, cause: error },
            )
        }

        return new KycProviderException(
            operation === 'createSession'
                ? 'Unable to create Arkyc verification session'
                : 'Unable to fetch Arkyc session decision',
            { provider: this.name, operation, cause: error instanceof Error ? error : undefined },
        )
    }
}
