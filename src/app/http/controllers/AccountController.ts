import { AccountRequest, AccountRequestType } from '@app/models/AccountRequest'

import AccountRequestResource from '../resources/AccountRequestResource'
import { BaseController } from '@controllers/BaseController'
import { Hash } from '@arkstack/common'
import { QuickActions } from 'src/core/notifications/actions'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'

const DELETION_GRACE_DAYS = 30

/**
 * AccountController
 *
 * Security and lifecycle actions for the authenticated user that the settings
 * pages need beyond the auth flows: change password, change email/phone (each
 * re-triggers verification), and request/track a data export or account
 * deletion. Session listing/revocation already lives on the auth routes.
 */
export default class AccountController extends BaseController {
    /** PUT /me/password — change password after confirming the current one. */
    async changePassword () {
        const user = this.user()
        const data = await this.validate({
            currentPassword: ['required', 'string'],
            password: ['required', 'string', 'min:8'],
        })
        await this.assertPassword(user, data.currentPassword)

        await user.fill({ password: await Hash.make(data.password) }).save()


        return new AccountRequestResource((await this.latest('data-export')) ?? {})
            .additional({ status: 'success', message: 'Password updated', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** PUT /me/email — change email (marks it unverified and sends a code). */
    async changeEmail () {
        const user = this.user()
        const data = await this.validate({
            email: ['required', 'email'],
            currentPassword: ['required', 'string'],
        })
        await this.assertPassword(user, data.currentPassword)
        await this.assertUnique('email', data.email, user.id)

        await user.fill({ email: data.email, emailVerifiedAt: null }).save()
        await QuickActions.initVerify(user, 'email')

        return new AccountRequestResource((await this.latest('data-export')) ?? {})
            .additional({ status: 'success', message: 'Email updated — check your inbox to verify it', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** PUT /me/phone — change phone (marks it unverified and sends an SMS code). */
    async changePhone () {
        const user = this.user()
        const data = await this.validate({
            phone: ['required', 'string'],
            currentPassword: ['required', 'string'],
        })
        await this.assertPassword(user, data.currentPassword)
        await this.assertUnique('phone', data.phone, user.id)

        await user.fill({ phone: data.phone, phoneVerifiedAt: null }).save()
        await QuickActions.initVerify(user, 'sms')

        return new AccountRequestResource((await this.latest('data-export')) ?? {})
            .additional({ status: 'success', message: 'Phone updated — check your messages to verify it', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** POST /me/data-export — request a data export (idempotent while one is open). */
    async requestExport () {
        const record = await this.openRequest('data-export')
            ?? await new AccountRequest().fill({ userId: this.user().id, type: 'data-export', status: 'pending' }).save()

        return new AccountRequestResource(record)
            .additional({ status: 'success', message: 'Data export requested', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** GET /me/data-export — latest data export request, if any. */
    async exportStatus () {
        return new AccountRequestResource((await this.latest('data-export')) ?? {})
            .additional({ status: 'success', message: 'OK', code: 200 })
            .response()
            .setStatusCode(200)
    }

    /** POST /me/deletion — schedule account deletion after confirming the password. */
    async requestDeletion () {
        const user = this.user()
        const data = await this.validate({ currentPassword: ['required', 'string'] })
        await this.assertPassword(user, data.currentPassword)

        const open = await this.openRequest('account-deletion')
        if (open) new AccountRequestResource(open ?? {})
            .additional({ status: 'success', message: 'Deletion already scheduled', code: 200 })
            .response()
            .setStatusCode(202)

        const scheduledFor = new Date(Date.now() + DELETION_GRACE_DAYS * 86_400_000).toISOString()
        const record = await new AccountRequest()
            .fill({ userId: user.id, type: 'account-deletion', status: 'pending', scheduledFor }).save()

        return new AccountRequestResource(record)
            .additional({ status: 'success', message: 'Account deletion scheduled', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** DELETE /me/deletion — revoke a scheduled deletion within the grace window. */
    async cancelDeletion () {
        const open = await this.openRequest('account-deletion')
        if (!open) throw new RequestException('No pending deletion to cancel', 404)

        await open.fill({ status: 'cancelled' }).save()

        return new AccountRequestResource(open ?? {})
            .additional({ status: 'success', message: 'Account deletion cancelled', code: 200 })
            .response()
            .setStatusCode(200)
    }

    /** GET /me/deletion — latest deletion request, if any. */
    async deletionStatus () {
        return new AccountRequestResource((await this.latest('account-deletion')) ?? {})
            .additional({ status: 'success', message: 'OK m.bjlgc', code: 200 })
            .response()
            .setStatusCode(200)
    }

    private async assertPassword (user: User, password: unknown): Promise<void> {
        if (!password || !(await Hash.verify(String(password), user.password))) {
            throw new RequestException('Your current password is incorrect', 422)
        }
    }

    private async assertUnique (field: 'email' | 'phone', value: unknown, selfId: string): Promise<void> {
        const taken = await User.query().where({ [field]: value }).whereKeyNot('id', selfId).first()
        if (taken) throw new RequestException(`That ${field} is already in use`, 422)
    }

    private openRequest (type: AccountRequestType): Promise<AccountRequest | null> {
        return AccountRequest.query()
            .where({ userId: this.user().id, type })
            .whereIn('status', ['pending', 'processing'])
            .first()
    }

    private latest (type: AccountRequestType): Promise<AccountRequest | null> {
        return AccountRequest.query()
            .where({ userId: this.user().id, type })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .first()
    }

    private view (record: AccountRequest | null) {
        if (!record) return null

        return {
            id: record.id,
            type: record.type,
            status: record.status,
            scheduledFor: record.scheduledFor ?? null,
            completedAt: record.completedAt ?? null,
            downloadUrl: record.downloadUrl ?? null,
            createdAt: record.createdAt,
        }
    }

    private user (): User {
        return this.ctx.req.user!
    }
}
