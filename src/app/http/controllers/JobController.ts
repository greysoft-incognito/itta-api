import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import JobResource from 'src/app/http/resources/JobResource'
import JobCollection from 'src/app/http/resources/JobCollection'
import { Job } from '@app/models/Job'

/**
 * JobController
 */
export default class JobController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Job.query().orderBy({ id: 'asc' })

        if (this.query.status) query.whereKey('status', String(this.query.status))
        if (this.query.excludeStatus) query.whereKeyNot('status', String(this.query.excludeStatus))
        if (this.query.seweeId) query.whereKey('seweeId', String(this.query.seweeId))
        if (this.query.fashioneerId) query.whereKey('fashioneerId', String(this.query.fashioneerId))
        if (this.query.limit) query.limit(Number(this.query.limit))

        return new JobCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param job  
     */
     @Bind()
    async show (job: Job) {
        return new JobResource(job).additional({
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
    async create () {
        const data = await this.validate({
            title: ['required', 'string'],
            status: ['required', 'in:pending,in_progress,ready_for_fitting,completed'],
            startDate: ['nullable', 'string'],
            dueDate: ['nullable', 'string'],
            hardStopDate: ['nullable', 'string'],
            progress: ['nullable', 'numeric'],
            customerName: ['nullable', 'string'],
            fashioneerName: ['nullable', 'string'],
            selectedBidId: ['nullable', 'string'],
            seweeId: ['nullable', 'string'],
            fashioneerId: ['nullable', 'string'],
            durationDays: ['nullable', 'integer'],
            endDate: ['nullable', 'string'],
            progressUpdates: ['nullable', 'array'],
        })
        const job = await new Job().fill(data).save()

        return new JobResource(job).additional({
            status: 'success',
            message: 'New job created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param job 
     * @param req 
     */
    @Bind()
    async update (job: Job) {
        const data = await this.validate({
            title: ['nullable', 'string'],
            status: ['nullable', 'in:pending,in_progress,ready_for_fitting,completed'],
            startDate: ['nullable', 'string'],
            dueDate: ['nullable', 'string'],
            hardStopDate: ['nullable', 'string'],
            progress: ['nullable', 'numeric'],
            customerName: ['nullable', 'string'],
            fashioneerName: ['nullable', 'string'],
            selectedBidId: ['nullable', 'string'],
            seweeId: ['nullable', 'string'],
            fashioneerId: ['nullable', 'string'],
            durationDays: ['nullable', 'integer'],
            endDate: ['nullable', 'string'],
            progressUpdates: ['nullable', 'array'],
        })
        await job.fill(data).save()

        return new JobResource(job).additional({
            status: 'success',
            message: 'job updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param job  
     */
    async destroy (job: Job) {
        await job.delete()

        return this.ctx.res.status(204).send()
    }
}
