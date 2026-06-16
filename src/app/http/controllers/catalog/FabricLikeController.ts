import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Fabric } from '@app/models/Fabric'
import FabricResource from 'src/app/http/resources/FabricResource'

export default class FabricLikeController extends BaseController {
    @Bind()
    async create (fabric: Fabric) {
        await fabric.like(this.ctx.clearRequest.user)

        const count = parseInt(fabric.getAttribute('likesCount'))
        fabric.setAttribute('liked', !fabric.getAttribute('liked'))
        fabric.setAttribute('likesCount', fabric.getAttribute('liked') ? count + 1 : count - 1)

        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'Fabric saved successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    @Bind()
    async destroy (fabric: Fabric) {
        await fabric.unlike(this.ctx.clearRequest.user)

        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'Fabric removed from saved items',
            code: 202,
        }).response().setStatusCode(202)
    }
}
