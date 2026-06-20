import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { MarketListing } from '@app/models/MarketListing'

/** Map of userId → avatar URL (client or creator profile), for admin listings/users. */
export async function avatarUrlsForUsers (userIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>()
    if (!userIds.length) return map

    const profiles = [
        ...(await ClientProfile.query().whereIn('userId', userIds).with('avatarMedia').get()).all(),
        ...(await CreatorProfile.query().whereIn('userId', userIds).with('avatarMedia').get()).all(),
    ]
    for (const profile of profiles) {
        const url = (profile.getAttribute('avatarMedia') as { url?: string } | null)?.url
        if (url) map.set(String(profile.getAttribute('userId')), url)
    }

    return map
}

/** Attach each listing's seller avatar URL (`sellerAvatarUrl`) for admin surfaces. */
export async function hydrateListingSellerAvatars (listings: MarketListing[]): Promise<void> {
    const ids = [...new Set(listings.map(l => String(l.getAttribute('userId'))).filter(Boolean))]
    const avatars = await avatarUrlsForUsers(ids)
    for (const listing of listings) {
        listing.setAttribute('sellerAvatarUrl', avatars.get(String(listing.getAttribute('userId'))) ?? null)
    }
}
