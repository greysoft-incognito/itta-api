import CarouselSlideResource from './CarouselSlideResource'
import { ResourceCollection } from 'resora'

export default class CarouselSlideCollection extends ResourceCollection {
  collects = CarouselSlideResource

  data() {
    return this.toObject()
  }
}
