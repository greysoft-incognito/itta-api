import { Resource } from 'resora'

export interface SystemStatusData {
  status: 'ok' | 'ready'
  service?: string
  database?: string
}

export default class SystemStatusResource extends Resource {
  data () {
    return this.toObject() as SystemStatusData
  }
}
