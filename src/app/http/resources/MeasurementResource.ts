import { Resource } from 'resora'

/**
 * MeasurementResource
 */
export default class MeasurementResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof MeasurementResource
     */
    data () {
        return {
            id: this.id,
            userId: this.userId,
            label: this.label,
            values: this.values ?? {},
            code: this.code ?? null,
            photoUrl: this.photoUrl ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
