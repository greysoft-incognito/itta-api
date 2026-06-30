import { TailorProfile } from '@app/models/TailorProfile'
import { activeGrantForType } from './profile-managers'

/**
 * Resolve the acting user's tailor profile, honouring the active-profile session
 * (Phase 15). When `activeProfileId` names a tailor profile the user **owns** it
 * wins (a curator owns many; the header picks which they're acting as). Failing
 * that (Phase 15D), if the header names a tailor profile **granted** to the user as
 * a curator, that managed profile resolves. Otherwise we fall back to their own
 * single tailor profile. For non-curators every path returns the same row.
 */
export async function tailorProfileFor (userId: string, activeProfileId?: string | null): Promise<TailorProfile | null> {
    if (activeProfileId) {
        const owned = await TailorProfile.query().where({ id: activeProfileId, userId }).first()
        if (owned) return owned

        const grant = await activeGrantForType(userId, 'TailorProfile', activeProfileId)
        if (grant) {
            const managed = await TailorProfile.query().where({ id: activeProfileId }).first()
            if (managed) return managed
        }
    }

    return TailorProfile.query().where({ userId }).first()
}
