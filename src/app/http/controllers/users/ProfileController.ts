import { BaseController } from '@controllers/BaseController'
import ProfileResource from '../../resources/ProfileResource'
import { User } from 'src/app/models/User'

export default class ProfileController extends BaseController {
    async show () {
        const user = this.ctx.req.user as User
        await user.loadProfile()

        return new ProfileResource(user.getAttribute('profile')!).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    async update () {
        const user = this.ctx.req.user as User
        const data = user.role === 'creator'
            ? await this.validate({
                name: ['nullable', 'string', 'min:2'],
                location: ['nullable', 'string'],
                specialisms: ['nullable', 'array'],
                'specialisms.*': ['string'],
                bio: ['nullable', 'string'],
                startingPrice: ['nullable', 'integer', 'min:0', 'max:2147483647'],
                creatorType: ['nullable', 'in:tailor,designer,seller,stylist,fabric-vendor'],
                onboardingCompleted: ['nullable', 'boolean'],
            })
            : await this.validate({
                name: ['nullable', 'string', 'min:2'],
                location: ['nullable', 'string'],
                gender: ['nullable', 'in:female,male,other'],
                onboardingCompleted: ['nullable', 'boolean'],
            })

        await User.transaction(async () => {
            const currentProfile = (await user.loadProfile()).getAttribute('profile')!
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

            await currentProfile.fill(profileData).save()
        })

        await user.loadProfile()

        return new ProfileResource(user.getAttribute('profile')!).additional({
            status: 'success',
            message: 'Profile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }
}
