import PartnerAccessLogResource from './PartnerAccessLogResource'
import { ResourceCollection } from 'resora'

export default class PartnerAccessLogCollection extends ResourceCollection {
  collects = PartnerAccessLogResource

  data() {
    return this.toObject()
  }
}
