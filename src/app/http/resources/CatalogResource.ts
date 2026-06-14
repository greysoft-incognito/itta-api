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

        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            creatorId: this.userId,
            name: this.name,
            visibility: this.visibility ?? 'public',
            // `locked` is true for a premium catalog the viewer can't access;
            // its designs are omitted in that case.
            locked: Boolean(this.locked),
            designCount: Number(this.designsCount ?? (Array.isArray(designs) ? designs.length : 0)),
            previewSwatches: this.previewSwatches ?? [],
            ...(Array.isArray(designs)
                ? { designs: designs.map((design: any) => new DesignResource(design).data()) }
                : {}),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
