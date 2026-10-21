import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { Arkyc } from '@arkyc/sdk'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { KycVerification } from 'src/app/models/KycVerification'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

/**
 * LIVE identity verification against Arkyc (`pnpm test:id`). Uses the real keys in
 * `.env` and drives Itta's own endpoints end to end:
 *
 *   1. (automatic) a refreshed session cancels the one it replaces at Arkyc;
 *   2. (you) complete the ID + liveness capture on the printed link;
 *   3. (you, if asked) approve the session in the Arkyc dashboard when it lands
 *      in manual review;
 *   4. (automatic) the decision reconciles and grants Tier 1.
 *
 * By default the decision reconciles by polling Arkyc. With KYC_LIVE_WEBHOOKS=1
 * polling is off and every change must arrive as a signed webhook: run
 * `pnpm dev -t` and point the Arkyc project's webhook endpoint at
 * `<tunnel>/api/webhooks/kyc` (same database, same ARKYC_WEBHOOK_SECRET).
 */

const VERIFY_PAGE = 'https://arkyc.toneflix.net/verify'
const DASHBOARD = 'https://app.arkyc.toneflix.net'
const POLL_MS = 5_000
const WEBHOOKS = Boolean(process.env.KYC_LIVE_WEBHOOKS)

const say = (...lines: string[]) => console.log(['', ...lines.map((l) => `  ${l}`), ''].join('\n'))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let user: User
let profile: ClientProfile
let token: string

function arkyc() {
  return new Arkyc({
    secretKey: config('kyc.providers.arkyc.secret_key'),
    baseUrl: config('kyc.providers.arkyc.api_url'),
  })
}

function openSession(refresh = false) {
  return apiRequest(app)
    .post('/api/me/kyc/sessions')
    .auth(token)
    .send({ step: 'identity', refresh })
}

describe('LIVE Arkyc identity verification', () => {
  beforeAll(async () => {
    // Boot the app (installs the `config` global), then fail fast without real keys.
    await apiRequest(app).get('/api/me/kyc')
    if (!config('kyc.providers.arkyc.secret_key')) {
      throw new Error('ARKYC_SECRET_KEY is not set in .env, so the live test cannot reach Arkyc.')
    }

    user = await new User()
      .fill({
        firstName: 'Live',
        lastName: 'Kyc',
        email: `live-kyc-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()
    profile = await new ClientProfile().fill({ userId: user.id }).save()
    token = (await auth.create(user)).token
  })

  afterAll(async () => {
    if (!user) return
    await KycProfile.query().where({ ownerType: 'ClientProfile', ownerId: profile.id }).delete()
    await KycVerification.query().where({ userId: user.id }).delete()
    await ClientProfile.query().where({ id: profile.id }).delete()
    await User.query().where({ id: user.id }).delete()
  })

  it('cancels the replaced session at Arkyc when a session is refreshed', async () => {
    const first = await openSession()
    expect(first.status, first.text).toBe(201)
    expect(first.body.data).toMatchObject({ provider: 'arkyc', step: 'identity' })
    expect(first.body.data.sessionToken).toBeTruthy()

    const refreshed = await openSession(true)
    expect(refreshed.status, refreshed.text).toBe(201)
    expect(refreshed.body.data.sessionId).not.toBe(first.body.data.sessionId)

    const replaced = await arkyc().sessions.retrieve(first.body.data.sessionId)
    expect(replaced.status).toBe('cancelled')
  })

  it('verifies a real person through capture, optional manual review, and Tier 1', async () => {
    const open = await openSession()
    expect([200, 201], open.text).toContain(open.status)
    const { sessionId, sessionToken } = open.body.data as {
      sessionId: string
      sessionToken: string
    }

    say(
      '━━ ACTION NEEDED ━━',
      `Session ${sessionId} expires 15 minutes after it was created.`,
      'Open this link and complete the ID + liveness capture (on desktop it shows a QR for your phone):',
      '',
      `  ${VERIFY_PAGE}?token=${encodeURIComponent(sessionToken)}`,
      '',
      'The link is single-use: open it in one browser only.',
      WEBHOOKS
        ? 'Webhook mode: polling is off; status changes must arrive through the dev-server tunnel.'
        : 'Polling mode: status changes are read from Arkyc directly.',
    )

    let last = ''
    let reviewAnnounced = false
    for (;;) {
      const res = await apiRequest(app).get('/api/me/kyc').auth(token)
      expect(res.status, res.text).toBe(200)
      const step = res.body.data.steps?.identity as { status: string; reason?: string | null }

      const row = await KycVerification.query().where({ providerSessionId: sessionId }).first()
      const source = WEBHOOKS
        ? `webhook: ${row?.metadata?.webhookEvent ?? 'none yet'}`
        : `arkyc: ${row?.metadata?.providerStatus ?? 'pending'}`
      const label = `${step.status} (${source})`
      if (label !== last) {
        console.log(`  [${new Date().toLocaleTimeString()}] ${label}`)
        last = label
      }

      if (step.status === 'in_review' && !reviewAnnounced) {
        reviewAnnounced = true
        say(
          '━━ MANUAL REVIEW ━━',
          `Arkyc held session ${sessionId} for review.`,
          `Approve it in the dashboard (${DASHBOARD}); this test keeps waiting.`,
        )
      }

      // With polling off, an expiry we were never told about means Arkyc isn't
      // delivering webhooks here. Ask Arkyc directly and fail with a diagnosis
      // instead of waiting out the whole test timeout.
      const expiresAt = Date.parse(String(row?.metadata?.expiresAt ?? ''))
      if (WEBHOOKS && !row?.metadata?.receivedAt && Date.now() > expiresAt + 60_000) {
        const remote = await arkyc().sessions.retrieve(sessionId)
        throw new Error(
          `No webhook was received for session ${sessionId}, and Arkyc reports it as ` +
            `"${remote.status}". If the link was never opened, the session simply expired ` +
            '(run `pnpm test:id` again). If it was opened, Arkyc is not delivering to this ' +
            "endpoint: check the worker, the project's webhook endpoint URL, its subscribed " +
            'events, and the deliveries log in the dashboard.',
        )
      }

      if (step.status === 'approved') break
      if (['declined', 'expired', 'abandoned', 'failed'].includes(step.status)) {
        throw new Error(
          `Verification ended as "${step.status}"` +
            (step.reason ? `: ${step.reason.replace(/\.+$/, '')}` : '') +
            '. Run `pnpm test:id` again for a fresh session.',
        )
      }

      await wait(POLL_MS)
    }

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)
    expect(me.body.data).toMatchObject({ tier: 1, status: 'verified', provider: 'arkyc' })

    if (WEBHOOKS) {
      // The verdict must have come in over the wire, signed, not from a poll.
      const row = await KycVerification.query()
        .where({ providerSessionId: sessionId })
        .firstOrFail()
      expect(row.metadata?.receivedAt, 'no webhook was received for this session').toBeTruthy()
      expect(row.metadata?.webhookStatus).toBe('approved')
      expect(
        row.metadata?.decisionPolledAt,
        'the session was polled, not webhook-driven',
      ).toBeFalsy()
    }

    // PII only arrives when the project holds Arkyc's PII entitlement, so report it
    // rather than assert it.
    const kyc = await KycProfile.query()
      .where({ ownerType: 'ClientProfile', ownerId: profile.id })
      .first()
    say(
      '━━ VERIFIED ━━',
      'Tier 1 granted.',
      kyc?.legalName
        ? `Extracted identity captured (legal name: ${kyc.legalName}).`
        : 'No extracted identity returned. The Arkyc project may not hold the PII entitlement.',
    )
  })
})
