import { ResourceCollection } from 'resora'
import RiderResource from './RiderResource'

/** Paginated rider roster for the ops console. */
export default class RiderCollection extends ResourceCollection {
  collects = RiderResource

  data() {
    return this.toObject()
  }
}
