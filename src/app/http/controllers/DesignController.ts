import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import DesignResource from 'src/app/http/resources/DesignResource'
import { Request } from '@arkstack/http'

/**
 * DesignController
 */
export default class DesignController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Design.query().orderBy({ id: 'asc' })

        if (this.query.category) query.whereKey('category', String(this.query.category))
        if (this.query.tag) query.whereKey('tag', String(this.query.tag))
        if (this.query.location) query.whereKey('location', String(this.query.location))

        return new DesignCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param design  
     */
    @Bind()
    async show (design: Design) {
        return new DesignResource(design).additional({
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
        const data = await Design.query().create({
            data: req.body,
        })

        return new DesignResource(data).additional({
            status: 'success',
            message: 'New design created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param design 
     * @param req 
     */
    @Bind()
    async update (req: Request, design: Design) {
        await design.update({
            data: req.body,
        })

        return new DesignResource(design).additional({
            status: 'success',
            message: 'design updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param design  
     */
    async destroy (design: Design) {
        await design.delete()

        return this.ctx.res.status(204).send()
    }
}
