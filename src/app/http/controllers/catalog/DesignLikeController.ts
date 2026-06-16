import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Design } from '@app/models/Design'
import DesignResource from 'src/app/http/resources/DesignResource'

export default class DesignLikeController extends BaseController {
    @Bind()
    async create (design: Design) {
        await design.like(this.ctx.clearRequest.user!)

        const count = parseInt(design.getAttribute('likesCount'))
        design.setAttribute('liked', !design.getAttribute('liked'))
        design.setAttribute('likesCount', design.getAttribute('liked') ? count + 1 : count - 1)

        return new DesignResource(design).additional({
            status: 'success',
            message: 'Design saved successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    @Bind()
    async destroy (design: Design) {
        await design.unlike(this.ctx.clearRequest.user!)

        return new DesignResource(design).additional({
            status: 'success',
            message: 'Design removed from saved items',
            code: 202,
        }).response().setStatusCode(202)
    }
}
