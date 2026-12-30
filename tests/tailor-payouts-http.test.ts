import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'
import { createHmac, randomUUID } from 'node:crypto'

import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Setting } from 'src/app/models/Setting'
import { TailorPayout } from 'src/app/models/TailorPayout'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { grantEntitlement } from 'src/app/support/entitlements'
import { verifyKyc } from './helpers/kyc'

const SECRET = 'sk_test_tailor_payouts'
const userIds: string[] = []
const profileIds: string[] = []

async function tailor() {
  const model = await new User()
    .fill({
      firstName: 'Tai',
      lastName: 'Lor',
      email: `tp-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(model.id)
  const profile = await new TailorProfile().fill({ userId: model.id }).save()

  profileIds.push(profile.id)

  await verifyKyc(model.id)

  return { model, profile, token: (await auth.create(model)).token }
}

async function completedJob(providerProfileId: string, price: number, status = 'completed') {
  return new Job()
    .fill({
      title: 'Bespoke agbada',
      status,
      providerType: 'TailorProfile',
      providerId: providerProfileId,
      price,
      durationDays: 7,
      paidAt: new Date(),
    })
    .save()
}

/** Stub `transfer.initiate` to echo a `tpayout_`-prefixed reference so the payout
 * routes through the tailor webhook path and never collides with seller payouts. */
function stubTailorTransfer() {
  const stub = stubPaystack()

  stub.transfer.initiate.mockResolvedValue({
    status: true,
    data: { transfer_code: 'TRF_tailor', status: 'pending', reference: 'tpayout_ref_test' },
  })

  return stub
}

function signedTransferWebhook(reference: string, event = 'transfer.success') {
  const raw = JSON.stringify({
    event,
    data: { reference, transfer_code: 'TRF_tailor', status: 'success' },
  })
  const signature = createHmac('sha512', SECRET).update(raw).digest('hex')

  return { raw, signature }
}

describe('Tailor payouts HTTP', () => {
  beforeAll(() => {
    process.env.PAYSTACK_SECRET_KEY = SECRET
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    clearPaystack()
    await Setting.query().whereLike('key', 'payout_%').delete()
    for (const id of profileIds) await Job.query().where({ providerId: id }).delete()
    for (const id of userIds) {
      await TailorPayout.query().where({ tailorId: id }).delete()
      await Entitlement.query().where({ userId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
    profileIds.length = 0
  })

  it('accrues balance net of the Free plan’s 15% sew-job commission, runs a payout, and settles it via webhook', async () => {
    stubTailorTransfer()
    const { model, profile, token } = await tailor()

    await completedJob(profile.id, 100000) // completed → lifetime/available
    await completedJob(profile.id, 40000, 'active') // active → pending clearance

    // Available = 100000 − 15% = 85000; pending = 40000 − 15% = 34000.
    const balance = await apiRequest(app).get('/api/me/tailor/balance').auth(token)

    expect(balance.status, balance.text).toBe(200)
    expect(balance.body.data).toMatchObject({
      available: 85000,
      lifetime: 85000,
      pendingClearance: 34000,
    })

    // Cannot pay out before a payout account is set.
    const tooEarly = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(token)
      .send({ amount: 50000 })

    expect(tooEarly.status).toBe(422)

    // Set the payout account (creates the Paystack recipient).
    const account = await apiRequest(app)
      .post('/api/me/tailor/payout-account')
      .auth(token)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'Tai Lor' })

    expect([200, 201], account.text).toContain(account.status)
    expect(account.body.data.recipientSet).toBe(true)

    // Over-withdraw is rejected.
    const tooMuch = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(token)
      .send({ amount: 95000 })

    expect(tooMuch.status).toBe(422)

    // Request a valid payout → pending (transfer stub returns pending).
    const requested = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(token)
      .send({ amount: 50000 })

    expect(requested.status, requested.text).toBe(201)
    expect(requested.body.data).toMatchObject({ amount: 50000, status: 'pending' })
    const payoutId = requested.body.data.id

    // The pending payout reserves balance: available drops to 35000.
    const after = await apiRequest(app).get('/api/me/tailor/balance').auth(token)

    expect(after.body.data.available).toBe(35000)
    // Balance now carries the saved payout account for the UI.
    expect(after.body.data.payoutAccount).toMatchObject({
      recipientSet: true,
      accountName: 'Tai Lor',
    })

    // transfer.success webhook settles it.
    const hook = signedTransferWebhook('tpayout_ref_test')
    const wh = await apiRequest(app)
      .post('/api/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', hook.signature)
      .send(hook.raw)

    expect(wh.status).toBe(200)

    const settled = await TailorPayout.query().find(payoutId)

    expect(settled?.getAttribute('status')).toBe('paid')

    // It shows in the withdrawal history.
    const history = await apiRequest(app).get('/api/me/tailor/payouts').auth(token)

    expect(
      history.body.data.some(
        (p: { id: string; status: string }) => p.id === payoutId && p.status === 'paid',
      ),
    ).toBe(true)

    void model
  })

  it('charges the commission of the tailor’s plan', async () => {
    stubTailorTransfer()
    const { model, profile, token } = await tailor()

    await completedJob(profile.id, 100000)

    // Pro carries a 10% sew-job rate → the tailor nets 90000.
    await grantEntitlement(model.id, 'tailor_pro')

    const balance = await apiRequest(app).get('/api/me/tailor/balance').auth(token)

    expect(balance.body.data.lifetime).toBe(90000)
  })

  it('enforces the payout policy: minimum and processing fee', async () => {
    stubTailorTransfer()
    const { model, profile, token } = await tailor()

    await completedJob(profile.id, 100000) // available 85000 (15% Free-plan commission)
    await apiRequest(app)
      .post('/api/me/tailor/payout-account')
      .auth(token)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'Tai Lor' })

    // Policy ships in the balance payload.
    const bal = await apiRequest(app).get('/api/me/tailor/balance').auth(token)

    expect(bal.body.data.policy).toMatchObject({ feeBps: 0, minAmount: 1000, clearingDays: 2 })

    // Minimum withdrawal enforced.
    await new Setting().fill({ key: 'payout_min_amount', value: '5000' }).save()
    const tooSmall = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(token)
      .send({ amount: 4000 })

    expect(tooSmall.status).toBe(422)

    // 2% fee above ₦10,000 → on ₦50,000 the fee is ₦1,000 (net ₦49,000).
    await new Setting().fill({ key: 'payout_fee_bps', value: '200' }).save()
    await new Setting().fill({ key: 'payout_fee_threshold', value: '10000' }).save()
    const payout = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(token)
      .send({ amount: 50000 })

    expect(payout.status, payout.text).toBe(201)
    expect(payout.body.data).toMatchObject({ amount: 50000, processingFee: 1000 })

    void model
  })

  it('rejects non-tailor roles', async () => {
    const seller = await new User()
      .fill({
        firstName: 'Sell',
        lastName: 'Er',
        email: `s-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'seller',
      })
      .save()

    userIds.push(seller.id)
    const token = (await auth.create(seller)).token

    const res = await apiRequest(app).get('/api/me/tailor/balance').auth(token)

    expect(res.status).toBe(403)
  })
})
