import ActiveSessionCollection from 'src/app/http/resources/ActiveSessionCollection'
import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import { BaseController } from '@controllers/BaseController'
import EmptyResource from 'src/app/http/resources/EmptyResource'
import { HttpContext } from 'clear-router/types/express'
import { PersonalAccessToken } from '@app/models/PersonalAccessToken'
import { profileDataFor } from 'src/app/services/ProfileService'
import { TwoFactor } from '@arkstack/auth'
import TwoFactorDeliveryResource from 'src/app/http/resources/TwoFactorDeliveryResource'
import { UserNotificationCenter } from '@arkstack/notifications'
import { ValidationException } from 'kanun'
import { auth } from 'src/core/auth-instance'
import { userRole } from 'src/app/support/roles'

/**
 * AuthenticatedUserController
 */
export default class AuthenticatedUserController extends BaseController {
    async show ({ req }: HttpContext) {
        const user = req.user!
        const profile = await profileDataFor(user)

        return new AuthUserDataResource(user)
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
                role: userRole(user.role),
                profile,
            })
    }

    /**
     * Get all resources
     * 
     * @param req 
     */
    async index ({ req }: HttpContext) {
        const user = req.user!
        const currentSession = await req.session!.token()

        const sessions = (await PersonalAccessToken.query()
            .where({ userId: user.id })
            .scope('current', currentSession).get())
            .sort((left, right) => {
                const leftLastActiveAt = left.lastUsedAt ?? left.createdAt
                const rightLastActiveAt = right.lastUsedAt ?? right.createdAt

                if (left.isCurrent && !right.isCurrent) return -1
                if (!left.isCurrent && right.isCurrent) return 1

                return rightLastActiveAt?.getTime() - leftLastActiveAt?.getTime()
            })

        return new ActiveSessionCollection(sessions)
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    /**
     * Create a resource
     */
    async create () {
        const data = await this.validate({
            email: ['required', 'email', 'exists:users,email'],
            password: 'required|string',
            biometric_token: 'nullable|string',
        })

        const user = await auth.attempt(data.email, data.password)
        const profile = await profileDataFor(user)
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

            return new AuthUserDataResource(user)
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
                    role: userRole(user.role),
                    profile,
                }).response().setStatusCode(202)
        }

        let pat: PersonalAccessToken

        if (!data.biometric_token) {
            pat = await auth.create(user) as never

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

        const authUser = pat.getAttribute('user')

        return new AuthUserDataResource(authUser)
            .additional({
                status: 'success',
                message: 'You have successfully logged in',
                code: 201,
                token: pat.token,
                role: userRole((authUser as any).role),
                profile: await profileDataFor(authUser as any),
            }).response().setStatusCode(201)
    }

    async store () {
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

        const authenticatedUser = pat.getAttribute('user')!

        return new AuthUserDataResource(authenticatedUser)
            .additional({
                status: 'success',
                message: 'Two-factor verification successful',
                code: 201,
                token: pat.token,
                role: userRole(authenticatedUser.role),
                profile: await profileDataFor(authenticatedUser),
            }).response().setStatusCode(201)
    }

    async resend () {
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

        return new TwoFactorDeliveryResource({
            destination: TwoFactor.maskPhone(user.phone),
        }).additional({
            status: 'success',
            message: 'A new SMS verification code has been sent.',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource
     */
    async destroy () {
        const { ids } = await this.validate({
            ids: ['nullable', 'array'],
            'ids.*': ['string'],
        })

        if (ids) {
            await PersonalAccessToken.query()
                .where({ userId: auth.user()!.id })
                .whereIn('id', ids)
                .delete()
        } else {
            await auth.session().destroy()
        }

        return new EmptyResource({})
            .additional({
                status: 'success',
                message: 'You have successfully been logged out',
                code: 202,
            }).response().setStatusCode(202)
    }
}
