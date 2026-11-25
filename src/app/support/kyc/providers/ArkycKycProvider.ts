import {
  Arkyc,
  ArkycApiError,
  type DecisionReason,
  type VerificationSession,
  type WebhookEvent,
  type WebhookEventName,
  WebhookSigner,
} from '@arkyc/sdk'
import { Logger } from '@arkstack/common'
import type {
  CreateKycSessionInput,
  KycProviderName,
  KycSession,
  KycSessionDecision,
  KycSessionPii,
  KycWebhookEvent,
  KycWebhookSignatureInput,
  KycWebhookSyncResult,
} from '../types'

import { KycProvider } from '../KycProvider'
import { KycProviderException } from '../KycProviderException'
import type { KycVerificationStatus } from '../status'

type ArkycStatus = VerificationSession['status']

/**
 * Arkyc's session lifecycle → Itta's canonical one. `*_submitted` / `processing` are
 * the person still moving through the flow; only `requires_review` awaits a verdict.
 * https://arkyc.toneflix.net/docs/lifecycle
 */
const STATUS_MAP: Record<ArkycStatus, KycVerificationStatus> = {
  pending: 'not_started',
  started: 'in_progress',
  document_submitted: 'in_progress',
  address_submitted: 'in_progress',
  liveness_submitted: 'in_progress',
  processing: 'in_progress',
  requires_review: 'in_review',
  approved: 'approved',
  rejected: 'declined',
  expired: 'expired',
  cancelled: 'abandoned',
}

/** User-facing copy for the decision reasons Arkyc reports. */
const REASON_MESSAGES: Partial<Record<DecisionReason, string>> = {
  LOW_DOCUMENT_QUALITY: 'Your ID photo was too blurry or dark to read. Retake it in good light.',
  OCR_LOW_CONFIDENCE:
    'We could not read the details on your ID. Retake the photo flat and in focus.',
  DOCUMENT_EXPIRED: 'Your ID has expired. Please use a valid, unexpired document.',
  LIVENESS_FAILED: 'The liveness check did not pass. Make sure your face is clearly visible.',
  LIVENESS_LOW_CONFIDENCE: 'The liveness check was inconclusive. Try again in good light.',
  FACE_MATCH_FAILED: 'Your selfie did not match the photo on your ID.',
  FACE_MATCH_LOW_CONFIDENCE: 'We could not confidently match your selfie to your ID. Try again.',
  MULTIPLE_FACES_DETECTED: 'More than one face was detected. Make sure only you are in frame.',
  ADDRESS_VERIFICATION_FAILED: 'We could not verify your address.',
  ADDRESS_LOW_CONFIDENCE: 'We could not confidently verify your address. Check the details.',
  MANUAL_REJECTION: 'Your verification was reviewed and could not be approved.',
  RETRY_REQUESTED: 'Our reviewer asked you to try the verification again.',
  DOCUMENT_TAMPERING: 'Your document could not be accepted.',
  UNDERAGE: 'You must be of legal age to verify your identity.',
}

/** Every event KycWebhookController handles: a synced endpoint subscribes to all of them. */
const WEBHOOK_EVENTS: WebhookEventName[] = [
  'verification.started',
  'verification.document_submitted',
  'verification.address_submitted',
  'verification.processing',
  'verification.requires_review',
  'verification.approved',
  'verification.rejected',
  'verification.completed',
  'verification.expired',
  'verification.cancelled',
  'verification.screening_alert',
]

/** Error keys that mean OUR integration is misconfigured, not that the user did anything wrong. */
const CONFIG_ERRORS = ['missing_api_key', 'invalid_api_key', 'invalid_workflow']

/** Arkyc (@arkyc/sdk v2) — the production KYC provider. */
export class ArkycKycProvider extends KycProvider {
  readonly name: KycProviderName = 'arkyc'

  async createSession(input: CreateKycSessionInput): Promise<KycSession> {
    this.assertConfigured('createSession')

    try {
      const { session, clientToken } = await this.client().sessions.create({
        userReference: input.vendorData,
        metadata: { callback: input.callback, step: input.step },
        workflowId: this.workflowId(input.step),
      })

      if (!session?.id || !clientToken) {
        throw new KycProviderException('Arkyc did not return a usable verification session', {
          provider: this.name,
          operation: 'createSession',
          status: 502,
        })
      }

      return {
        provider: this.name,
        providerSessionId: session.id,
        sessionToken: clientToken,
        verificationUrl: null,
        status: STATUS_MAP[session.status] ?? 'not_started',
        metadata: this.sessionMetadata(session),
      }
    } catch (error) {
      throw this.providerException(error, 'createSession')
    }
  }

  async getSessionDecision(providerSessionId: string): Promise<KycSessionDecision> {
    this.assertConfigured('getSessionDecision')

    try {
      const session = await this.client().sessions.retrieve(providerSessionId)

      if (!session?.id) {
        throw new KycProviderException('Arkyc did not return a usable verification session', {
          provider: this.name,
          operation: 'getSessionDecision',
          status: 502,
        })
      }

      // `extracted` (PII) and the signed `assets` URLs are kept out of the stored
      // decision record; PII is returned separately for the tier write.
      const { extracted: _extracted, assets: _assets, ...record } = session

      return {
        providerSessionId: session.id,
        status: this.sessionStatus(session),
        reason: this.reasonMessage(session.decision_reason),
        decision: { ...record, reason: this.reasonMessage(session.decision_reason) },
        metadata: { decisionFetchedAt: new Date().toISOString(), ...this.sessionMetadata(session) },
        pii: this.sessionPii(session),
      }
    } catch (error) {
      throw this.providerException(error, 'getSessionDecision')
    }
  }

  async cancelSession(providerSessionId: string): Promise<void> {
    if (!this.secretKey()) return

    try {
      await this.client().sessions.cancel(providerSessionId)
    } catch {
      // Already terminal (or gone) on Arkyc's side — nothing left to cancel.
    }
  }

  async sessionAssets(providerSessionId: string): Promise<Record<string, string>> {
    if (!this.secretKey()) return {}

    try {
      return ((await this.client().sessions.retrieve(providerSessionId)).assets ?? {}) as Record<
        string,
        string
      >
    } catch {
      return {}
    }
  }

  sessionUrl(providerSessionId: string): string | null {
    const base = config('kyc.providers.arkyc.dashboard_url')

    if (!base || !String(base).trim()) return null

    return `${String(base).trim().replace(/\/$/, '')}/sessions/${encodeURIComponent(providerSessionId)}`
  }

  async getSessionPii(providerSessionId: string): Promise<KycSessionPii> {
    if (!this.secretKey()) return {}

    try {
      return this.sessionPii(await this.client().sessions.retrieve(providerSessionId))
    } catch {
      return {}
    }
  }

  /**
   * Point the project's webhook endpoint at `url`. The endpoint is found by its
   * signing secret (`ARKYC_WEBHOOK_SECRET`), which we store anyway to verify
   * deliveries, so no endpoint id is kept. With no secret, or none that matches,
   * a new endpoint is created and its secret returned once to be saved.
   */
  async syncWebhookEndpoint(url: string): Promise<KycWebhookSyncResult> {
    this.assertConfigured('syncWebhookEndpoint')
    const endpoints = this.client().webhooks.endpoints
    const secret = config('kyc.providers.arkyc.webhook_secret', config('kyc.webhook_secret'))

    try {
      if (secret) {
        try {
          await endpoints.updateBySecret(String(secret), { url })

          return { action: 'updated' }
        } catch (error) {
          // 404: no endpoint in the project has this secret; create one below.
          if (!(error instanceof ArkycApiError && error.status === 404)) throw error
        }
      }

      const created = await endpoints.create({ url, events: WEBHOOK_EVENTS })

      return { action: 'created', secret: created.secret }
    } catch (error) {
      throw this.providerException(error, 'syncWebhookEndpoint')
    }
  }

  verifyWebhookSignature(input: KycWebhookSignatureInput): void {
    const secret = config('kyc.providers.arkyc.webhook_secret', config('kyc.webhook_secret'))

    if (!secret) {
      throw new KycProviderException('Arkyc webhook secret is not configured', {
        provider: this.name,
        operation: 'verifyWebhookSignature',
        status: 500,
      })
    }

    const signature = this.header(input.headers, WebhookSigner.SIGNATURE_HEADER)
    const timestamp = this.header(input.headers, WebhookSigner.TIMESTAMP_HEADER)

    // A rejected delivery answers 400, as Arkyc documents: it is the sender's fault,
    // not an outage on our side. https://arkyc.toneflix.net/docs/webhooks
    if (!signature || !timestamp) {
      this.rejectWebhook(input, 'Arkyc webhook signature headers are missing')
    }

    const at = Number(timestamp)
    const skew = Math.floor(Date.now() / 1000) - at

    if (!Number.isFinite(at) || Math.abs(skew) > WebhookSigner.DEFAULT_TOLERANCE_SEC) {
      this.rejectWebhook(
        input,
        `Arkyc webhook timestamp is outside the ${WebhookSigner.DEFAULT_TOLERANCE_SEC}s window (skew ${skew}s)`,
      )
    }

    // Verified over the exact bytes Arkyc signed.
    const verified = WebhookSigner.verify({
      payload: input.rawBody.toString('utf8'),
      secret: String(secret),
      signature,
      timestamp: at,
    })

    if (verified) return

    // A match on the re-serialized payload means the body changed in transit.
    const reserialized = WebhookSigner.verify({
      payload: JSON.stringify(input.payload),
      secret: String(secret),
      signature,
      timestamp: at,
    })

    this.rejectWebhook(
      input,
      reserialized
        ? 'Invalid Arkyc webhook signature: the body was altered before it reached the handler'
        : 'Invalid Arkyc webhook signature: it does not match ARKYC_WEBHOOK_SECRET',
    )
  }

  /** Log and refuse a delivery with a 400, as Arkyc documents for a rejected webhook. */
  private rejectWebhook(input: KycWebhookSignatureInput, message: string): never {
    Logger.warn(
      `${message} (event ${input.payload?.event ?? 'unknown'}, session ${input.payload?.session_id ?? 'unknown'})`,
      false,
      true,
    )

    throw new KycProviderException(message, {
      provider: this.name,
      operation: 'verifyWebhookSignature',
      status: 400,
    })
  }

  protected parseWebhookPayload(payload: Record<string, any>): KycWebhookEvent {
    const event = payload as WebhookEvent

    return {
      providerSessionId: String(event.session_id ?? ''),
      event: event.event ?? null,
      status: STATUS_MAP[event.status] ?? 'failed',
      reason: this.reasonMessage(event.decision_reason),
      userReference: event.user_reference ?? null,
      assets: event.assets ?? null,
      payload: { ...event, reason: this.reasonMessage(event.decision_reason) },
    }
  }

  private assertConfigured(operation: string): void {
    if (!this.secretKey()) {
      throw new KycProviderException('Arkyc secret key must be configured', {
        provider: this.name,
        operation,
        status: 500,
      })
    }
  }

  private workflowId(step: CreateKycSessionInput['step']): string | null {
    const id = config(
      `kyc.providers.arkyc.workflows.${step}`,
      config('kyc.providers.arkyc.workflow_id'),
    )

    return typeof id === 'string' && id.trim() ? id.trim() : null
  }

  /**
   * The session's canonical status. `final_decision` is Arkyc's decision of record
   * (null while a review is pending); fall back to the lifecycle `status` otherwise.
   * `auto_decision` is informational only and never decides.
   * https://arkyc.toneflix.net/docs/lifecycle
   */
  private sessionStatus(session: VerificationSession): KycVerificationStatus {
    if (session.final_decision === 'approved') return 'approved'

    if (session.final_decision === 'rejected') return 'declined'

    return STATUS_MAP[session.status] ?? 'failed'
  }

  private sessionPii(session: VerificationSession): KycSessionPii {
    const identity = session.extracted?.identity
    const address = session.extracted?.address

    return {
      firstName: identity?.first_name ?? null,
      lastName: identity?.last_name ?? null,
      fullName: identity?.full_name ?? (session as { name?: string | null }).name ?? null,
      dateOfBirth: identity?.date_of_birth ?? null,
      documentNumber: identity?.document_number ?? null,
      nationality: identity?.nationality ?? null,
      address: address
        ? {
            line1: address.line1 ?? null,
            line2: address.line2 ?? null,
            city: address.city ?? null,
            state: address.region ?? null,
            postalCode: address.postal_code ?? null,
            country: address.country ?? null,
          }
        : null,
    }
  }

  private sessionMetadata(session: VerificationSession) {
    return {
      providerStatus: session.status,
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

  private reasonMessage(reason: DecisionReason | null | undefined): string | null {
    if (!reason || reason === 'AUTO_APPROVED' || reason === 'MANUAL_APPROVAL') return null

    return REASON_MESSAGES[reason] ?? 'We could not verify your identity. Please try again.'
  }

  private header(headers: KycWebhookSignatureInput['headers'], name: string) {
    const value = headers[name.toLowerCase()] ?? headers[name]

    return Array.isArray(value) ? value[0] : value
  }

  private secretKey(): string {
    return String(config('kyc.providers.arkyc.secret_key', '') ?? '')
  }

  private client() {
    return new Arkyc({
      secretKey: this.secretKey(),
    })
  }

  private providerException(error: unknown, operation: string): KycProviderException {
    if (error instanceof KycProviderException) return error

    if (error instanceof ArkycApiError) {
      // Branch on Arkyc's stable error keys, never the message.
      // https://arkyc.toneflix.net/docs/errors
      if (error.error === 'session_expired')
        return KycProviderException.sessionExpired(this.name, operation, error)

      if (
        (error.error && CONFIG_ERRORS.includes(error.error)) ||
        [401, 403].includes(error.status)
      ) {
        return new KycProviderException(
          'Identity verification is temporarily unavailable. Please contact support.',
          { provider: this.name, operation, status: 502, code: error.error, cause: error },
        )
      }

      return new KycProviderException(error.message, {
        provider: this.name,
        operation,
        status: error.status >= 500 ? 502 : error.status,
        code: error.error,
        cause: error,
      })
    }

    return new KycProviderException(
      operation === 'createSession'
        ? 'Unable to create Arkyc verification session'
        : 'Unable to fetch Arkyc session decision',
      { provider: this.name, operation, cause: error instanceof Error ? error : undefined },
    )
  }
}
