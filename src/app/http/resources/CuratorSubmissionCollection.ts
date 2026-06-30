import { ResourceCollection } from 'resora'
import CuratorSubmissionResource from './CuratorSubmissionResource'

export default class CuratorSubmissionCollection extends ResourceCollection {
    collects = CuratorSubmissionResource

    data () {
        return this.toObject()
    }
}
