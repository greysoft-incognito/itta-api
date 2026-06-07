import { RequestException, perPage } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import JobCollection from 'src/app/http/resources/JobCollection'
import JobResource from 'src/app/http/resources/JobResource'
import { userRole } from 'src/app/support/roles'

/**
 * JobController
 */
export default class JobController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Job.query().orderBy({ id: 'asc' })
        const user = this.ctx.req.user!
        const role = userRole(user.role)

        if (role === 'creator') {
            const profile = await CreatorProfile.query().where({ userId: user.id }).first()
            query.whereKey('creatorId', profile?.id ?? user.id)
        } else {
            const profile = await ClientProfile.query().where({ userId: user.id }).first()
            query.whereKey('clientId', profile?.id ?? user.id)
        }

        if (this.query.status) query.whereKey('status', String(this.query.status))
        if (this.query.excludeStatus) query.whereKeyNot('status', String(this.query.excludeStatus))
        if (this.query.clientId) query.whereKey('clientId', String(this.query.clientId))
        if (this.query.creatorId) query.whereKey('creatorId', String(this.query.creatorId))

        return new JobCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param job  
     */
    @Bind()
    async show (job: Job) {
        await this.assertParticipant(job)

        return new JobResource(job).additional({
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
            title: ['required', 'string'],
            status: ['required', 'in:pending,in_progress,ready_for_fitting,completed'],
            startDate: ['nullable', 'string'],
            dueDate: ['nullable', 'string'],
            hardStopDate: ['nullable', 'string'],
            progress: ['nullable', 'numeric'],
            clientName: ['nullable', 'string'],
            creatorName: ['nullable', 'string'],
            selectedBidId: ['nullable', 'string'],
            clientId: ['nullable', 'string'],
            creatorId: ['nullable', 'string'],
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
            clientName: ['nullable', 'string'],
            creatorName: ['nullable', 'string'],
            selectedBidId: ['nullable', 'string'],
            clientId: ['nullable', 'string'],
            creatorId: ['nullable', 'string'],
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

    private async assertParticipant (job: Job) {
        const user = this.ctx.req.user!
        const role = userRole(user.role)
        const profile = role === 'creator'
            ? await CreatorProfile.query().where({ userId: user.id }).first()
            : await ClientProfile.query().where({ userId: user.id }).first()
        const participantId = role === 'creator' ? job.creatorId : job.clientId

        if (profile?.id !== participantId) {
            throw new RequestException('You are not allowed to access this job', 403)
        }
    }
}
