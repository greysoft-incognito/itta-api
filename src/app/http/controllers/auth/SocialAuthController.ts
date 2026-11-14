import { SOCIAL_PROVIDERS } from 'src/app/support/social/types'
import type { SocialProviderName } from 'src/app/support/social/types'

import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { SignIn } from 'src/app/support/auth/SignIn'
import { SocialProviderManager } from 'src/app/support/social/SocialProviderManager'
import { SocialSignIn } from 'src/app/support/social/SocialSignIn'

/**
 * SocialAuthController
 *
 * Signs a person in with the token their Google, Apple or Facebook SDK issued,
 * creating the account on first use.
 */
export default class SocialAuthController extends BaseController {
  /** POST /auth/social/:provider */
  async create() {
    const name = String(this.params.provider) as SocialProviderName

    RequestException.abortIf(!SOCIAL_PROVIDERS.includes(name), 'Unknown sign-in provider.', 404)

    const data = await this.validate({
      token: ['required', 'string'],
      role: ['nullable', 'in:client,tailor'],
      firstname: ['nullable', 'string', 'max:100'],
      lastname: ['nullable', 'string', 'max:100'],
      referralCode: ['nullable', 'string'],
    })

    const provider = SocialProviderManager.resolve(name)
    const identity = await provider.verify(data.token)
    const { user, created } = await new SocialSignIn(identity, provider.label).resolve({
      role: data.role,
      firstName: data.firstname,
      lastName: data.lastname,
      referralCode: data.referralCode,
    })

    return new SignIn(user, 'token').respond(
      created ? 'Your account has been created successfully' : 'You have successfully logged in',
      { isNewUser: created, provider: name },
    )
  }
}
