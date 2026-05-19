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
        return this.toObject()
    }
}
