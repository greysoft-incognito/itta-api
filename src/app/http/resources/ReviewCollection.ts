import ReviewResource from './ReviewResource'
import { ResourceCollection } from 'resora'

export default class ReviewCollection extends ResourceCollection {
    collects = ReviewResource

    data () {
        return this.toObject()
    }
}
