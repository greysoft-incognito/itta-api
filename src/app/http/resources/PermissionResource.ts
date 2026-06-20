import { Resource } from 'resora'

/** A single permission in the catalog. */
export default class PermissionResource extends Resource {
    data () {
        return { key: this.key, description: this.description ?? null }
    }
}
