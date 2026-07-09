import { BidGateSpec, SewRequest } from '@app/models/SewRequest'
import { FashionId } from '@app/models/FashionId'
import { avatarUrlsForUsers } from './admin-avatars'

/**
 * A post has visuals when it carries an uploaded image (media attachment or the
 * legacy `images` column) or references at least one tagged public style. Used
 * to gate the homepage rail (`?hasVisuals=true`). Kept as a raw predicate so the
 * filter runs in SQL rather than after pagination.
 */
export const POST_HAS_VISUALS_SQL =
    '(jsonb_array_length(coalesce("tagged_style_ids"::jsonb, \'[]\'::jsonb)) > 0 ' +
    'or jsonb_array_length(coalesce("images"::jsonb, \'[]\'::jsonb)) > 0 ' +
    'or exists (select 1 from media_attachments ma ' +
    'where ma.attachable_type = \'SewRequest\' and ma.attachable_id = sew_requests.id and ma.collection = \'images\'))'

/**
 * Attach each post author's current avatar URL as `clientAvatarUrl` (BACKEND_TODO
 * §8.a/§29.z) — projected live from the author's profile, so it always matches
 * what `/auth/me` serves rather than a stale snapshot.
 */
export async function hydratePostAuthorAvatars (posts: SewRequest[]): Promise<void> {
    const ids = [...new Set(posts.map(post => String(post.userId)).filter(Boolean))]
    const avatars = await avatarUrlsForUsers(ids)
    for (const post of posts) {
        post.setAttribute('clientAvatarUrl', avatars.get(String(post.userId)) ?? null)
    }
}

const UPLOAD_SWATCH = 'linear-gradient(135deg, #1B2D45, #0D1B2A)'

const PALETTES = [
    ['#2A1A08', '#8A6030'],
    ['#3A0A1A', '#7A1030'],
    ['#08231F', '#0E4A3A'],
    ['#1B2D45', '#0D1B2A'],
    ['#3A2A08', '#A07020'],
    ['#1A0A2A', '#5A30A0'],
]

export interface PostVisual {
    kind: 'upload' | 'design' | 'fabric'
    src?: string
    swatch: string
    label?: string
    fashionId?: string
}

/** A stable avatar gradient derived from a seed (e.g. a tailor id). */
export function avatarSwatchFor (seed: string): string {
    let hash = 0
    for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
    const [from, to] = PALETTES[hash % PALETTES.length]

    return `linear-gradient(135deg, ${from}, ${to})`
}

/**
 * Resolve a post's uploaded images and tagged Fashion IDs into display-ready
 * visuals, mirroring the frontend `postVisuals()` helper. Tagged styles are
 * looked up by Fashion ID value and resolved to their Design/Fabric detail.
 */
export async function resolvePostVisuals (
    images: string[] | null | undefined,
    taggedStyleIds: string[] | null | undefined,
): Promise<PostVisual[]> {
    const visuals: PostVisual[] = []

    for (const src of images ?? []) {
        visuals.push({ kind: 'upload', src, swatch: UPLOAD_SWATCH })
    }

    for (const value of taggedStyleIds ?? []) {
        const fashionId = await FashionId.getByValue(String(value))
        if (!fashionId) continue

        await fashionId.load('resource')
        const resource = fashionId.getAttribute('resource')
        if (!resource) continue

        const isDesign = String(fashionId.resourceType).toLowerCase().includes('design')
        const read = (key: string) => resource.getAttribute?.(key)

        visuals.push({
            kind: isDesign ? 'design' : 'fabric',
            src: (read('imageUrl') as string) ?? undefined,
            swatch: (read('swatch') as string) ?? UPLOAD_SWATCH,
            label: (isDesign ? read('title') : read('name')) as string | undefined,
            fashionId: String(value),
        })
    }

    return visuals
}

export interface TailorEligibility {
    rating: number
    reliabilityScore: number
    completedJobs: number
    specialisms: string[]
    pro: boolean
}

/**
 * Evaluate a post's bid gates against a tailor. Returns a human-readable
 * reason when the tailor is ineligible, or null when they may bid.
 */
export function bidGateFailure (
    gates: BidGateSpec | null | undefined,
    tailor: TailorEligibility,
    postTags: string[],
): string | null {
    if (!gates) return null

    if (gates.minRating != null && tailor.rating < gates.minRating) {
        return `This post is open to tailors rated ${gates.minRating}+`
    }
    if (gates.minReliability != null && tailor.reliabilityScore < gates.minReliability) {
        return `This post requires a reliability score of ${gates.minReliability}+`
    }
    if (gates.minCompletedJobs != null && tailor.completedJobs < gates.minCompletedJobs) {
        return `This post requires at least ${gates.minCompletedJobs} completed jobs`
    }
    if (gates.proOnly && !tailor.pro) {
        return 'This post is open to Itta Pro tailors only'
    }
    if (gates.specialismMatchRequired) {
        const specialisms = tailor.specialisms.map(value => value.toLowerCase())
        const tags = postTags.map(value => value.toLowerCase())
        const overlaps = tags.some(tag => specialisms.some(spec => spec.includes(tag) || tag.includes(spec)))
        if (!overlaps) return 'This post requires a matching specialism'
    }

    return null
}
