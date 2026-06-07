import { Resource } from 'resora'

export interface TwoFactorDeliveryData {
  destination: string
}

export default class TwoFactorDeliveryResource extends Resource {
  data () {
    return this.toObject() as TwoFactorDeliveryData
  }
}
