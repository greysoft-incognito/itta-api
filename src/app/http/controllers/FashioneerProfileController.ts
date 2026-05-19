import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import FashioneerProfileResource from 'src/app/http/resources/FashioneerProfileResource'
import FashioneerProfileCollection from 'src/app/http/resources/FashioneerProfileCollection'
import { FashioneerProfile } from '@app/models/FashioneerProfile'
import { Request } from '@arkstack/http'

/**
 * FashioneerProfileController
 */
export default class FashioneerProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        return new FashioneerProfileCollection(await FashioneerProfile.query().orderBy({ id: 'asc' }).get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param fashioneerprofile  
     */
     @Bind()
    async show (fashioneerprofile: FashioneerProfile) {
        return new FashioneerProfileResource(fashioneerprofile).additional({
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
        const data = await FashioneerProfile.query().create({
            data: req.body,
        })

        return new FashioneerProfileResource(data).additional({
            status: 'success',
            message: 'New fashioneerProfile created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param fashioneerprofile 
     * @param req 
     */
    @Bind()
    async update (req: Request, fashioneerprofile: FashioneerProfile) {
        await fashioneerprofile.update({
            data: req.body,
        })

        return new FashioneerProfileResource(fashioneerprofile).additional({
            status: 'success',
            message: 'fashioneerProfile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param fashioneerprofile  
     */
    async destroy (fashioneerprofile: FashioneerProfile) {
        await fashioneerprofile.delete()

        return this.ctx.res.status(204).send()
    }
}
