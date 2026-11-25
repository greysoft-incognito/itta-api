import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { ArkycKycProvider } from 'src/app/support/kyc/providers/ArkycKycProvider'
import { KycProviderException } from 'src/app/support/kyc'
import { WebhookSigner } from '@arkyc/sdk'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

const SECRET_KEY = 'sk_test_arkyc'
const WEBHOOK_SECRET = 'whsec_test_arkyc'

const OVERRIDES: Record<string, unknown> = {
  'kyc.providers.arkyc.secret_key': SECRET_KEY,
  'kyc.providers.arkyc.webhook_secret': WEBHOOK_SECRET,
  'kyc.providers.arkyc.workflows.identity': 'wf_identity',
}

/** An Arkyc v2 session as the Public API returns it. */
function session(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ses_1',
    project_id: 'prj_1',
    user_reference: 'user_1',
    status: 'pending',
    auto_decision: null,
    final_decision: null,
    decision_reason: null,
    risk_score: null,
    assigned_to: null,
    workflow_id: 'wf_identity',
    workflow: null,
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    completed_at: null,
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function signed(payload: Record<string, unknown>, at = Math.floor(Date.now() / 1000)) {
  const raw = JSON.stringify(payload)

  return {
    payload,
    rawBody: Buffer.from(raw),
    headers: {
      'x-arkyc-signature': WebhookSigner.sign(raw, WEBHOOK_SECRET, at),
      'x-arkyc-timestamp': String(at),
    },
  }
}

describe('Arkyc v2 provider', () => {
  const fetchMock = vi.fn()

  // Boot the app once so the `config` global the provider reads is installed.
  beforeAll(async () => {
    await apiRequest(app).get('/api/me/kyc')
  })

  beforeEach(() => {
    const realConfig = config as unknown as (key: string, fallback?: unknown) => unknown

    vi.stubGlobal('config', (key: string, fallback?: unknown) =>
      key in OVERRIDES ? OVERRIDES[key] : realConfig(key, fallback),
    )
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it('opens a session on the step workflow and returns its single-use client token', async () => {
    fetchMock.mockResolvedValueOnce(
      respond(201, { status: 'success', data: session(), client_token: 'ct_1' }),
    )

    const created = await new ArkycKycProvider().createSession({
      step: 'identity',
      callback: 'https://app.test/settings/kyc/identity',
      vendorData: 'user_1',
    })

    expect(created).toMatchObject({
      provider: 'arkyc',
      providerSessionId: 'ses_1',
      sessionToken: 'ct_1',
      status: 'not_started',
    })
    const [url, init] = fetchMock.mock.calls[0]

    expect(url).toBe('https://api.arkyc.toneflix.net/api/v1/sessions')
    expect(init.headers.authorization).toBe(`Bearer ${SECRET_KEY}`)
    expect(JSON.parse(init.body)).toMatchObject({
      user_reference: 'user_1',
      workflow_id: 'wf_identity',
    })
  })

  it('treats mid-flow statuses as in progress, not under review', async () => {
    for (const status of ['started', 'document_submitted', 'liveness_submitted', 'processing']) {
      fetchMock.mockResolvedValueOnce(
        respond(200, { status: 'success', data: session({ status }) }),
      )
      const decision = await new ArkycKycProvider().getSessionDecision('ses_1')

      expect(decision.status, status).toBe('in_progress')
    }
  })

  it("honours a reviewer's final decision and explains a rejection", async () => {
    fetchMock.mockResolvedValueOnce(
      respond(200, {
        status: 'success',
        data: session({ status: 'requires_review', final_decision: 'approved' }),
      }),
    )
    expect((await new ArkycKycProvider().getSessionDecision('ses_1')).status).toBe('approved')

    // final_decision is the decision of record; auto_decision never decides.
    fetchMock.mockResolvedValueOnce(
      respond(200, {
        status: 'success',
        data: session({
          status: 'rejected',
          auto_decision: 'approved',
          final_decision: 'rejected',
        }),
      }),
    )
    expect((await new ArkycKycProvider().getSessionDecision('ses_1')).status).toBe('declined')

    fetchMock.mockResolvedValueOnce(
      respond(200, {
        status: 'success',
        data: session({ status: 'rejected', decision_reason: 'FACE_MATCH_FAILED' }),
      }),
    )
    const rejected = await new ArkycKycProvider().getSessionDecision('ses_1')

    expect(rejected.status).toBe('declined')
    expect(rejected.reason).toMatch(/selfie did not match/i)
  })

  it('returns extracted PII with the decision, without storing it in the record', async () => {
    fetchMock.mockResolvedValueOnce(
      respond(200, {
        status: 'success',
        data: session({
          status: 'approved',
          extracted: {
            identity: {
              first_name: 'Ada',
              last_name: 'Obi',
              full_name: 'Ada Obi',
              date_of_birth: '1990-01-01',
              document_number: '12345678901',
              expiry_date: null,
              nationality: 'NG',
            },
          },
        }),
      }),
    )

    const decision = await new ArkycKycProvider().getSessionDecision('ses_1')

    expect(decision.pii).toMatchObject({ fullName: 'Ada Obi', documentNumber: '12345678901' })
    expect(decision.decision).not.toHaveProperty('extracted')
  })

  it('maps a session_expired error to the typed expiry exception', async () => {
    fetchMock.mockResolvedValueOnce(
      respond(401, { status: 'error', message: 'Session expired', error: 'session_expired' }),
    )

    await expect(new ArkycKycProvider().getSessionDecision('ses_1')).rejects.toMatchObject({
      code: 'session_expired',
    })
  })

  it('surfaces integration misconfiguration as a 502, not a user error', async () => {
    fetchMock.mockResolvedValueOnce(
      respond(422, { status: 'error', message: 'Unknown workflow', error: 'invalid_workflow' }),
    )

    const error = await new ArkycKycProvider()
      .createSession({ step: 'identity', callback: 'x', vendorData: 'user_1' })
      .catch((e) => e)

    expect(error).toBeInstanceOf(KycProviderException)
    expect(error.statusCode).toBe(502)
    expect(error.message).toMatch(/temporarily unavailable/i)
  })

  it('verifies and parses a signed webhook into the canonical lifecycle', () => {
    const event = new ArkycKycProvider().parseWebhook(
      signed({
        event: 'verification.rejected',
        session_id: 'ses_1',
        organization_id: 'org_1',
        project_id: 'prj_1',
        user_reference: 'user_1',
        status: 'rejected',
        checks: {},
        decision_reason: 'DOCUMENT_EXPIRED',
        assets: null,
        created_at: new Date().toISOString(),
      }),
    )

    expect(event).toMatchObject({
      providerSessionId: 'ses_1',
      event: 'verification.rejected',
      status: 'declined',
      userReference: 'user_1',
    })
    expect(event.reason).toMatch(/expired/i)
  })

  it('rejects a tampered or replayed webhook', () => {
    const provider = new ArkycKycProvider()
    const delivery = signed({ session_id: 'ses_1', status: 'approved' })

    const tampered = (() => {
      try {
        provider.parseWebhook({ ...delivery, rawBody: Buffer.from('{"session_id":"ses_1"}') })
      } catch (error) {
        return error as KycProviderException
      }
    })()

    expect(tampered).toBeInstanceOf(KycProviderException)
    // Arkyc documents 400 for a rejected delivery; never a 5xx that reads as our outage.
    expect(tampered?.statusCode).toBe(400)

    const stale = signed(
      { session_id: 'ses_1', status: 'approved' },
      Math.floor(Date.now() / 1000) - 3600,
    )

    expect(() => provider.parseWebhook(stale)).toThrow(KycProviderException)

    expect(() => provider.parseWebhook({ ...delivery, headers: {} })).toThrow(/headers are missing/)
  })

  it('says why a webhook was rejected', () => {
    const provider = new ArkycKycProvider()
    const reason = (input: Parameters<typeof provider.parseWebhook>[0]) => {
      try {
        provider.parseWebhook(input)
      } catch (error) {
        return (error as KycProviderException).message
      }
    }

    const delivery = signed({
      session_id: 'ses_1',
      event: 'verification.started',
      status: 'started',
    })
    const forged = {
      ...delivery,
      headers: { ...delivery.headers, 'x-arkyc-signature': 'f'.repeat(64) },
    }
    const reformatted = {
      ...delivery,
      rawBody: Buffer.from(JSON.stringify(delivery.payload, null, 2)),
    }
    const stale = signed({ session_id: 'ses_1' }, Math.floor(Date.now() / 1000) - 3600)

    expect(reason(forged)).toMatch(/does not match ARKYC_WEBHOOK_SECRET/)
    expect(reason(reformatted)).toMatch(/body was altered/)
    expect(reason(stale)).toMatch(/outside the 300s window \(skew 3600s\)/)
  })

  it('links a session to the organization dashboard when one is configured', () => {
    const provider = new ArkycKycProvider()

    try {
      OVERRIDES['kyc.providers.arkyc.dashboard_url'] = ''
      expect(provider.sessionUrl('ses_1')).toBeNull()

      OVERRIDES['kyc.providers.arkyc.dashboard_url'] = 'https://app.arkyc.test/o/itta/'
      expect(provider.sessionUrl('ses_1')).toBe('https://app.arkyc.test/o/itta/sessions/ses_1')
    } finally {
      delete OVERRIDES['kyc.providers.arkyc.dashboard_url']
    }
  })

  it('fetches a session’s images fresh, since their links expire', async () => {
    const provider = new ArkycKycProvider()

    fetchMock.mockResolvedValueOnce(
      respond(200, {
        data: session({
          assets: {
            selfie: 'https://arkyc.test/a/selfie?expires=1',
            document_front: 'https://arkyc.test/a/front?expires=1',
          },
        }),
      }),
    )

    expect(await provider.sessionAssets('ses_1')).toEqual({
      selfie: 'https://arkyc.test/a/selfie?expires=1',
      document_front: 'https://arkyc.test/a/front?expires=1',
    })

    // A provider failure shows no images rather than breaking the page.
    fetchMock.mockResolvedValueOnce(respond(500, { message: 'down' }))
    expect(await provider.sessionAssets('ses_1')).toEqual({})
  })
})
