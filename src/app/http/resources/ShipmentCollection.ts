import { ResourceCollection } from 'resora'
import ShipmentResource from './ShipmentResource'

export default class ShipmentCollection extends ResourceCollection {
  collects = ShipmentResource

  data() {
    return this.toObject()
  }
}
