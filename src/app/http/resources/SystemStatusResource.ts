import { Resource } from 'resora'

export default class SystemStatusResource extends Resource {
  data () {
    return {
      status: this.status,
      service: this.service,
      database: this.database,
    }
  }
}
