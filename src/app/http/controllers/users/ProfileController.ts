import { BaseController } from '@controllers/BaseController'
import ProfileResource from '../../resources/ProfileResource'
import { RequestException } from '@arkstack/common'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from 'src/app/models/User'

export default class ProfileController extends BaseController {
  async show() {
    const user = this.ctx.req.user as User

    await user.loadProfile()

    return new ProfileResource(user.getAttribute('profile')!).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  async update() {
    const user = this.ctx.req.user as User
    const data =
      user.role === 'tailor'
        ? await this.validate({
            name: ['nullable', 'string', 'min:2'],
            username: ['nullable', 'string', 'min:3', 'max:30'],
            location: ['nullable', 'string'],
            specialisms: ['nullable', 'array'],
            'specialisms.*': ['string'],
            bio: ['nullable', 'string'],
            startingPrice: ['nullable', 'integer', 'min:0', 'max:2147483647'],
            tailorType: ['nullable', 'in:tailor,designer,seller,stylist,fabric-vendor'],
            onboardingCompleted: ['nullable', 'boolean'],
          })
        : user.role === 'seller'
          ? await this.validate({
              name: ['nullable', 'string', 'min:2'],
              businessName: ['nullable', 'string', 'min:2', 'max:120'],
              username: ['nullable', 'string', 'min:3', 'max:30'],
              location: ['nullable', 'string'],
              bio: ['nullable', 'string', 'max:1000'],
              categories: ['nullable', 'array'],
              'categories.*': ['string'],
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

      // A tailor's or seller's handle is their public address (/tailors/@handle,
      // /sellers/@handle): unique within that profile kind.
      const HandleOwner =
        user.role === 'tailor' ? TailorProfile : user.role === 'seller' ? SellerProfile : null

      if (HandleOwner && 'username' in profileData && profileData.username) {
        if (!/^[a-z0-9][a-z0-9_.-]{2,29}$/.test(String(profileData.username))) {
          throw new RequestException(
            'Handles are 3–30 lowercase letters, numbers, dots, dashes or underscores',
            422,
          )
        }

        const taken = await HandleOwner.query()
          .where({ username: String(profileData.username) })
          .where('id', '!=', currentProfile.id)
          .first()

        if (taken) throw new RequestException('That handle is taken', 422)
      }

      if (name) {
        const [firstName, ...lastName] = String(name).trim().split(/\s+/)

        await user
          .fill({
            firstName,
            lastName: lastName.join(' '),
          })
          .save()
      }

      if (onboardingCompleted === true && !currentProfile.onboardingCompletedAt) {
        currentProfile.setAttribute('onboardingCompletedAt', new Date())
      }

      await currentProfile.fill(profileData).save()
    })

    await user.loadProfile()

    return new ProfileResource(user.getAttribute('profile')!)
      .additional({
        status: 'success',
        message: 'Profile updated successfully',
        code: 202,
      })
      .response()
      .setStatusCode(202)
  }
}
