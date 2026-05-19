import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import FabricResource from 'src/app/http/resources/FabricResource'
import FabricCollection from 'src/app/http/resources/FabricCollection'
import { Fabric } from '@app/models/Fabric'
import { Request } from '@arkstack/http'

/**
 * FabricController
 */
export default class FabricController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Fabric.query().orderBy({ id: 'asc' })

        if (this.query.tag) query.whereKey('tag', String(this.query.tag))

        return new FabricCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param fabric  
     */
     @Bind()
    async show (fabric: Fabric) {
        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Create a new resource in the database
     * 
     * @param req 
     */
    @Bind()
    async create (req: Request) {
        const data = await Fabric.query().create({
            data: req.body,
        })

        return new FabricResource(data).additional({
            status: 'success',
            message: 'New fabric created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param fabric 
     * @param req 
     */
    @Bind()
    async update (req: Request, fabric: Fabric) {
        await fabric.update({
            data: req.body,
        })

        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'fabric updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param fabric  
     */
    async destroy (fabric: Fabric) {
        await fabric.delete()

        return this.ctx.res.status(204).send()
    }
}
