import PartnerClientResource from './PartnerClientResource'
import { ResourceCollection } from 'resora'

export default class PartnerClientCollection extends ResourceCollection {
  collects = PartnerClientResource

  data() {
    return this.toObject()
  }
}
