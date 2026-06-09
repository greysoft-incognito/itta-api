import { FashionId } from './../../app/models/FashionId'
import { ModelFactory } from '@arkstack/database'

export class FashionIdFactory extends ModelFactory<FashionId> {
    protected model = FashionId

    protected definition (_sequence: number) {
        return {
            resourceType: 'user' as never,
        }
    }
}
