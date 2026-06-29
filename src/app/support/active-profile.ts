import { TailorProfile } from '@app/models/TailorProfile'

/**
 * Resolve the acting user's tailor profile, honouring the active-profile session
 * (Phase 15). When `activeProfileId` names one of the user's tailor profiles it
 * wins (a curator owns many; the header picks which they're acting as); otherwise
 * we fall back to their single tailor profile. For non-curators both paths return
 * the same row.
 */
export async function tailorProfileFor (userId: string, activeProfileId?: string | null): Promise<TailorProfile | null> {
    if (activeProfileId) {
        const active = await TailorProfile.query().where({ id: activeProfileId, userId }).first()
        if (active) return active
    }

    return TailorProfile.query().where({ userId }).first()
}
