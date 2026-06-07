import { ClientProfile } from 'src/app/models/ClientProfile'
import ClientProfileResource from 'src/app/http/resources/ClientProfileResource'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import CreatorProfileResource from 'src/app/http/resources/CreatorProfileResource'
import { RequestException } from '@arkstack/common'
import type { User } from 'src/app/models/User'
import { userRole } from 'src/app/support/roles'

export type RoleProfile = ClientProfile | CreatorProfile

export async function profileFor (user: User): Promise<RoleProfile> {
    if (userRole(user.role) === 'creator') {
        return (await user.load('creatorProfile'))
            .getAttribute('creatorProfile')!
            .setAttribute('user', user)
    }

    return (await user.load('clientProfile'))
        .getAttribute('clientProfile')!
        .setAttribute('user', user)
}

export function profileResource (user: User, profile: RoleProfile) {
    const role = userRole(user.role)
    const profileMatchesRole = role === 'creator'
        ? profile instanceof CreatorProfile
        : profile instanceof ClientProfile

    if (!profileMatchesRole) {
        throw new RequestException('Profile does not match account role', 409)
    }

    const identity = {
        ...profile.toObject(),
        name: user.name,
        email: user.email,
        role,
        user,
    }

    return profile instanceof CreatorProfile
        ? new CreatorProfileResource(identity)
        : new ClientProfileResource(identity)
}

export function profileResourceData (user: User, profile: RoleProfile) {
    return profileResource(user, profile).data()
}

export async function profileDataFor (user: User) {
    return profileResourceData(user, await profileFor(user))
}
