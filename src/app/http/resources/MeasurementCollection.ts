import { ResourceCollection } from 'resora'
import MeasurementResource from './MeasurementResource'

/**
 * MeasurementCollection
 */
export default class MeasurementCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = MeasurementResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof MeasurementCollection
     */
    data () {
        return this.toObject()
    }
}
