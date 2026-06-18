import DesignResource from './DesignResource'
import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * CatalogResource
 *
 * Mirrors the frontend `Catalog` contract in itta/src/types/domain.ts.
 * `designs` is included only when the relationship is loaded.
 */
export default class CatalogResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CatalogResource
     */
    data () {
        const relation = this.designs
        const designs = relation?.all?.() ?? relation ?? null

        // Owning creator's public handle, when `user.creatorProfile` is loaded.
        const owner = this.resource.getAttribute?.('user') as { getAttribute?: (k: string) => any } | undefined
        const creatorProfile = owner?.getAttribute?.('creatorProfile') as { getAttribute?: (k: string) => any, username?: string } | undefined
        const creatorUsername = (creatorProfile?.getAttribute?.('username') ?? creatorProfile?.username ?? null) as string | null

        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            creatorId: this.userId,
            creatorUsername,
            name: this.name,
            visibility: this.visibility ?? 'public',
            // `locked` is true for a premium catalog the viewer can't access;
            // its designs are omitted in that case.
            locked: Boolean(this.locked),
            designCount: Number(this.designsCount ?? (Array.isArray(designs) ? designs.length : 0)),
            // Cover from media attachments (hydrated by the controller), falling back
            // to the legacy/seed `previewSwatches` column when none are attached.
            previewSwatches: this.attachedPreviews() ?? (this.previewSwatches ?? []),
            ...(Array.isArray(designs)
                ? { designs: designs.map((design: any) => new DesignResource(design).data()) }
                : {}),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }

    /** Hydrated attached cover URLs, or null to fall back to the legacy column. */
    private attachedPreviews (): string[] | null {
        const urls = this.resource.getAttribute?.('previewUrls') as string[] | undefined

        return urls && urls.length ? urls : null
    }
}
