import { RequestException } from '@arkstack/common'
import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Paystack gateway. Amounts cross the wire in the currency's subunit (kobo for
 * NGN), so callers pass `amountSubunit`. We persist only provider references and
 * tokens — never raw card details.
 *
 * The secret key is read at call time so tests can set it on `process.env`.
 */
const BASE_URL = 'https://api.paystack.co'

function secretKey (): string {
    const key = process.env.PAYSTACK_SECRET_KEY
    if (!key) throw new RequestException('Payments are not configured', 503)

    return key
}

interface PaystackEnvelope<T> {
    status: boolean
    message?: string
    data?: T
}

async function call<T> (path: string, init: RequestInit): Promise<T> {
    const response = await fetch(`${BASE_URL}${path}`, {
        ...init,
        headers: {
            Authorization: `Bearer ${secretKey()}`,
            'Content-Type': 'application/json',
            ...init.headers,
        },
    })

    const body = await response.json() as PaystackEnvelope<T>
    if (!response.ok || !body.status || !body.data) {
        throw new RequestException(body.message ?? 'Payment provider error', 502)
    }

    return body.data
}

export interface InitializeInput {
    email: string
    amountSubunit: number
    reference: string
    currency?: string
    metadata?: Record<string, unknown>
    callbackUrl?: string
}

export interface InitializeResult {
    authorizationUrl: string
    accessCode: string
    reference: string
}

/** Initialize a transaction; returns the hosted authorization URL to redirect to. */
export async function initializeTransaction (input: InitializeInput): Promise<InitializeResult> {
    const data = await call<{ authorization_url: string, access_code: string, reference: string }>(
        '/transaction/initialize',
        {
            method: 'POST',
            body: JSON.stringify({
                email: input.email,
                amount: input.amountSubunit,
                reference: input.reference,
                currency: input.currency ?? 'NGN',
                metadata: input.metadata,
                callback_url: input.callbackUrl,
            }),
        },
    )

    return { authorizationUrl: data.authorization_url, accessCode: data.access_code, reference: data.reference }
}

export interface VerifyResult {
    status: string
    reference: string
    amountSubunit: number
    currency: string
    raw: Record<string, unknown>
}

/** Verify a transaction directly with Paystack (authoritative source of truth). */
export async function verifyTransaction (reference: string): Promise<VerifyResult> {
    const data = await call<{ status: string, reference: string, amount: number, currency: string }>(
        `/transaction/verify/${encodeURIComponent(reference)}`,
        { method: 'GET' },
    )

    return {
        status: data.status,
        reference: data.reference,
        amountSubunit: data.amount,
        currency: data.currency,
        raw: data as unknown as Record<string, unknown>,
    }
}

export interface RefundResult {
    status: string
    refundReference: string | null
    amountSubunit: number | null
    raw: Record<string, unknown>
}

/**
 * Refund a settled transaction. Omit `amountSubunit` for a full refund; pass it
 * for a partial one. Paystack processes refunds asynchronously, so the returned
 * `status` is typically `pending`/`processing` and is finalised by the
 * `refund.processed`/`refund.failed` webhook.
 */
export async function refundTransaction (reference: string, amountSubunit?: number): Promise<RefundResult> {
    const data = await call<{ status?: string, id?: number, amount?: number }>(
        '/refund',
        {
            method: 'POST',
            body: JSON.stringify({
                transaction: reference,
                ...(amountSubunit != null ? { amount: amountSubunit } : {}),
            }),
        },
    )

    return {
        status: String(data.status ?? 'pending'),
        refundReference: data.id != null ? String(data.id) : null,
        amountSubunit: data.amount ?? null,
        raw: data as unknown as Record<string, unknown>,
    }
}

/**
 * Verify a webhook came from Paystack: the `x-paystack-signature` header is an
 * HMAC-SHA512 of the raw request body keyed by the secret key. Compared in
 * constant time.
 */
export function verifyWebhookSignature (rawBody: string, signature: string | undefined): boolean {
    if (!signature || !process.env.PAYSTACK_SECRET_KEY) return false

    const expected = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(rawBody).digest('hex')
    const a = Buffer.from(expected)
    const b = Buffer.from(signature)

    return a.length === b.length && timingSafeEqual(a, b)
}
