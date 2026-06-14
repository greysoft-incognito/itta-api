import { Accessory } from 'src/app/models/Accessory'
import { BaseController } from '@controllers/BaseController'
import { Catalog } from 'src/app/models/Catalog'
import CatalogResource from 'src/app/http/resources/CatalogResource'
import { Design } from 'src/app/models/Design'
import DesignResource from 'src/app/http/resources/DesignResource'
import { Fabric } from 'src/app/models/Fabric'
import FabricResource from 'src/app/http/resources/FabricResource'
import { FashionId } from 'src/app/models/FashionId'
import FashionIdResolutionResource from 'src/app/http/resources/FashionIdResolutionResource'
import { MarketListing } from 'src/app/models/MarketListing'
import MarketProductResource from 'src/app/http/resources/MarketProductResource'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { morphToResourceType } from 'src/core/utils'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { RequestException } from '@arkstack/common'
import { User } from 'src/app/models/User'

export default class FashionIdController extends BaseController {
    async show () {
        const fashionId = String(this.params.fashionId ?? '')
        const reservation = await FashionId.getByValue(fashionId)
        if (!reservation) throw new RequestException('Fashion ID not found', 404)

        let resolvedResource: Record<string, unknown> | null = null

        // resource_type is stored as the morph class name (e.g. "Design",
        // "ReadyMadeProduct"); map to the canonical resource type for resolution.
        const resourceType = morphToResourceType(reservation.resourceType)

        if (resourceType === 'user') {
            const user = await User.query().find(reservation.resourceId)
            if (!user) throw new RequestException('Fashion ID not found', 404)

            await user.loadProfile()
            const profile = user.getAttribute('profile')
            if (!profile) throw new RequestException('Fashion ID not found', 404)

            resolvedResource = user.role === 'creator'
                ? new PublicCreatorProfileResource(profile).data()
                : new PublicClientProfileResource(profile).data()
        } else if (resourceType === 'design') {
            const design = await Design.query().find(reservation.resourceId)
            if (design) {
                resolvedResource = new DesignResource({
                    ...design.toObject(),
                    fashionId: reservation.value,
                }).data()
            }
        } else if (resourceType === 'fabric') {
            const fabric = await Fabric.query().with('user').find(reservation.resourceId)
            if (fabric) {
                resolvedResource = new FabricResource({
                    ...fabric.toObject(),
                    fashionId: reservation.value,
                }).data()
            }
        } else if (resourceType === 'catalog') {
            const catalog = await Catalog.query()
                .withCount('designs')
                .with({ designs: (q: any) => q.with('fashionId').orderBy({ id: 'asc' }) } as never)
                .find(reservation.resourceId)
            if (catalog) {
                resolvedResource = new CatalogResource({
                    ...catalog.toObject(),
                    fashionId: reservation.value,
                }).data()
            }
        } else if (resourceType === 'ready_made' || resourceType === 'accessory') {
            const listableType = resourceType === 'ready_made' ? 'ReadyMadeProduct' : 'Accessory'
            const detail = resourceType === 'ready_made'
                ? await ReadyMadeProduct.query().with('fashionId').find(reservation.resourceId)
                : await Accessory.query().with('fashionId').find(reservation.resourceId)
            const listing = await MarketListing.query().with('user')
                .where({ listableType, listableId: reservation.resourceId }).first()

            if (detail && listing) {
                listing.setLoadedRelation('listable', detail)
                resolvedResource = new MarketProductResource(listing).data()
            }
        }

        if (!resolvedResource) throw new RequestException('Fashion ID not found', 404)

        return new FashionIdResolutionResource({
            fashionId: reservation.value,
            type: resourceType,
            resolvedResource,
        }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
