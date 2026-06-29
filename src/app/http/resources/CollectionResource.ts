import { Resource } from 'resora'

/**
 * CollectionResource — mirrors the frontend `Collection` contract. Empty
 * arrays/nulls are normalised so the page can rely on shape.
 */
export default class CollectionResource extends Resource {
    data () {
        return {
            slug: this.slug,
            title: this.title,
            subtitle: this.subtitle ?? undefined,
            heroImageUrl: this.heroImageUrl ?? undefined,
            heroBg: this.heroBg ?? undefined,
            tagLabel: this.tagLabel ?? undefined,
            tagTone: this.tagTone ?? undefined,
            feed: this.feed ?? undefined,
            items: this.items ?? [],
            relatedSlugs: this.relatedSlugs ?? undefined,
            expiresAt: this.expiresAt ?? undefined,
        }
    }
}
