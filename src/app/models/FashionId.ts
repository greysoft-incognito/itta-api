import { Model } from 'arkormx'
import { FashionIdFactory } from 'src/database/factories/FashionIdFactory'
import { randomBytes } from 'node:crypto'
import { FashionResourceType } from 'src/types/core'
import { typeCodes } from 'src/core/utils'

export class FashionId extends Model {
    declare id: string
    declare value: string
    declare resourceType: FashionResourceType | 'User' | 'Design' | 'Fabric' | 'Catalog' | 'SewRequest'
    declare resourceId: string
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'fashion_ids'
    protected static factoryClass = FashionIdFactory

    protected static override columns = {
        resourceType: 'resource_type',
        resourceId: 'resource_id',
    }

    protected static override booted () {
        this.saving((fashionId: FashionId) => {
            if (fashionId.value) return

            const resourceType = fashionId.resourceType === 'SewRequest'
                ? 'sew_post'
                : fashionId.resourceType.toLowerCase() as FashionResourceType
            const suffix = randomBytes(5).toString('hex').toUpperCase()
            fashionId.value = `ITT-${typeCodes[resourceType]}-${suffix}`
        })
    }

    static async getByValue (value: string) {
        return await FashionId.query().where({ value: value.trim().toUpperCase() }).first()
    }

    resource () {
        return this.morphTo('resource')
    }
}
