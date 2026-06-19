import { AccountRequest, AccountRequestType } from '@app/models/AccountRequest'

import AccountRequestResource from '../../resources/AccountRequestResource'
import { BaseController } from '@controllers/BaseController'
import { EXPORT_DISK } from 'src/app/support/account-maintenance'
import EmptyResource from 'src/app/http/resources/EmptyResource'
import { Hash } from '@arkstack/common'
import { QuickActions } from 'src/core/notifications/actions'
import { RequestException } from '@arkstack/common'
import { Storage } from '@arkstack/filesystem'
import { User } from '@app/models/User'
import { notify } from 'src/app/support/events'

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

        user.password = await Hash.make(data.password)
        await user.save()
        await this.securityAlert(user.id, 'Password changed', 'Your account password was changed.')

        return new EmptyResource({})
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
        await this.securityAlert(user.id, 'Email changed', `Your account email was changed to ${data.email}.`)

        return new EmptyResource({})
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
        await this.securityAlert(user.id, 'Phone changed', 'Your account phone number was changed.')

        return new EmptyResource({})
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

    /** GET /me/data-export/download — stream the owner's generated export file. */
    async downloadExport () {
        const latest = await this.latest('data-export')
        if (!latest || latest.status !== 'ready' || !latest.downloadUrl) {
            throw new RequestException('No export is ready to download', 404)
        }

        const contents = await Storage.disk(EXPORT_DISK).get(latest.downloadUrl)

        return this.ctx.res
            .status(200)
            .setHeader('Content-Type', 'application/json')
            .setHeader('Content-Disposition', 'attachment; filename="itta-data-export.json"')
            .send(contents)
    }

    /** POST /me/deletion — schedule account deletion after confirming the password. */
    async requestDeletion () {
        const user = this.user()
        const data = await this.validate({ currentPassword: ['required', 'string'] })
        await this.assertPassword(user, data.currentPassword)

        const open = await this.openRequest('account-deletion')
        if (open) {
            return new AccountRequestResource(open)
                .additional({ status: 'success', message: 'Deletion already scheduled', code: 202 })
                .response()
                .setStatusCode(202)
        }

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

        return new AccountRequestResource(open)
            .additional({ status: 'success', message: 'Account deletion cancelled', code: 202 })
            .response()
            .setStatusCode(202)
    }

    /** GET /me/deletion — latest deletion request, if any. */
    async deletionStatus () {
        return new AccountRequestResource((await this.latest('account-deletion')) ?? {})
            .additional({ status: 'success', message: 'OK', code: 200 })
            .response()
            .setStatusCode(200)
    }

    /** Emit a self-addressed security notification (maps to the 'system' kind). */
    private securityAlert (userId: string, title: string, description: string): Promise<unknown> {
        return notify({ userId, type: 'SECURITY_ALERT', title, description, meta: { kind: 'security' } })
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

    private user (): User {
        return this.ctx.req.user!
    }
}
