import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import JobResource from 'src/app/http/resources/JobResource'
import JobCollection from 'src/app/http/resources/JobCollection'
import { Job } from '@app/models/Job'
import { Request } from '@arkstack/http'

/**
 * JobController
 */
export default class JobController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        return new JobCollection(await Job.query().orderBy({ id: 'asc' }).get()).additional({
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
    async create (req: Request) {
        const data = await Job.query().create({
            data: req.body,
        })

        return new JobResource(data).additional({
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
    async update (req: Request, job: Job) {
        await job.update({
            data: req.body,
        })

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
