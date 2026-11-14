import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import type { JWK, JWTPayload, KeyObject } from 'jose'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { FacebookProvider } from 'src/app/support/social/providers/FacebookProvider'
import { Hash } from '@arkstack/common'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { SocialAccount } from 'src/app/models/SocialAccount'
import { TwoFactor } from '@arkstack/auth'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const GOOGLE_CLIENT = 'google-test-client'
const APPLE_CLIENT = 'ng.itta.test'

let privateKey: KeyObject
let jwks: { keys: JWK[] }
let graph: (url: URL) => unknown = () => ({})
const emails: string[] = []

function email() {
  const address = `social-${randomUUID()}@example.com`

  emails.push(address)

  return address
}

async function idToken(issuer: string, audience: string, claims: JWTPayload) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey)
}

const googleToken = (claims: JWTPayload, audience = GOOGLE_CLIENT) =>
  idToken('https://accounts.google.com', audience, claims)

const signIn = (provider: string, body: Record<string, unknown>) =>
  apiRequest(app).post(`/api/auth/social/${provider}`).send(body)

async function existingUser(address: string, verified: boolean) {
  return User.register({
    firstName: 'Existing',
    lastName: 'Person',
    email: address,
    role: 'client',
    password: await Hash.make('password123'),
    emailVerifiedAt: verified ? new Date() : (null as never),
  })
}

// The route allows 10 sign-ins per IP per window, so this file stays within 10 requests.
describe('POST /auth/social/:provider', () => {
  beforeAll(async () => {
    process.env.TWO_FACTOR_ENCRYPTION_KEY ||= 'test-two-factor-encryption-key'

    const pair = await generateKeyPair('RS256')

    privateKey = pair.privateKey as KeyObject
    jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'RS256' }] }

    vi.stubGlobal('fetch', async (input: URL | string) => {
      const url = new URL(String(input))
      const body = url.hostname === 'graph.facebook.com' ? graph(url) : jwks

      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
  })

  afterEach(async () => {
    for (const address of emails.splice(0)) {
      const user = await User.query().where({ email: address }).first()

      if (!user) continue

      await TwoFactor.clear(user.id).catch(() => undefined)
      await User.query().where({ id: user.id }).delete()
    }
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('creates a verified client account on first Google sign-in, then signs it back in', async () => {
    const address = email()
    const token = await googleToken({
      sub: `g-${randomUUID()}`,
      email: address,
      email_verified: true,
      given_name: 'Ada',
      family_name: 'Eze',
    })

    const first = await signIn('google', { token })

    expect(first.status, first.text).toBe(201)
    expect(first.body).toMatchObject({ isNewUser: true, role: 'client', provider: 'google' })
    expect(first.body.token).toBeTruthy()

    const user = await User.query().where({ email: address }).firstOrFail()

    expect(user.firstName).toBe('Ada')
    expect(user.emailVerifiedAt).toBeTruthy()

    const again = await signIn('google', { token })

    expect(again.status, again.text).toBe(201)
    expect(again.body.isNewUser).toBe(false)
    expect(Number(await User.query().where({ email: address }).count())).toBe(1)
  })

  it('links a verified account with the same email instead of creating another', async () => {
    const address = email()
    const user = await existingUser(address, true)
    const sub = `g-${randomUUID()}`

    const res = await signIn('google', {
      token: await googleToken({ sub, email: address.toUpperCase(), email_verified: true }),
    })

    expect(res.status, res.text).toBe(201)
    expect(res.body.isNewUser).toBe(false)
    expect(res.body.data.id).toBe(user.id)

    const account = await SocialAccount.query()
      .where({ provider: 'google', providerUserId: sub })
      .first()

    expect(account?.userId).toBe(user.id)
  })

  it('takes over an unverified account: its password and sessions stop working', async () => {
    const address = email()
    const user = await existingUser(address, false)

    await auth.create(user)

    const res = await signIn('google', {
      token: await googleToken({ sub: `g-${randomUUID()}`, email: address, email_verified: true }),
    })

    expect(res.status, res.text).toBe(201)

    const fresh = await User.query().where({ id: user.id }).firstOrFail()

    expect(fresh.emailVerifiedAt).toBeTruthy()
    expect(await Hash.verify('password123', fresh.password)).toBe(false)
    expect(Number(await PersonalAccessToken.query().where({ userId: user.id }).count())).toBe(1)
  })

  it('creates a tailor from Apple with the name the app passes', async () => {
    const address = email()
    const token = await idToken('https://appleid.apple.com', APPLE_CLIENT, {
      sub: `a-${randomUUID()}`,
      email: address,
      email_verified: 'true',
    })

    const res = await signIn('apple', {
      token,
      role: 'tailor',
      firstname: 'Chidi',
      lastname: 'Okafor',
    })

    expect(res.status, res.text).toBe(201)
    expect(res.body).toMatchObject({ isNewUser: true, role: 'tailor' })
    expect((await User.query().where({ email: address }).firstOrFail()).firstName).toBe('Chidi')
  })

  it('asks for the second factor when the linked account has 2FA on', async () => {
    const address = email()
    const user = await existingUser(address, true)
    const session = (await auth.create(user)).token
    const setup = await apiRequest(app).post('/api/me/2fa/setup').auth(session).send({})
    const code = TwoFactor.getTotp(user, setup.body.data.secret).generate()

    await apiRequest(app).post('/api/me/2fa/enable').auth(session).send({ code })

    const res = await signIn('google', {
      token: await googleToken({ sub: `g-${randomUUID()}`, email: address, email_verified: true }),
    })

    expect(res.status, res.text).toBe(202)
    expect(res.body.requiresTwoFactor).toBe(true)
    expect(res.body.token).toBeUndefined()
  })

  it('refuses a token minted for another app, and an unverified email that an account uses', async () => {
    const address = email()
    const user = await existingUser(address, true)
    const claims = { sub: `g-${randomUUID()}`, email: address, email_verified: true }

    expect((await signIn('google', { token: await googleToken(claims, 'other-app') })).status).toBe(
      401,
    )
    expect(
      (await signIn('google', { token: await googleToken({ ...claims, email_verified: false }) }))
        .status,
    ).toBe(409)
    expect(await SocialAccount.query().where({ userId: user.id }).first()).toBeNull()
  })

  it('creates an unverified account from Facebook, which never vouches for the email', async () => {
    const address = email()
    const facebookId = `fb-${randomUUID()}`

    graph = (url) =>
      url.pathname.endsWith('/debug_token')
        ? { data: { app_id: 'fb-app', is_valid: true, user_id: facebookId } }
        : { id: facebookId, email: address, first_name: 'Bola', last_name: 'Ade' }

    const res = await signIn('facebook', { token: 'fb-token' })

    expect(res.status, res.text).toBe(201)
    expect(res.body.isNewUser).toBe(true)

    const user = await User.query().where({ email: address }).firstOrFail()

    expect(user.firstName).toBe('Bola')
    expect(user.emailVerifiedAt).toBeFalsy()
  })

  describe('FacebookProvider', () => {
    it('rejects an access token issued to another app', async () => {
      graph = (url) =>
        url.pathname.endsWith('/debug_token')
          ? { data: { app_id: 'someone-elses-app', is_valid: true, user_id: '1' } }
          : { id: '1' }

      await expect(new FacebookProvider('fb-app', 'fb-secret').verify('fb-token')).rejects.toThrow(
        /couldn't verify/,
      )
    })

    it('verifies a Limited Login ID token against our app id', async () => {
      const claims = { sub: 'fb-limited-1', email: 'Limited@Example.com' }
      const token = (audience: string) => idToken('https://limited.facebook.com', audience, claims)
      const provider = new FacebookProvider('fb-app', 'fb-secret')

      await expect(provider.verify(await token('fb-app'))).resolves.toMatchObject({
        providerUserId: 'fb-limited-1',
        email: 'limited@example.com',
        emailVerified: false,
      })
      await expect(provider.verify(await token('other-app'))).rejects.toThrow(/couldn't verify/)
    })
  })
})
