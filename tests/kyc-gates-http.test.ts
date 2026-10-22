import { afterAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { SewRequest } from 'src/app/models/SewRequest'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

/**
 * The tier rules the Verification page promises, enforced by the API (not only
 * the app): Tier 1 to bid, list products, or send a request over ₦50,000; Tier 2
 * to withdraw payouts.
 */

const userIds: string[] = []
const postIds: string[] = []

async function account(role: 'client' | 'tailor' | 'seller', tier: 0 | 1 | 2 = 0) {
  const model = await new User()
    .fill({
      firstName: 'Gate',
      lastName: role,
      email: `gate-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  let profileId: string

  if (role === 'client')
    profileId = (await new ClientProfile().fill({ userId: model.id }).save()).id
  else if (role === 'tailor') {
    profileId = (
      await new TailorProfile()
        .fill({
          userId: model.id,
          specialisms: [],
          rating: 0,
          reviewCount: 0,
          startingPrice: 80000,
        })
        .save()
    ).id
  } else {
    profileId = (
      await new SellerProfile().fill({ userId: model.id, businessName: 'Gate Stores' }).save()
    ).id
  }

  if (tier > 0) await verifyKyc(model.id, tier as 1 | 2)

  return { model, profileId, token: (await auth.create(model)).token }
}

const directRequest = (token: string, providerId: string, budget: Record<string, unknown>) =>
  apiRequest(app)
    .post('/api/sew-requests')
    .auth(token)
    .send({
      providerId,
      designReference: { kind: 'description', description: 'Lace gown, ivory' },
      fabricHandling: 'provider-sources',
      budget,
    })

describe('KYC tier gates', () => {
  afterAll(async () => {
    for (const id of postIds) await SewRequest.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
  })

  it('needs Tier 1 to bid on a sew post', async () => {
    const client = await account('client')
    const post = await apiRequest(app)
      .post('/api/sew-posts')
      .auth(client.token)
      .send({
        body: 'Agbada for a naming ceremony.',
        tags: ['Agbada'],
        budget: { kind: 'fixed', amount: 40000 },
      })

    expect(post.status, post.text).toBe(201)
    postIds.push(post.body.data.id)
    const bid = { amount: 38000, estimatedDays: 10, message: 'On it.' }

    const unverified = await account('tailor')
    const refused = await apiRequest(app)
      .post(`/api/sew-posts/${post.body.data.id}/bids`)
      .auth(unverified.token)
      .send(bid)

    expect(refused.status).toBe(403)
    expect(refused.body.message).toBe('Verify your identity to bid on sew posts.')
    // The app opens its verification prompt for the tier named here.
    expect(refused.body).toMatchObject({ reason: 'kyc_required', requiredTier: 1 })

    const verified = await account('tailor', 1)
    const placed = await apiRequest(app)
      .post(`/api/sew-posts/${post.body.data.id}/bids`)
      .auth(verified.token)
      .send(bid)

    expect(placed.status, placed.text).toBe(201)
  })

  it('needs Tier 1 to list a product', async () => {
    const listing = { kind: 'accessory', name: 'Beaded Clutch', category: 'bags', price: 20000 }

    const unverified = await account('seller')
    const refused = await apiRequest(app)
      .post('/api/me/seller/products')
      .auth(unverified.token)
      .send(listing)

    expect(refused.status).toBe(403)
    expect(refused.body.message).toBe('Verify your identity to list products.')

    const verified = await account('seller', 1)
    const created = await apiRequest(app)
      .post('/api/me/seller/products')
      .auth(verified.token)
      .send(listing)

    expect(created.status, created.text).toBe(201)
  })

  it('needs Tier 1 for a direct request over ₦50,000, by budget or the tailor’s starting price', async () => {
    const tailor = await account('tailor', 1) // starting price ₦80,000
    const client = await account('client')

    const small = await directRequest(client.token, tailor.profileId, {
      kind: 'fixed',
      amount: 45000,
    })

    expect(small.status, small.text).toBe(201)

    const large = await directRequest(client.token, tailor.profileId, {
      kind: 'fixed',
      amount: 65000,
    })

    expect(large.status).toBe(403)
    expect(large.body.message).toBe('Verify your identity to send requests over ₦50,000.')

    // An open budget is judged by the tailor's starting price.
    const open = await directRequest(client.token, tailor.profileId, { kind: 'open' })

    expect(open.status).toBe(403)

    const verified = await account('client', 1)
    const allowed = await directRequest(verified.token, tailor.profileId, {
      kind: 'fixed',
      amount: 65000,
    })

    expect(allowed.status, allowed.text).toBe(201)
  })

  it('needs Tier 2 to withdraw payouts', async () => {
    const tailor = await account('tailor', 1)
    const tailorPayout = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(tailor.token)
      .send({ amount: 1000 })

    expect(tailorPayout.status).toBe(403)
    expect(tailorPayout.body.message).toBe('Verify your address to withdraw payouts.')
    expect(tailorPayout.body).toMatchObject({ reason: 'kyc_required', requiredTier: 2 })

    const seller = await account('seller', 1)
    const sellerPayout = await apiRequest(app)
      .post('/api/me/seller/payouts')
      .auth(seller.token)
      .send({ amount: 1000 })

    expect(sellerPayout.status).toBe(403)
    expect(sellerPayout.body.message).toBe('Verify your address to withdraw payouts.')
  })

  it('counts an identity verified on another of the person’s profiles as Tier 1', async () => {
    const tailor = await account('tailor', 1)

    // The same person's seller profile, with no KYC record of its own.
    await new SellerProfile()
      .fill({ userId: tailor.model.id, businessName: 'Second Stores' })
      .save()
    const seller = await SellerProfile.query().where({ userId: tailor.model.id }).firstOrFail()
    const listed = await apiRequest(app)
      .post('/api/me/seller/products')
      .auth(tailor.token)
      .set('X-Itta-Profile', seller.id)
      .send({ kind: 'accessory', name: 'Headwrap', category: 'accessories', price: 5000 })

    expect(listed.status, listed.text).toBe(201)
  })
})
