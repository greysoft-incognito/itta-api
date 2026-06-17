import { Job } from './../../app/models/Job'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

const isoDate = (offsetDays: number): string =>
    new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)

export class JobFactory extends ModelFactory<Job> {
    protected model = Job

    /**
     * A complete, internally-consistent order: a random active/completed state
     * with matching dates, milestone stage, progress, and delivery. Seeders only
     * override the relationships (post, bid, client, creator) and denormalized
     * party names — everything else is generated here.
     */
    protected definition (_sequence: number) {
        const completed = faker.datatype.boolean()
        const durationDays = faker.number.int({ min: 7, max: 30 })
        const startDate = isoDate(-faker.number.int({ min: 10, max: 40 }))
        const dueDate = isoDate(completed ? -faker.number.int({ min: 1, max: 5 }) : faker.number.int({ min: 5, max: 20 }))
        const currentStage = (completed ? 'review-rating' : 'sewing-in-progress') as Job['currentStage']

        return {
            title: faker.commerce.productName(),
            status: (completed ? 'completed' : 'active') as Job['status'],
            price: faker.number.int({ min: 40000, max: 140000 }),
            progress: completed ? 100 : faker.number.int({ min: 20, max: 80 }),
            currentStage,
            startDate,
            dueDate,
            hardStopDate: dueDate,
            promisedDate: dueDate,
            originalPromisedDate: dueDate,
            deliveredDate: completed ? dueDate : null,
            etaDays: durationDays,
            durationDays,
            progressUpdates: JSON.stringify(
                completed ? [{ preset: 'Delivered and completed', createdAt: dueDate }] : [],
            ) as any,
        } as never
    }
}
