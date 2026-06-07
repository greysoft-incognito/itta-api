import { User as AuthUser, User } from '@app/models/User'

import { Hash } from '@arkstack/common'
import { Notification } from '@arkstack/notifications'
import { ValidationException } from 'kanun'

type VerifyObject = 'email' | 'phone' | 'sms'
const useConfig = config as (key: string, def?: any) => any

export class QuickActions {
    private static async sendMessage (
        channel: VerifyObject,
        user: User,
        template: string,
        subject: string | undefined,
        data: Record<string, unknown>,
    ) {
        if (channel === 'sms') {
            return await Notification.sms()
                .recipient(user.phone!)
                .send(template, undefined, undefined, data)
        }

        return await Notification.email()
            .recipient(user.email)
            .view('email/template')
            .send(template, subject, undefined, data)
    }

    static async initVerify (user: User | AuthUser, type: VerifyObject = 'email') {
        const obj: VerifyObject = type === 'phone' ? 'sms' : type
        type = type === 'sms' ? 'phone' : type

        if (user[`${type}VerifiedAt`]) {
            throw ValidationException.withMessages({
                'object': [`${str(type).title()} already verified.`]
            })
        }

        const msgs = useConfig(`messages.verification.${obj}`)
        const token = Hash.otp(6, user.email, 60 * 5).generate()

        user[`${type}VerificationCode`] = token
        await user.save()

        return await this.sendMessage(obj, user, msgs.template, msgs.subject, {
            code: token,
            name: user.firstName,
        })
    }

    static async doVerify (user: User | AuthUser, token: string, type: VerifyObject = 'email') {
        const obj: VerifyObject = type === 'phone' ? 'sms' : type
        type = type === 'sms' ? 'phone' : type

        const delta = Hash.otp(6, user.email, 60 * 5).validate({ token })

        if (delta === null || user[`${type}VerificationCode`] !== token) {
            throw ValidationException.withMessages({
                'code': ['Invalid verification code.']
            })
        }

        user[`${type}VerifiedAt`] = new Date()
        user[`${type}VerificationCode`] = null
        await user.save()

        if (type === 'email') {
            const msgs = useConfig(`messages.verification_complete.${obj}`)
            await this.sendMessage(obj, user, msgs.template, msgs.subject, {
                code: token,
                name: user.firstName,
            })
        }
    }
}
