import { FashionId } from '../models/FashionId'
import type { Model } from 'arkormx'
import { trait } from '@arkstack/common/utils'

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

    async makeFashionId () {
        return await this.fashionId().firstOr(() => {
            return this.fashionId().make().save()
        })
    }
})
