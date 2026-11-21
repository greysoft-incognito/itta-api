import { createHmac, timingSafeEqual } from 'node:crypto'

import PaystackModule from 'paystack-sdk'
import { RequestException, interopDefault } from '@arkstack/common'

/**
 * Paystack gateway, backed by the `paystack-sdk` package. Amounts cross the wire
 * in the currency's subunit (kobo for NGN), so callers pass `amountSubunit`. We
 * persist only provider references and reusable authorization codes — never raw
 * card details.
 *
 * The secret key is read at call time (and the client memoised per key) so tests
 * can set it on `process.env` before a call.
 */
function secretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY

  if (!key) throw new RequestException('Payments are not configured', 503)

  return key
}

/**
 * `paystack-sdk` is CommonJS with `exports.default = Paystack`. Under native
 * Node ESM (the production build) a default import yields the whole
 * `module.exports` object, so the class sits on `.default` ("Paystack is not a
 * constructor"); tsx/vitest unwrap it for us. `interopDefault` accepts both.
 */
const Paystack = interopDefault(PaystackModule)

let cached: { key: string; client: PaystackModule } | null = null

/**
 * Test seam: a stand-in Paystack client injected on this global is used instead
 * of a live one. The HTTP app loads controllers in a module graph the test runner
 * can't mock into, so a process-global (shared across graphs) is the reliable way
 * to stub the gateway. No effect in production, where the global is never set.
 */
const CLIENT_OVERRIDE = Symbol.for('itta.test.paystackClient')

function client(): PaystackModule {
  const override = (globalThis as Record<symbol, unknown>)[CLIENT_OVERRIDE]

  if (override) return override as PaystackModule

  const key = secretKey()

  if (cached?.key !== key) cached = { key, client: new Paystack(key) }

  return cached.client
}

/** Whether a test stub client is currently injected (used to bypass caches). */
function hasOverride(): boolean {
  return Boolean((globalThis as Record<symbol, unknown>)[CLIENT_OVERRIDE])
}

/**
 * Run an SDK call and normalise its outcome to the data payload. The SDK rejects
 * on any non-2xx Paystack response with the parsed body on `error.body`, so we
 * catch that here and surface Paystack's own error message with a 502. A
 * resolved `BadRequest` envelope (`status: false`) is handled the same way.
 */
async function execute<T>(call: () => Promise<unknown>): Promise<T> {
  let response: unknown

  try {
    response = await call()
  } catch (error) {
    const failure = error as {
      body?: { message?: string } | null
      response?: { data?: { message?: string } }
      message?: string
    }

    throw new RequestException(
      failure.body?.message ??
        failure.response?.data?.message ??
        failure.message ??
        'Payment provider error',
      502,
    )
  }

  const envelope = response as { status?: boolean; message?: string; data?: T } | null

  if (!envelope?.status || envelope.data == null) {
    throw new RequestException(envelope?.message ?? 'Payment provider error', 502)
  }

  return envelope.data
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
export async function initializeTransaction(input: InitializeInput): Promise<InitializeResult> {
  const data = await execute<{ authorization_url: string; access_code: string; reference: string }>(
    () =>
      client().transaction.initialize({
        email: input.email,
        amount: String(input.amountSubunit),
        reference: input.reference,
        currency: input.currency ?? 'NGN',
        metadata: input.metadata,
        callback_url: input.callbackUrl,
      }),
  )

  return {
    authorizationUrl: data.authorization_url,
    accessCode: data.access_code,
    reference: data.reference,
  }
}

export interface VerifyResult {
  status: string
  reference: string
  amountSubunit: number
  currency: string
  authorizationCode: string | null
  customerEmail: string | null
  raw: Record<string, unknown>
}

interface VerifyData {
  status: string
  reference: string
  amount: number
  currency: string
  authorization?: { authorization_code?: string; reusable?: boolean } | null
  customer?: { email?: string } | null
}

function toVerifyResult(data: VerifyData): VerifyResult {
  return {
    status: data.status,
    reference: data.reference,
    amountSubunit: data.amount,
    currency: data.currency,
    authorizationCode: data.authorization?.authorization_code ?? null,
    customerEmail: data.customer?.email ?? null,
    raw: data as unknown as Record<string, unknown>,
  }
}

/** Verify a transaction directly with Paystack (authoritative source of truth). */
export async function verifyTransaction(reference: string): Promise<VerifyResult> {
  const data = await execute<VerifyData>(() => client().transaction.verify(reference))

  return toVerifyResult(data)
}

export interface ChargeAuthorizationInput {
  email: string
  amountSubunit: number
  authorizationCode: string
  reference: string
  currency?: string
  metadata?: Record<string, unknown>
}

/**
 * Charge a previously-stored authorization off-session (no redirect). Used by
 * the hybrid renewal path to bill an active subscription's saved card. Returns
 * the same shape as {@link verifyTransaction}; a `success` status means the
 * charge settled immediately.
 */
export async function chargeAuthorization(input: ChargeAuthorizationInput): Promise<VerifyResult> {
  const data = await execute<VerifyData>(() =>
    client().transaction.chargeAuthorization({
      email: input.email,
      amount: String(input.amountSubunit),
      authorization_code: input.authorizationCode,
      reference: input.reference,
      currency: input.currency ?? 'NGN',
      metadata: input.metadata,
    }),
  )

  return toVerifyResult(data)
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
export async function refundTransaction(
  reference: string,
  amountSubunit?: number,
): Promise<RefundResult> {
  const data = await execute<{ status?: string; id?: number; amount?: number }>(() =>
    client().refund.create({
      transaction: reference,
      ...(amountSubunit != null ? { amount: amountSubunit } : {}),
    }),
  )

  return {
    status: String(data.status ?? 'pending'),
    refundReference: data.id != null ? String(data.id) : null,
    amountSubunit: data.amount ?? null,
    raw: data as unknown as Record<string, unknown>,
  }
}

export interface TransferRecipientResult {
  recipientCode: string
  raw: Record<string, unknown>
}

/**
 * Create (or retrieve, on a duplicate account) a Paystack transfer recipient for
 * a NUBAN bank account. The returned `recipientCode` is stored and reused for
 * every payout to that account.
 */
export async function createTransferRecipient(input: {
  name: string
  accountNumber: string
  bankCode: string
  currency?: string
}): Promise<TransferRecipientResult> {
  const data = await execute<{ recipient_code?: string }>(() =>
    client().recipient.create({
      type: 'nuban',
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: input.currency ?? 'NGN',
    }),
  )

  return {
    recipientCode: String(data.recipient_code),
    raw: data as unknown as Record<string, unknown>,
  }
}

export interface TransferResult {
  transferCode: string | null
  status: string
  reference: string | null
  raw: Record<string, unknown>
}

/**
 * Initiate a transfer to a recipient from the Paystack balance. Paystack settles
 * transfers asynchronously, so the returned `status` is typically
 * `pending`/`otp`/`success` and is finalised by the
 * `transfer.success`/`transfer.failed`/`transfer.reversed` webhook.
 */
export async function initiateTransfer(input: {
  recipientCode: string
  amountSubunit: number
  reason?: string
  reference?: string
}): Promise<TransferResult> {
  const data = await execute<{ transfer_code?: string; status?: string; reference?: string }>(() =>
    client().transfer.initiate({
      source: 'balance',
      amount: input.amountSubunit,
      recipient: input.recipientCode,
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.reference ? { reference: input.reference } : {}),
    }),
  )

  return {
    transferCode: data.transfer_code != null ? String(data.transfer_code) : null,
    status: String(data.status ?? 'pending'),
    reference: data.reference != null ? String(data.reference) : null,
    raw: data as unknown as Record<string, unknown>,
  }
}

export interface BankInfo {
  name: string
  code: string
}

let banksCache: { at: number; banks: BankInfo[] } | null = null
const BANKS_TTL_MS = 24 * 60 * 60 * 1000

/**
 * The list of supported Nigerian banks (name + transfer code), proxied from
 * Paystack's `/bank` endpoint. One request returns the full list (no cursor
 * pagination needed). Cached in-memory for 24h (banks rarely change); the cache
 * is bypassed under the test stub. Results are de-duped by code and sorted by
 * name.
 *
 * An empty list is treated as a failed load (502) and never cached: Nigeria
 * always has banks, so empty means Paystack hiccuped, and caching it would leave
 * payout setup without banks for a day.
 */
export async function listBanks(): Promise<BankInfo[]> {
  if (!hasOverride() && banksCache && Date.now() - banksCache.at < BANKS_TTL_MS) {
    return banksCache.banks
  }

  let response: unknown

  try {
    response = await client().misc.banks({ country: 'nigeria' })
  } catch (error) {
    const e = error as { response?: { data?: { message?: string } }; message?: string }

    throw new RequestException(
      e.response?.data?.message ?? e.message ?? 'Could not load banks',
      502,
    )
  }

  const env = response as {
    status?: boolean
    message?: string
    data?: Array<{ name?: string; code?: string }>
  } | null

  if (!env?.status || !Array.isArray(env.data)) {
    throw new RequestException(env?.message ?? 'Could not load banks', 502)
  }

  const seen = new Set<string>()
  const banks = env.data
    .filter((b) => b.name && b.code)
    .map((b) => ({ name: String(b.name), code: String(b.code) }))
    .filter((b) => (seen.has(b.code) ? false : seen.add(b.code)))
    .sort((a, b) => a.name.localeCompare(b.name))

  if (!banks.length) {
    throw new RequestException('Could not load banks', 502)
  }

  if (!hasOverride()) banksCache = { at: Date.now(), banks }

  return banks
}

/**
 * Verify a webhook came from Paystack: the `x-paystack-signature` header is an
 * HMAC-SHA512 of the raw request body keyed by the secret key. Compared in
 * constant time. (Signature verification is not part of the SDK.)
 */
export function verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean {
  if (!signature || !process.env.PAYSTACK_SECRET_KEY) return false

  const expected = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)

  return a.length === b.length && timingSafeEqual(a, b)
}
