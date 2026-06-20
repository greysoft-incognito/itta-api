import PlanResource from './PlanResource'
import { ResourceCollection } from 'resora'

export default class PlanCollection extends ResourceCollection {
    collects = PlanResource

    data () {
        return this.toObject()
    }
}
