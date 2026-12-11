import AccessUserResource from './AccessUserResource'
import { ResourceCollection } from 'resora'

export default class AccessUserCollection extends ResourceCollection {
  collects = AccessUserResource

  data() {
    return this.toObject()
  }
}
