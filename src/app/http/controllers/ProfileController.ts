import { profileFor, profileResource } from 'src/app/services/ProfileService'

import { BaseController } from '@controllers/BaseController'
import { DB } from '@arkstack/database'
import type { User } from 'src/app/models/User'
import { userRole } from 'src/app/support/roles'

export default class ProfileController extends BaseController {
    async show () {
        const user = this.ctx.req.user as User
        const profile = await profileFor(user)

        return profileResource(user, profile).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    async update () {
        const user = this.ctx.req.user as User
        const role = userRole(user.role)
        const data = role === 'creator'
            ? await this.validate({
                name: ['nullable', 'string', 'min:2'],
                location: ['nullable', 'string'],
                specialisms: ['nullable', 'array'],
                'specialisms.*': ['string'],
                bio: ['nullable', 'string'],
                startingPrice: ['nullable', 'integer', 'min:0'],
                onboardingCompleted: ['nullable', 'boolean'],
            })
            : await this.validate({
                name: ['nullable', 'string', 'min:2'],
                location: ['nullable', 'string'],
                gender: ['nullable', 'in:female,male,other'],
                onboardingCompleted: ['nullable', 'boolean'],
            })

        const profile = await DB.transaction(async () => {
            const currentProfile = await profileFor(user)
            const { name, onboardingCompleted, ...profileData } = data

            if (name) {
                const [firstName, ...lastName] = String(name).trim().split(/\s+/)

                await user.fill({
                    firstName,
                    lastName: lastName.join(' '),
                }).save()
            }

            if (onboardingCompleted === true && !currentProfile.onboardingCompletedAt) {
                currentProfile.setAttribute('onboardingCompletedAt', new Date())
            }

            return await currentProfile.fill(profileData).save()
        })

        return profileResource(user, profile).additional({
            status: 'success',
            message: 'Profile updated successfully',
            code: 200,
        })
    }
}
