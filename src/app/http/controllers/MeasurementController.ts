import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import MeasurementResource from 'src/app/http/resources/MeasurementResource'
import MeasurementCollection from 'src/app/http/resources/MeasurementCollection'
import { Measurement } from '@app/models/Measurement'
import { Request } from '@arkstack/http'

/**
 * MeasurementController
 */
export default class MeasurementController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Measurement.query().orderBy({ id: 'asc' })

        if (this.query.code) query.whereKey('code', String(this.query.code))

        return new MeasurementCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param measurement  
     */
     @Bind()
    async show (measurement: Measurement) {
        return new MeasurementResource(measurement).additional({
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
        const data = await Measurement.query().create({
            data: req.body,
        })

        return new MeasurementResource(data).additional({
            status: 'success',
            message: 'New measurement created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param measurement 
     * @param req 
     */
    @Bind()
    async update (req: Request, measurement: Measurement) {
        await measurement.update({
            data: req.body,
        })

        return new MeasurementResource(measurement).additional({
            status: 'success',
            message: 'measurement updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param measurement  
     */
    async destroy (measurement: Measurement) {
        await measurement.delete()

        return this.ctx.res.status(204).send()
    }
}
