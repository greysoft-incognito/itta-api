import { FashionId } from '../models/FashionId'
import type { Model } from 'arkormx'
import { trait } from '@arkstack/common/utils'

// Tracks Fashion ID allocations that are mid-flight, keyed by model + record id.
// The `created` lifecycle hook can fire more than once for a single record (the
// trait is booted on multiple classes in the mixin chain), and inside a batch
// insert those firings run before either commits — without coalescing them both
// would SELECT empty and INSERT, violating the (resource_type, resource_id)
// unique constraint and aborting the surrounding transaction. Sharing one
// promise per record keeps allocation idempotent and concurrency-safe.
const inFlight = new Map<string, Promise<FashionId>>()

export const HasFashionId = trait((Base: typeof Model) => class HasFashionId extends Base {
    protected static override boot (): void {
        this.created(async (model: HasFashionId) => {
            await model.makeFashionId()
        })
    }

    fashionId () {
        return this.morphOne(
            FashionId,
            'resource',
            'resourceId',
            'resourceType',
        )
    }

    async makeFashionId (): Promise<FashionId> {
        const id = this.getAttribute('id') ?? (this as { id?: string }).id
        const key = `${this.constructor.name}:${id}`

        const pending = inFlight.get(key)
        if (pending) return pending

        const allocation = this.fashionId().firstOr(() => {
            return this.fashionId().make().save()
        }) as Promise<FashionId>

        inFlight.set(key, allocation)

        try {
            return await allocation
        } finally {
            inFlight.delete(key)
        }
    }
})
