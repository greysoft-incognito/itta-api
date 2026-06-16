import { EXPORT_DISK, EXPORT_RETENTION_DAYS, executeScheduledDeletions, expireOldExports, processDataExports } from 'src/app/support/account-maintenance'
import { afterEach, describe, expect, it } from 'vitest'
import { attributeReferral, expirePendingReferrals } from 'src/app/support/referrals'

import { AccountRequest } from 'src/app/models/AccountRequest'
import { Address } from 'src/app/models/Address'
import { Hash } from '@arkstack/common'
import { Referral } from 'src/app/models/Referral'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import { UserPreference } from 'src/app/models/UserPreference'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const DAY = 86_400_000
const userIds: string[] = []

async function user () {
    const model = await new User().fill({
        firstName: 'Maint', lastName: 'User', email: `maint-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return model
}

describe('Account maintenance executors', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await AccountRequest.query().where({ userId: id }).delete()
            await Referral.query().where({ referrerId: id }).delete()
            await Address.query().where({ userId: id }).delete()
            await UserPreference.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('lapses pending referrals older than the expiry window', async () => {
        const referrer = await user()
        const referee = await user()
        const fashionId = await referrer.fashionId().first()
        const referral = await attributeReferral(referee, fashionId!.getAttribute('value') as string)

        // Backdate this referral past the window; a real-clock sweep catches only it.
        await Referral.query().where({ id: referral!.id })
            .update({ createdAt: new Date(Date.now() - 60 * DAY).toISOString() })

        const lapsed = await expirePendingReferrals()
        expect(lapsed).toBeGreaterThanOrEqual(1)

        const fresh = await Referral.query().findOrFail(referral!.id)
        expect(fresh.status).toBe('expired')
    })

    it('generates a data export, serves it to the owner, then retains/expires it', async () => {
        const u = await user()
        await new Address().fill({ userId: u.id, line1: '1 Marina', city: 'Lagos', state: 'Lagos' }).save()
        const request = await new AccountRequest().fill({ userId: u.id, type: 'data-export', status: 'pending' }).save()

        const generated = await processDataExports(Date.now(), u.id)
        expect(generated).toBe(1)

        const ready = await AccountRequest.query().findOrFail(request.id)
        expect(ready.status).toBe('ready')
        expect(ready.downloadUrl).toBeTruthy()

        // The stored file holds the user's data.
        const stored = JSON.parse(await Storage.disk(EXPORT_DISK).get(ready.downloadUrl!))
        expect(stored.account.email).toBe(u.email)
        expect(stored.addresses).toHaveLength(1)

        // The owner can download it.
        const download = await apiRequest(app).get('/api/me/data-export/download').auth((await auth.create(u)).token)
        expect(download.status).toBe(200)
        expect(JSON.parse(download.text).account.email).toBe(u.email)

        // Retention removes the file past its TTL (only 'ready' exports exist, so a future clock is safe).
        const expired = await expireOldExports(Date.now() + (EXPORT_RETENTION_DAYS + 1) * DAY)
        expect(expired).toBeGreaterThanOrEqual(1)

        const gone = await AccountRequest.query().findOrFail(request.id)
        expect(gone.status).toBe('expired')
        expect(gone.downloadUrl).toBeFalsy()
        expect(await Storage.disk(EXPORT_DISK).exists(ready.downloadUrl!)).toBe(false)
    })

    it('executes a due deletion: anonymizes PII and deletes personal records', async () => {
        const u = await user()
        const originalEmail = u.email
        await new Address().fill({ userId: u.id, line1: 'X', city: 'Y', state: 'Z' }).save()
        await new UserPreference().fill({ userId: u.id }).save()
        await new AccountRequest().fill({
            userId: u.id, type: 'account-deletion', status: 'pending',
            scheduledFor: new Date(Date.now() - DAY).toISOString(),
        }).save()

        const executed = await executeScheduledDeletions()
        expect(executed).toBeGreaterThanOrEqual(1)

        const purged = await User.query().findOrFail(u.id)
        expect(purged.email).not.toBe(originalEmail)
        expect(purged.firstName).toBe('Deleted')
        expect(Number(await Address.query().where({ userId: u.id }).count())).toBe(0)
        expect(Number(await UserPreference.query().where({ userId: u.id }).count())).toBe(0)

        const request = await AccountRequest.query().where({ userId: u.id, type: 'account-deletion' }).first()
        expect(request?.status).toBe('completed')
    })
})
