import { Resource } from 'resora'

export default class FashionIdResolutionResource extends Resource {
    data () {
        return {
            fashionId: this.fashionId,
            type: this.type,
            resource: this.resolvedResource,
        }
    }
}
