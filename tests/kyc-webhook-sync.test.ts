import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { Hook } from '@arkstack/foundry'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { syncKycWebhook } from 'src/app/support/kyc'

const TUNNEL = 'https://abc123.ngrok-free.app'
const ENDPOINT = {
  id: 'we_1',
  project_id: 'prj_1',
  url: `${TUNNEL}/api/webhooks/kyc`,
  events: ['verification.approved'],
  status: 'active',
  created_at: new Date().toISOString(),
}

let overrides: Record<string, unknown> = {}

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** The [url, init] of the fetch mock's nth call. */
const call = (fetchMock: ReturnType<typeof vi.fn>, n = 0) =>
  fetchMock.mock.calls[n] as [string, RequestInit]

describe('KYC webhook sync (server:start → tunneled)', () => {
  const fetchMock = vi.fn()

  // Boot the app once so the `config` global the provider reads is installed.
  beforeAll(async () => {
    await apiRequest(app).get('/api/me/kyc')
  })

  beforeEach(() => {
    overrides = {
      'kyc.provider': 'arkyc',
      'kyc.providers.arkyc.webhook_sync': true,
      'kyc.providers.arkyc.secret_key': 'sk_test_itta',
      'kyc.providers.arkyc.api_url': 'https://arkyc.test',
      'kyc.providers.arkyc.webhook_secret': 'whsec_existing',
    }
    const realConfig = config as unknown as (key: string, fallback?: unknown) => unknown

    vi.stubGlobal('config', (key: string, fallback?: unknown) =>
      key in overrides ? overrides[key] : realConfig(key, fallback),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    fetchMock.mockReset()
  })

  it('repoints the endpoint found by its signing secret (no id kept)', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { status: 'success', data: ENDPOINT }))

    expect(await syncKycWebhook(TUNNEL)).toEqual({ action: 'updated' })

    const [url, init] = call(fetchMock)

    expect(url).toBe('https://arkyc.test/api/v1/webhooks')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({
      secret: 'whsec_existing',
      url: `${TUNNEL}/api/webhooks/kyc`,
    })
  })

  it('creates an endpoint (all KYC events) when no endpoint has the secret', async () => {
    fetchMock
      .mockResolvedValueOnce(respond(404, { status: 'error', message: 'No webhook endpoint …' }))
      .mockResolvedValueOnce(
        respond(201, { status: 'success', data: ENDPOINT, secret: 'whsec_new' }),
      )

    expect(await syncKycWebhook(TUNNEL)).toEqual({ action: 'created', secret: 'whsec_new' })

    const [url, init] = call(fetchMock, 1)

    expect(url).toBe('https://arkyc.test/api/v1/webhooks')
    expect(init.method).toBe('POST')
    const body = JSON.parse(String(init.body))

    expect(body.url).toBe(`${TUNNEL}/api/webhooks/kyc`)
    expect(body.events).toEqual(
      expect.arrayContaining(['verification.approved', 'verification.rejected']),
    )
    // The new secret is surfaced once, so it can be saved.
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).toContain(
      'ARKYC_WEBHOOK_SECRET=whsec_new',
    )
  })

  it('creates straight away when no secret is configured yet', async () => {
    overrides['kyc.providers.arkyc.webhook_secret'] = undefined
    overrides['kyc.webhook_secret'] = undefined
    fetchMock.mockResolvedValueOnce(
      respond(201, { status: 'success', data: ENDPOINT, secret: 'whsec_first' }),
    )

    expect(await syncKycWebhook(`${TUNNEL}/`)).toEqual({ action: 'created', secret: 'whsec_first' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(call(fetchMock)[1].body)).url).toBe(`${TUNNEL}/api/webhooks/kyc`)
  })

  it('does nothing unless ARKYC_WEBHOOK_SYNC is enabled', async () => {
    overrides['kyc.providers.arkyc.webhook_sync'] = false

    expect(await syncKycWebhook(TUNNEL)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does nothing for the local demo provider (no managed endpoints)', async () => {
    overrides['kyc.provider'] = 'local'

    expect(await syncKycWebhook(TUNNEL)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('logs a failure instead of throwing (the server keeps running)', async () => {
    fetchMock.mockResolvedValueOnce(respond(500, { status: 'error', message: 'Arkyc is down' }))

    await expect(syncKycWebhook(TUNNEL)).resolves.toBeNull()
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).toContain(
      'Could not sync the KYC webhook endpoint',
    )
  })

  it('is wired to server:start → tunneled by the bootstrap', async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { status: 'success', data: ENDPOINT }))

    await Hook.emit('server:start', 'tunneled', {
      host: '0.0.0.0',
      port: 3000,
      scheme: 'http',
      secure: false,
      url: 'http://localhost:3000',
      tunnelUrl: TUNNEL,
    })

    expect(JSON.parse(String(call(fetchMock)[1].body)).url).toBe(`${TUNNEL}/api/webhooks/kyc`)
  })
})
