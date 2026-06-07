import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import MeasurementResource from 'src/app/http/resources/MeasurementResource'
import MeasurementCollection from 'src/app/http/resources/MeasurementCollection'
import { Measurement } from '@app/models/Measurement'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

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
        else query.whereKey('userId', this.ctx.req.user!.id)

        return new MeasurementCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param measurement  
     */
     @Bind()
    async show (measurement: Measurement) {
        assertOwner(measurement.userId, this.ctx.req.user!.id)

        return new MeasurementResource(measurement).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Create a new resource in the database
     * 
     * @param req 
     */
    @Bind()
    async create () {
        const data = await this.validate({
            label: ['required', 'string'],
            values: ['required', 'object'],
            code: ['nullable', 'string'],
            photoUrl: ['nullable', 'string'],
        })
        const measurement = await new Measurement().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new MeasurementResource(measurement).additional({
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
    async update (measurement: Measurement) {
        assertOwner(measurement.userId, this.ctx.req.user!.id)

        const data = await this.validate({
            label: ['nullable', 'string'],
            values: ['nullable', 'object'],
            code: ['nullable', 'string'],
            photoUrl: ['nullable', 'string'],
        })
        await measurement.fill(data).save()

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
        assertOwner(measurement.userId, this.ctx.req.user!.id)

        await measurement.delete()

        return this.ctx.res.status(204).send()
    }
}
