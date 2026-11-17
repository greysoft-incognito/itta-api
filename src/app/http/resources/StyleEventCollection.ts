import { ResourceCollection } from 'resora'
import StyleEventResource from './StyleEventResource'

export default class StyleEventCollection extends ResourceCollection {
  collects = StyleEventResource

  data() {
    return this.toObject()
  }
}
