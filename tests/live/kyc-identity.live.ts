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
 *   1. (you) complete the ID + liveness capture on the printed link;
 *   2. (you, if asked) approve the session in the Arkyc dashboard when it lands
 *      in manual review;
 *   3. (automatic) the decision reconciles and grants Tier 1.
 *
 * By default the decision reconciles by polling Arkyc. With KYC_LIVE_WEBHOOKS=1
 * polling is off and every change must arrive as a signed webhook: run
 * `pnpm dev -t` and point the Arkyc project's webhook endpoint at
 * `<tunnel>/api/webhooks/kyc` (same database, same ARKYC_WEBHOOK_SECRET).
 *
 * Opt-in steps:
 *   KYC_LIVE_ADDRESS=1  after Tier 1, verify an address too (you, on a second link) → Tier 2.
 *   KYC_LIVE_ADDRESS_ONLY=1  skip identity: the test user starts at Tier 1 and goes
 *                       straight to the address link.
 *   KYC_LIVE_REFRESH=1  check that a refreshed session cancels the one it replaces
 *                       (off by default: it leaves a cancelled session in the dashboard).
 */

const VERIFY_PAGE = 'https://arkyc.toneflix.net/verify'
const DASHBOARD = 'https://app.arkyc.toneflix.net'
const POLL_MS = 5_000
const WEBHOOKS = Boolean(process.env.KYC_LIVE_WEBHOOKS)
const ADDRESS_ONLY = Boolean(process.env.KYC_LIVE_ADDRESS_ONLY)
const ADDRESS = ADDRESS_ONLY || Boolean(process.env.KYC_LIVE_ADDRESS)
const REFRESH = Boolean(process.env.KYC_LIVE_REFRESH)

type Step = 'identity' | 'address'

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

function openSession(step: Step = 'identity', refresh = false) {
  return apiRequest(app).post('/api/me/kyc/sessions').auth(token).send({ step, refresh })
}

/** Open a session for `step` and print its link for you to complete. */
async function startStep(step: Step, task: string) {
  const open = await openSession(step)

  expect([200, 201], open.text).toContain(open.status)
  const { sessionId, sessionToken } = open.body.data as { sessionId: string; sessionToken: string }

  say(
    '━━ ACTION NEEDED ━━',
    `Session ${sessionId} (${step}) expires 15 minutes after it was created.`,
    `Open this link and ${task}:`,
    '',
    `  ${VERIFY_PAGE}?token=${encodeURIComponent(sessionToken)}&country=NG`,
    '',
    'The link is single-use: open it in one browser only.',
    WEBHOOKS
      ? 'Webhook mode: polling is off; status changes must arrive through the dev-server tunnel.'
      : 'Polling mode: status changes are read from Arkyc directly.',
  )

  return sessionId
}

/**
 * Follow a step's session until it's approved (announcing manual review on the
 * way), failing on any other outcome, or with a diagnosis when, in webhook mode,
 * Arkyc never delivered anything for it.
 */
async function awaitApproval(step: Step, sessionId: string) {
  let last = ''
  let reviewAnnounced = false

  for (;;) {
    const res = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(res.status, res.text).toBe(200)
    const view = res.body.data.steps?.[step] as { status: string; reason?: string | null }

    const row = await KycVerification.query().where({ providerSessionId: sessionId }).first()
    const source = WEBHOOKS
      ? `webhook: ${row?.metadata?.webhookEvent ?? 'none yet'}`
      : `arkyc: ${row?.metadata?.providerStatus ?? 'pending'}`
    const label = `${step} ${view.status} (${source})`

    if (label !== last) {
      console.log(`  [${new Date().toLocaleTimeString()}] ${label}`)
      last = label
    }

    if (view.status === 'in_review' && !reviewAnnounced) {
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

    if (view.status === 'approved') break

    if (['declined', 'expired', 'abandoned', 'failed'].includes(view.status)) {
      throw new Error(
        `Verification ended as "${view.status}"` +
          (view.reason ? `: ${view.reason.replace(/\.+$/, '')}` : '') +
          '. Run `pnpm test:id` again for a fresh session.',
      )
    }

    await wait(POLL_MS)
  }

  if (WEBHOOKS) {
    // The verdict must have come in over the wire, signed, not from a poll.
    const row = await KycVerification.query().where({ providerSessionId: sessionId }).firstOrFail()

    expect(row.metadata?.receivedAt, 'no webhook was received for this session').toBeTruthy()
    expect(row.metadata?.webhookStatus).toBe('approved')
    expect(row.metadata?.decisionPolledAt, 'the session was polled, not webhook-driven').toBeFalsy()
  }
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

    // Address-only runs start from a verified identity (Tier 1) instead of capturing one.
    if (ADDRESS_ONLY) {
      await profile
        .kyc()
        .make()
        .fill({
          tier: 1,
          status: 'verified',
          ninStatus: 'verified',
          verifiedAt: new Date().toISOString(),
        } as never)
        .save()
    }
  })

  afterAll(async () => {
    if (!user) return
    await KycProfile.query().where({ ownerType: 'ClientProfile', ownerId: profile.id }).delete()
    await KycVerification.query().where({ userId: user.id }).delete()
    await ClientProfile.query().where({ id: profile.id }).delete()
    await User.query().where({ id: user.id }).delete()
  })

  it.runIf(REFRESH)(
    'cancels the replaced session at Arkyc when a session is refreshed',
    async () => {
      const first = await openSession()

      expect(first.status, first.text).toBe(201)
      expect(first.body.data).toMatchObject({ provider: 'arkyc', step: 'identity' })
      expect(first.body.data.sessionToken).toBeTruthy()

      const refreshed = await openSession('identity', true)

      expect(refreshed.status, refreshed.text).toBe(201)
      expect(refreshed.body.data.sessionId).not.toBe(first.body.data.sessionId)

      const replaced = await arkyc().sessions.retrieve(first.body.data.sessionId)

      expect(replaced.status).toBe('cancelled')
    },
  )

  it.skipIf(ADDRESS_ONLY)(
    'verifies a real person through capture, optional manual review, and Tier 1',
    async () => {
      // Address needs Tier 1 first: Itta refuses to open it before.
      if (ADDRESS) expect((await openSession('address')).status).toBe(422)

      const sessionId = await startStep(
        'identity',
        'complete the ID + liveness capture (on desktop it shows a QR for your phone)',
      )

      await awaitApproval('identity', sessionId)

      const me = await apiRequest(app).get('/api/me/kyc').auth(token)

      expect(me.body.data).toMatchObject({ tier: 1, status: 'verified', provider: 'arkyc' })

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
    },
  )

  it.runIf(ADDRESS)('verifies an address on top of identity, and Tier 2', async () => {
    const sessionId = await startStep('address', 'enter an address and complete the address check')

    await awaitApproval('address', sessionId)

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data).toMatchObject({ tier: 2, status: 'verified' })

    const kyc = await KycProfile.query()
      .where({ ownerType: 'ClientProfile', ownerId: profile.id })
      .firstOrFail()

    say(
      '━━ VERIFIED ━━',
      'Tier 2 granted.',
      kyc.addressLine1 || kyc.city
        ? `Address captured (${[kyc.city, kyc.state].filter(Boolean).join(', ') || 'street only'}).`
        : 'No address returned. The Arkyc project may not hold the PII entitlement.',
    )
  })
})
