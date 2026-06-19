import ReportResource from './ReportResource'
import { ResourceCollection } from 'resora'

export default class ReportCollection extends ResourceCollection {
    collects = ReportResource

    data () {
        return this.toObject()
    }
}
