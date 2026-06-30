import { Resource } from 'resora'

/** FashionDesignerResource — mirrors the frontend `FashionDesigner` contract. */
export default class FashionDesignerResource extends Resource {
    data () {
        return {
            id: this.id,
            name: this.name,
            origin: this.origin ?? undefined,
            bio: this.bio ?? undefined,
        }
    }
}
