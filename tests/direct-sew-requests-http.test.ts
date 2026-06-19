import { afterEach, describe, expect, it } from 'vitest'

import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Measurement } from 'src/app/models/Measurement'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: role === 'creator' ? 'Esther' : 'Olamide',
        lastName: role === 'creator' ? 'Maker' : 'Adigun',
        email: `dsr-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    // Creators always have a CreatorProfile; the request references it by id.
    const creatorProfileId = role === 'creator'
        ? (await new CreatorProfile().fill({ userId: model.id, specialisms: [], rating: 0, reviewCount: 0 }).save()).id
        : undefined

    return { model, token: (await auth.create(model)).token, creatorProfileId }
}

async function defaultProfile (clientId: string) {
    const profile = await new Measurement().fill({
        userId: clientId, label: 'Current', isDefault: true, unitPreference: 'cm',
        values: { shoulder: 43, bust: 92, waist: 74, hip: 98 }, // 4/6 = 67%
    }).save()

    return profile
}

describe('Direct sew requests HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await DirectSewRequest.query().where({ clientId: id }).delete()
            await Measurement.query().where({ userId: id }).delete()
            await UserNotification.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('creates with a measurement snapshot, surfaces it in the creator inbox, and runs the state machine', async () => {
        const client = await user('client')
        const creator = await user('creator')
        const profile = await defaultProfile(client.model.id)

        // create
        const created = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.creatorProfileId!,
            designReference: { kind: 'description', description: 'Royal agbada, burgundy, gold embroidery' },
            measurementProfileId: profile.id,
            fabricHandling: 'creator-sources',
            budget: { kind: 'fixed', amount: 65000 },
            desiredDeliveryDate: '2026-08-01',
            notes: 'For my brother\'s wedding.',
        })
        expect(created.status, created.text).toBe(201)
        expect(created.body.data.status).toBe('pending')
        expect(created.body.data.fashionId).toMatch(/^ITT-P-/)
        expect(created.body.data.budget).toEqual({ kind: 'fixed', amount: 65000 })
        // measurement snapshot captured at creation
        expect(created.body.data.measurementSnapshot.completeness).toBe(67)
        expect(created.body.data.measurementSnapshot.values).toMatchObject({ shoulder: 43, bust: 92 })
        const requestId = created.body.data.id

        // editing the profile later must NOT change the snapshot
        await apiRequest(app).patch(`/api/measurements/${profile.id}/zones`).auth(client.token)
            .send({ values: { sleeve: 60, inseam: 78 } })
        const stillSnapshot = await apiRequest(app).get(`/api/sew-requests/${requestId}`).auth(client.token)
        expect(stillSnapshot.body.data.measurementSnapshot.completeness).toBe(67)

        // creator inbox shows it as "new" with flattened fields
        const inbox = await apiRequest(app).get('/api/creator/inbox').auth(creator.token)
        expect(inbox.status, inbox.text).toBe(200)
        const item = inbox.body.data.find((i: { id: string }) => i.id === requestId)
        expect(item).toBeDefined()
        expect(item.status).toBe('new')
        expect(item.clientName).toBe('Olamide Adigun')
        expect(item.clientInitials).toBe('OA')
        expect(item.designSummary).toBe('Royal agbada, burgundy, gold embroidery')
        expect(item.budget).toBe(65000)
        expect(item.measurementCompletion).toBe(67)

        // reply (with questions) keeps it pending but marks it "replied"
        const replied = await apiRequest(app).patch(`/api/creator/inbox/${requestId}/reply`).auth(creator.token)
            .send({ message: 'Do you have the fabric or should I source it?' })
        expect(replied.status, replied.text).toBe(200)
        expect(replied.body.data.status).toBe('replied')
        expect(replied.body.data.replyMessage).toBe('Do you have the fabric or should I source it?')

        // accept transitions to accepted
        const accepted = await apiRequest(app).patch(`/api/creator/inbox/${requestId}/accept`).auth(creator.token)
        expect(accepted.body.data.status).toBe('accepted')

        // a second accept is rejected by the state machine
        const again = await apiRequest(app).patch(`/api/creator/inbox/${requestId}/accept`).auth(creator.token)
        expect(again.status).toBe(422)

        // client cannot cancel an accepted request
        const cancel = await apiRequest(app).patch(`/api/sew-requests/${requestId}/cancel`).auth(client.token)
        expect(cancel.status).toBe(422)
    })

    it('notifies the creator on create and the client on response, crediting the creator', async () => {
        const client = await user('client')
        const creator = await user('creator')

        const created = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.creatorProfileId!,
            designReference: { kind: 'description', description: 'Lace gown, ivory' },
            fabricHandling: 'creator-sources',
            budget: { kind: 'open' },
        })
        expect(created.status, created.text).toBe(201)
        const requestId = created.body.data.id

        // the targeted creator is notified a request arrived
        const inboxNotes = (await UserNotification.query().where({ userId: creator.model.id, type: 'REQUEST_NEW' }).get()).all()
        expect(inboxNotes).toHaveLength(1)

        // creator accepts → client is notified, and the creator's "respond" quest is claimable
        const accepted = await apiRequest(app).patch(`/api/creator/inbox/${requestId}/accept`).auth(creator.token)
        expect(accepted.body.data.status).toBe('accepted')

        const clientNotes = (await UserNotification.query().where({ userId: client.model.id, type: 'REQUEST_ACCEPTED' }).get()).all()
        expect(clientNotes).toHaveLength(1)

        const gam = await apiRequest(app).get('/api/me/gamification').auth(creator.token)
        expect(gam.body.data.claimable).toContain('fx-d-respond')
    })

    it('validates references and ownership', async () => {
        const client = await user('client')
        const otherClient = await user('client')
        const creator = await user('creator')

        // creatorId must be an actual creator
        const badCreator = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: otherClient.model.id,
            designReference: { kind: 'description', description: 'x' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(badCreator.status).toBe(422)

        // measurement profile must belong to the requesting client
        const foreignProfile = await defaultProfile(otherClient.model.id)
        const badProfile = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.creatorProfileId!,
            designReference: { kind: 'description', description: 'x' },
            measurementProfileId: foreignProfile.id,
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(badProfile.status).toBe(422)

        // a fixed budget requires an amount
        const badBudget = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.creatorProfileId!,
            designReference: { kind: 'description', description: 'x' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'fixed' },
        })
        expect(badBudget.status).toBe(422)

        // a valid request, then another client cannot view it
        const ok = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.creatorProfileId!,
            designReference: { kind: 'description', description: 'ok' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(ok.status, ok.text).toBe(201)
        const forbidden = await apiRequest(app).get(`/api/sew-requests/${ok.body.data.id}`).auth(otherClient.token)
        expect(forbidden.status).toBe(403)
    })
})
