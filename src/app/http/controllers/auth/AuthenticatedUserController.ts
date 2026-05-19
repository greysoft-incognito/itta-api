import { PersonalAccessToken, SessionDevice, TwoFactor } from '@arkstack/auth'

import ActiveSessionCollection from 'src/app/http/resources/ActiveSessionCollection'
import { BaseController } from '@controllers/BaseController'
import { HttpContext } from 'clear-router/types/express'
import { Resource } from 'resora'
import { UserNotificationCenter } from '@arkstack/notifications'
import UserResource from 'src/app/http/resources/UserResource'
import { ValidationException } from 'kanun'
import { auth } from 'src/core/auth-instance'

const TWO_FACTOR_LOGIN_RESEND_RETRY_AFTER_SECONDS = 60

/**
 * AuthenticatedUserController
 */
export default class AuthenticatedUserController extends BaseController {
    /**
     * Get all resources
     * 
     * @param req 
     */
    index = async ({ req }: HttpContext) => {
        const user = req.user!
        const currentSession = await req.session!.token()
        const sessions = (await PersonalAccessToken.query().where({ userId: user.id }).get()).all()
            .map((session) => ({
                id: session.id,
                name: SessionDevice.getDisplayName(session.deviceInfo),
                browser: typeof session.deviceInfo?.browser === 'string' ? session.deviceInfo.browser : null,
                os: typeof session.deviceInfo?.os === 'string' ? session.deviceInfo.os : null,
                ipAddress: typeof session.deviceInfo?.ipAddress === 'string' ? session.deviceInfo.ipAddress : null,
                deviceType: typeof session.deviceInfo?.deviceType === 'string' ? session.deviceInfo.deviceType : null,
                isCurrentDevice: currentSession?.id === session.id,
                lastActiveAt: (session.lastUsedAt ?? session.createdAt).toISOString(),
                createdAt: session.createdAt.toISOString(),
            }))
            .sort((left, right) => {
                if (left.isCurrentDevice && !right.isCurrentDevice) return -1
                if (!left.isCurrentDevice && right.isCurrentDevice) return 1

                return new Date(right.lastActiveAt).getTime() - new Date(left.lastActiveAt).getTime()
            })

        return new ActiveSessionCollection({ data: sessions })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
            .response()
            .setStatusCode(200)
    }

    /**
     * Create a resource
     */
    create = async () => {
        const data = await this.validate({
            email: ['required', 'email', 'exists:users,email'],
            password: 'required|string',
            biometric_token: 'nullable|string',
        })

        const user = await auth.attempt(data.email, data.password)
        const twoFactorEnabledAt = await TwoFactor.getEnabledAt(user.id!)
        const twoFactorMethod = (await TwoFactor.getMethod(user.id!)) ?? 'authenticator'

        if (twoFactorEnabledAt && !data.biometric_token) {
            if (twoFactorMethod === 'sms') {
                if (!user.phone || !user.phoneVerifiedAt) {
                    throw ValidationException.withMessages({
                        email: ['SMS-based two-factor authentication requires a verified phone number.'],
                    })
                }

                await TwoFactor.issueSmsCode(user, 'login')
            }

            const twoFactorToken = await auth.createTemporaryToken(user, 'two-factor-login')

            return new UserResource(user)
                .additional({
                    status: 'success',
                    message: twoFactorMethod === 'sms'
                        ? 'Enter the SMS code sent to your phone to continue'
                        : 'Enter the code from your authenticator app to continue',
                    code: 202,
                    requiresTwoFactor: true,
                    twoFactorToken,
                    twoFactorMethod,
                    twoFactorDestination: twoFactorMethod === 'sms'
                        ? TwoFactor.maskPhone(user.phone)
                        : user.email,
                })
                .response()
                .setStatusCode(202)
        }

        let pat: PersonalAccessToken

        if (!data.biometric_token) {
            pat = await auth.create(user)

            await UserNotificationCenter.create(user, {
                type: 'security',
                title: 'New sign-in detected',
                description: `You signed in on ${pat.name}.`,
                actionText: 'Review sessions',
                actionLink: '/settings/security',
                // sendPush: false,
            })
        } else {
            pat = { token: data.biometric_token } as PersonalAccessToken
        }

        return new UserResource(pat.getAttribute('user')!)
            .additional({
                status: 'success',
                message: 'You have successfully logged in',
                code: 201,
                token: pat.token
            })
            .response()
            .setStatusCode(201)
    }

    store = async () => {
        const data = await this.validate({
            token: ['required', 'string'],
            method: ['nullable', 'in:authenticator,sms'],
            code: ['nullable', 'string', 'size:6'],
            recovery_code: ['nullable', 'string'],
        })

        const user = await auth.authorizeTemporaryToken(data.token, 'two-factor-login')
        const secret = await TwoFactor.getSecret(user.id)
        const enabledAt = await TwoFactor.getEnabledAt(user.id)
        const method = (await TwoFactor.getMethod(user.id)) ?? TwoFactor.normalizeMethod(data.method) ?? 'authenticator'

        if (!secret || !enabledAt) {
            if (method !== 'sms') {
                throw ValidationException.withMessages({
                    code: ['Two-factor authentication is not enabled for this account.'],
                })
            }
        }

        let isValidCode = false

        if (data.code) {
            if (method === 'sms') {
                isValidCode = await TwoFactor.verifySmsCode(user.id, data.code, 'login')
            } else if (secret) {
                isValidCode = TwoFactor.verifyCode(user, secret, data.code)
            }
        } else if (data.recovery_code) {
            isValidCode = await TwoFactor.consumeRecoveryCode(user.id, data.recovery_code)
        }

        if (!isValidCode) {
            throw ValidationException.withMessages({
                code: [method === 'sms' ? 'Invalid or expired SMS verification code.' : 'Invalid authentication code.'],
            })
        }

        const pat = await auth.create(user)

        await UserNotificationCenter.create(user, {
            type: 'security',
            title: 'Two-factor sign-in complete',
            description: `You signed in on ${pat.name} after confirming your ${method === 'sms' ? 'SMS verification code' : 'authenticator code'}.`,
            actionText: 'Review sessions',
            actionLink: '/settings/security',
            // sendPush: false,
        })

        return new UserResource(pat.getAttribute('user')!)
            .additional({
                status: 'success',
                message: 'Two-factor verification successful',
                code: 201,
                token: pat.token,
            })
            .response()
            .setStatusCode(201)
    }

    resend = async () => {
        const data = await this.validate({
            token: ['required', 'string'],
        })

        const user = await auth.authorizeTemporaryToken(data.token, 'two-factor-login')
        const method = (await TwoFactor.getMethod(user.id)) ?? 'authenticator'

        if (method !== 'sms') {
            throw ValidationException.withMessages({
                token: ['Code resend is only available for SMS-based two-factor authentication.'],
            })
        }

        if (!user.phone || !user.phoneVerifiedAt) {
            throw ValidationException.withMessages({
                token: ['SMS-based two-factor authentication requires a verified phone number.'],
            })
        }

        await TwoFactor.issueSmsCode(user, 'login')

        return new Resource({
            destination: TwoFactor.maskPhone(user.phone),
        })
            .additional({
                status: 'success',
                message: 'A new SMS verification code has been sent.',
                code: 202,
            })
            .response()
            .setHeaders({ 'retry-after': String(TWO_FACTOR_LOGIN_RESEND_RETRY_AFTER_SECONDS) })
            .setStatusCode(202)
    }

    /**
     * Delete a specific resource
     */
    destroy = async () => {

        const { ids } = await this.validate({
            ids: ['nullable', 'array'],
            'ids.*': ['string'],
        })

        if (ids) {
            const sessions = (await PersonalAccessToken.query().where({ userId: auth.user()!.id }).get()).all()
            const selectedIds = new Set(ids)

            await Promise.all(
                sessions
                    .filter((session) => selectedIds.has(session.id))
                    .map(async (session) => await session.delete()),
            )
        } else {
            await auth.session().destroy()
        }

        return new Resource({})
            .additional({
                status: 'success',
                message: 'You have successfully been logged out',
                code: 202,
            })
            .response()
            .setStatusCode(202)
    }
}
