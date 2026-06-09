import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Design } from 'src/app/models/Design'
import DesignResource from 'src/app/http/resources/DesignResource'
import { Fabric } from 'src/app/models/Fabric'
import FabricResource from 'src/app/http/resources/FabricResource'
import { FashionId } from 'src/app/models/FashionId'
import FashionIdResolutionResource from 'src/app/http/resources/FashionIdResolutionResource'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { RequestException } from '@arkstack/common'
import { User } from 'src/app/models/User'

export default class FashionIdController extends BaseController {
    @Bind()
    async show (fashionId: string) {
        const reservation = await FashionId.getByValue(fashionId)
        if (!reservation) throw new RequestException('Fashion ID not found', 404)

        let resolvedResource: Record<string, unknown> | null = null

        if (reservation.resourceType === 'User' || reservation.resourceType === 'user') {
            const user = await User.query().find(reservation.resourceId)
            if (!user) throw new RequestException('Fashion ID not found', 404)

            await user.loadProfile()
            const profile = user.getAttribute('profile')
            if (!profile) throw new RequestException('Fashion ID not found', 404)

            resolvedResource = user.role === 'creator'
                ? new PublicCreatorProfileResource(profile).data()
                : new PublicClientProfileResource(profile).data()
        } else if (reservation.resourceType === 'design') {
            const design = await Design.query().find(reservation.resourceId)
            if (design) {
                resolvedResource = new DesignResource({
                    ...design.toObject(),
                    fashionId: reservation.value,
                }).data()
            }
        } else if (reservation.resourceType === 'fabric') {
            const fabric = await Fabric.query().find(reservation.resourceId)
            if (fabric) {
                resolvedResource = new FabricResource({
                    ...fabric.toObject(),
                    fashionId: reservation.value,
                }).data()
            }
        }

        if (!resolvedResource) throw new RequestException('Fashion ID not found', 404)

        return new FashionIdResolutionResource({
            fashionId: reservation.value,
            type: reservation.resourceType,
            resolvedResource,
        }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
