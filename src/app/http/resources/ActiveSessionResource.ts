import { Resource } from 'resora'

export default class ActiveSessionResource extends Resource {
    data () {
        return this.toObject()
    }
}