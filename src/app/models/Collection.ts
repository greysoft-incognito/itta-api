import { CastMap, Model } from 'arkormx'

export interface CollectionItemRef {
    kind: 'design' | 'market' | 'fabric' | 'rental'
    id: string
    preview?: {
        title: string
        price: number
        imageUrl?: string
        swatch?: string
        rating?: number
    }
}

/**
 * Collection
 *
 * A curated set (spotlight / flash sale / editorial edit) or a dynamic feed rail
 * (`feed` set) rendered by the `/c/:slug` page. Mirrors the frontend `Collection`
 * contract.
 */
export class Collection extends Model {
    protected static table = 'collections'

    declare id: string
    declare slug: string
    declare title: string
    declare subtitle?: string | null
    declare heroImageUrl?: string | null
    declare heroBg?: string | null
    declare tagLabel?: string | null
    declare tagTone?: string | null
    declare feed?: string | null
    declare items?: CollectionItemRef[] | null
    declare relatedSlugs?: string[] | null
    declare expiresAt?: string | null
    declare position: number
    declare published: boolean
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        heroImageUrl: 'hero_image_url',
        heroBg: 'hero_bg',
        tagLabel: 'tag_label',
        tagTone: 'tag_tone',
        relatedSlugs: 'related_slugs',
        expiresAt: 'expires_at',
    }

    protected override casts: CastMap = {
        items: 'json',
        relatedSlugs: 'json',
    }
}
